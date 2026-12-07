package com.gomoku.server;

import com.gomoku.model.GameMessage;
import io.netty.buffer.ByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class WebSocketFrameRouterTest {
    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidRequests")
    void rejectsWholeInvalidMessageBeforeNegotiationOrDispatch(String label, byte[] bytes) {
        EmbeddedChannel channel = new EmbeddedChannel(new WebSocketFrameRouter());
        BinaryWebSocketFrame request = new BinaryWebSocketFrame(Unpooled.wrappedBuffer(bytes));
        try {
            assertFalse(channel.writeInbound(request));
            assertEquals(0, request.refCnt());
            assertNull(channel.readInbound());
            assertNull(channel.attr(GameProtocol.BINARY_MODE).get());
            CloseWebSocketFrame close = channel.readOutbound();
            try { assertEquals(1002, close.statusCode()); } finally { close.release(); }
            assertFalse(channel.isActive());
        } finally { channel.finishAndReleaseAll(); }
    }

    private static Stream<Arguments> invalidRequests() {
        return Stream.of(
                Arguments.of("short header", new byte[] {(byte) 0xca, (byte) 0xfe, 1}),
                Arguments.of("bad magic", new byte[] {0, 0, 1, 1}),
                Arguments.of("unsupported version", new byte[] {(byte) 0xca, (byte) 0xfe, 2, 1}),
                Arguments.of("unknown type", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 99}),
                Arguments.of("server-only type", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 50}),
                Arguments.of("truncated move", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 5, 7, 7}),
                Arguments.of("truncated string", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 6, 0, 2, 65}),
                Arguments.of("invalid UTF-8", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 6, 0, 1, (byte) 0xff}),
                Arguments.of("invalid nullable flag", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 4, 2, 0, 0}),
                Arguments.of("trailing bytes", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 1, 0}),
                Arguments.of("two requests in one message", new byte[] {(byte) 0xca, (byte) 0xfe, 1, 1, (byte) 0xca, (byte) 0xfe, 1, 8}));
    }

    @Test
    void aggregatesFragmentedBinaryBeforeDispatchAndKeepsJsonAvailable() {
        EmbeddedChannel channel = new EmbeddedChannel(new WebSocketFrameAggregator(65536), new WebSocketFrameRouter());
        BinaryWebSocketFrame first = new BinaryWebSocketFrame(false, 0, Unpooled.wrappedBuffer(new byte[] {(byte) 0xca, (byte) 0xfe}));
        ContinuationWebSocketFrame second = new ContinuationWebSocketFrame(true, 0, Unpooled.wrappedBuffer(new byte[] {1, 1}));
        try {
            assertFalse(channel.writeInbound(first));
            assertNull(channel.attr(GameProtocol.BINARY_MODE).get());
            assertTrue(channel.writeInbound(second));
            GameMessage decoded = channel.readInbound();
            assertEquals(GameMessage.Type.GET_ROOMS, decoded.getType());
            assertEquals(Boolean.TRUE, channel.attr(GameProtocol.BINARY_MODE).get());
            assertEquals(0, first.refCnt()); assertEquals(0, second.refCnt());
            assertFalse(channel.writeInbound(new TextWebSocketFrame(false, 0, "{\"type\":")));
            assertTrue(channel.writeInbound(new ContinuationWebSocketFrame(true, 0, "\"GET_ROOMS\"}")));
            TextWebSocketFrame text = channel.readInbound();
            try { assertEquals("{\"type\":\"GET_ROOMS\"}", text.text()); } finally { text.release(); }
            assertTrue(channel.isActive());
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test
    void incompleteCompleteMessageCannotWaitForAnotherWebSocketRequest() {
        EmbeddedChannel channel = new EmbeddedChannel(new WebSocketFrameRouter());
        ByteBuf move = Unpooled.buffer().writeShort(GameProtocol.MAGIC).writeByte(GameProtocol.VERSION)
                .writeByte(GameProtocol.TYPE_MOVE).writeByte(7).writeByte(7);
        try {
            assertFalse(channel.writeInbound(new BinaryWebSocketFrame(move)));
            assertFalse(channel.isActive());
            assertNull(channel.attr(GameProtocol.BINARY_MODE).get());
            assertNull(channel.readInbound());
        } finally { channel.finishAndReleaseAll(); }
    }
}
