package com.gomoku.server;

import com.gomoku.model.GameMessage;
import io.netty.buffer.ByteBuf;
import io.netty.buffer.ByteBufAllocator;
import io.netty.buffer.Unpooled;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.BinaryWebSocketFrame;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.charset.StandardCharsets;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BinaryMessageEncoderTest {

    @Test
    void leavesJsonConnectionsAndUnsupportedMessagesAsText() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            String ordinaryText = "{\"type\":\"ROOM_LIST\",\"data\":\"[]\"}";
            TextWebSocketFrame ordinary = new TextWebSocketFrame(ordinaryText);
            assertTrue(channel.writeOutbound(ordinary));
            TextWebSocketFrame unchanged = channel.readOutbound();
            assertEquals(ordinaryText, unchanged.text());
            unchanged.release();

            channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
            String unsupportedText = "{\"type\":\"FRIEND_EVENT\",\"data\":\"{}\"}";
            TextWebSocketFrame unsupported = new TextWebSocketFrame(unsupportedText);
            assertTrue(channel.writeOutbound(unsupported));
            TextWebSocketFrame fallback = channel.readOutbound();
            assertEquals(unsupportedText, fallback.text());
            fallback.release();
        } finally {
            channel.finishAndReleaseAll();
        }
    }

    @Test
    void convertsSupportedJsonResponsesToBinaryOnlyForNegotiatedChannel() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
            GameMessage response = new GameMessage(GameMessage.Type.GAME_MOVE);
            response.setRoomId("ROOM-1");
            response.setPlayerId("P-2");
            response.setPlayerName("小红");
            response.setRow(7);
            response.setCol(8);
            response.setStone(2);
            response.setMoveSeq(3);
            response.setData("{\"moveSeq\":3}");

            assertTrue(channel.writeOutbound(new TextWebSocketFrame(
                    new com.google.gson.Gson().toJson(response))));
            BinaryWebSocketFrame encoded = channel.readOutbound();
            try {
                ByteBuf bytes = encoded.content();
                assertEquals(GameProtocol.MAGIC, bytes.readShort());
                assertEquals(GameProtocol.VERSION, bytes.readByte());
                assertEquals(GameProtocol.TYPE_GAME_MOVE, bytes.readByte());
                assertEquals("ROOM-1", nullableString(bytes));
                assertEquals("P-2", nullableString(bytes));
                assertEquals("小红", nullableString(bytes));
                assertEquals(7, bytes.readUnsignedByte());
                assertEquals(8, bytes.readUnsignedByte());
                assertEquals(2, bytes.readUnsignedByte());
                assertEquals(3, bytes.readInt());
                assertEquals("{\"moveSeq\":3}", nullableString(bytes));
                assertFalse(bytes.isReadable());
            } finally {
                encoded.release();
            }

            TextWebSocketFrame malformed = new TextWebSocketFrame("not-json");
            assertTrue(channel.writeOutbound(malformed));
            TextWebSocketFrame fallback = channel.readOutbound();
            assertEquals("not-json", fallback.text());
            fallback.release();
        } finally {
            channel.finishAndReleaseAll();
        }
    }

    @Test
    void keepsHeartbeatAckAsJsonOnNegotiatedChannel() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
            GameMessage ping = new GameMessage(GameMessage.Type.PING);
            String json = new com.google.gson.Gson().toJson(ping);
            assertTrue(channel.writeOutbound(new TextWebSocketFrame(json)));
            TextWebSocketFrame response = channel.readOutbound();
            try { assertEquals(json, response.text()); } finally { response.release(); }
            assertNull(channel.readOutbound());
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test
    void scopedErrorsKeepRoomIdOnNegotiatedConnections() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
            GameMessage message = new GameMessage(GameMessage.Type.ERROR);
            message.setRoomId("ROOM-OLD");
            message.setData("ADD_AI_REJECTED");
            message.setMessage("无法添加电脑");
            String json = new com.google.gson.Gson().toJson(message);
            assertTrue(channel.writeOutbound(new TextWebSocketFrame(json)));
            TextWebSocketFrame text = channel.readOutbound();
            try { assertEquals(json, text.text()); } finally { text.release(); }
            assertTrue(channel.writeOutbound(message));
            text = channel.readOutbound();
            try { assertEquals(json, text.text()); } finally { text.release(); }
        } finally { channel.finishAndReleaseAll(); }
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("stringBoundaries")
    void handlesUtf8LengthBoundaryWithoutTruncationOrLeaks(String label, String value, boolean fits) {
        ByteBuf staging = Unpooled.buffer();
        ByteBufAllocator allocator = mock(ByteBufAllocator.class);
        when(allocator.buffer()).thenReturn(staging);
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        channel.config().setAllocator(allocator);
        channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
        GameMessage msg = new GameMessage(GameMessage.Type.ROOM_LIST);
        msg.setData(value);
        String original = "  " + new com.google.gson.Gson().toJson(msg) + "  ";
        TextWebSocketFrame source = new TextWebSocketFrame(original);
        try {
            assertTrue(channel.writeOutbound(source));
            if (fits) {
                BinaryWebSocketFrame encoded = channel.readOutbound();
                assertEquals(0, source.refCnt(), "replaced text must be released");
                assertSame(staging, encoded.content());
                try {
                    ByteBuf bytes = encoded.content();
                    bytes.skipBytes(GameProtocol.HEADER_SIZE);
                    assertNull(nullableString(bytes));
                    assertEquals(value, nullableString(bytes));
                    assertFalse(bytes.isReadable());
                } finally {
                    encoded.release();
                }
            } else {
                TextWebSocketFrame fallback = channel.readOutbound();
                try {
                    assertSame(source, fallback);
                    assertEquals(original, fallback.text(), "fallback preserves exact JSON whitespace and fields");
                    assertEquals(1, fallback.refCnt());
                } finally {
                    fallback.release();
                }
            }
            assertEquals(0, staging.refCnt(), "temporary/sent binary buffer must be released");
            assertEquals(0, source.refCnt());
            assertNull(channel.readOutbound());
        } finally {
            channel.finishAndReleaseAll();
        }
    }

    private static Stream<Arguments> stringBoundaries() {
        return Stream.of(
                Arguments.of("ASCII 65535 bytes", "x".repeat(65535), true),
                Arguments.of("ASCII 65536 bytes", "x".repeat(65536), false),
                Arguments.of("Chinese 65535 bytes", "棋".repeat(21845), true),
                Arguments.of("Chinese 65536 bytes", "棋".repeat(21845) + "a", false),
                Arguments.of("Emoji 65535 bytes", "🎲".repeat(16383) + "abc", true),
                Arguments.of("Emoji 65536 bytes", "🎲".repeat(16384), false));
    }

    @Test
    void directMessagesAlsoFallBackForOversizedStringsAndMissingTypes() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            GameMessage oversized = new GameMessage(GameMessage.Type.GAME_SYNC);
            oversized.setData("棋".repeat(21846));
            assertTrue(channel.writeOutbound(oversized));
            TextWebSocketFrame fallback = channel.readOutbound();
            try {
                assertEquals(oversized.getData(), new com.google.gson.Gson()
                        .fromJson(fallback.text(), GameMessage.class).getData());
            } finally { fallback.release(); }
            assertTrue(channel.writeOutbound(new GameMessage()));
            TextWebSocketFrame untyped = channel.readOutbound();
            untyped.release();
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test
    void neverDropsCredentialsOrVersionedActionFieldsFromText() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        channel.attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
        try {
            for (String json : new String[] {
                    "{\"type\":\"RECONNECT\",\"sessionId\":\"session\",\"guestToken\":\"secret\"}",
                    "{\"type\":\"MOVE\",\"actionVersion\":\"round-2\"}",
                    "{\"type\":\"MOVE\",\"handIndices\":\"0,2\"}",
                    "{\"type\":\"MOVE\",\"action\":-2,\"row\":0,\"col\":1}",
                    "{\"type\":\"MOVE\",\"action\":0,\"targetSide\":2,\"targetIndex\":3}" }) {
                assertTrue(channel.writeOutbound(new TextWebSocketFrame(json)));
                TextWebSocketFrame fallback = channel.readOutbound();
                try { assertEquals(json, fallback.text()); } finally { fallback.release(); }
            }
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test
    void preservesWaitingGameTypeAndLegacyTimerFieldsAsOptionalTails() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            GameMessage waiting = new GameMessage(GameMessage.Type.WAITING);
            waiting.setGameType("BATTLESHIP");
            assertTrue(channel.writeOutbound(waiting));
            BinaryWebSocketFrame first = channel.readOutbound();
            try {
                ByteBuf bytes = first.content(); bytes.skipBytes(GameProtocol.HEADER_SIZE);
                for (int i = 0; i < 4; i++) assertNull(nullableString(bytes));
                assertEquals("BATTLESHIP", nullableString(bytes)); assertFalse(bytes.isReadable());
            } finally { first.release(); }
            GameMessage timer = new GameMessage(GameMessage.Type.TIMER_SYNC);
            timer.setTimeLeft(30); timer.setTotalTimeLeft(600);
            assertTrue(channel.writeOutbound(timer));
            BinaryWebSocketFrame second = channel.readOutbound();
            try {
                ByteBuf bytes = second.content(); bytes.skipBytes(GameProtocol.HEADER_SIZE);
                assertNull(nullableString(bytes)); assertNull(nullableString(bytes));
                assertEquals(30, bytes.readInt()); assertEquals(600, bytes.readInt()); assertFalse(bytes.isReadable());
            } finally { second.release(); }
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test
    void encodedMoveOriginMatchesTheInboundProtocol() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder(), new BinaryMessageDecoder());
        try {
            GameMessage move = new GameMessage(GameMessage.Type.MOVE);
            move.setRow(6); move.setCol(2); move.setFromRow(1); move.setFromCol(4); move.setMoveSeq(77);
            assertTrue(channel.writeOutbound(move));
            BinaryWebSocketFrame encoded = channel.readOutbound();
            try { assertTrue(channel.writeInbound(encoded.content().retain())); } finally { encoded.release(); }
            GameMessage decoded = channel.readInbound();
            assertEquals(1, decoded.getFromRow()); assertEquals(4, decoded.getFromCol());
            assertEquals(77, decoded.getMoveSeq());
            assertNull(channel.readInbound());
        } finally { channel.finishAndReleaseAll(); }
    }

    private static String nullableString(ByteBuf bytes) {
        if (bytes.readByte() == 0) return null;
        int length = bytes.readUnsignedShort();
        return bytes.readCharSequence(length, StandardCharsets.UTF_8).toString();
    }
}
