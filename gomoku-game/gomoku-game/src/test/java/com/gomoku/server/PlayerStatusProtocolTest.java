package com.gomoku.server;

import com.gomoku.model.GameMessage;
import io.netty.buffer.ByteBuf;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.BinaryWebSocketFrame;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class PlayerStatusProtocolTest {
    @Test void connectionSnapshotIsAnOptionalTailAfterLegacyStatusFields() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            GameMessage status = new GameMessage(GameMessage.Type.PLAYER_STATUS);
            status.setRoomId("ROOM-TEST"); status.setPlayerId("player"); status.setMessage("连接断开");
            status.setData("{\"serverTime\":1000,\"seats\":[]}");
            assertTrue(channel.writeOutbound(status));
            BinaryWebSocketFrame frame = channel.readOutbound();
            try {
                ByteBuf payload = frame.content();
                assertEquals(GameProtocol.MAGIC, payload.readShort());
                assertEquals(GameProtocol.VERSION, payload.readByte());
                assertEquals(GameProtocol.TYPE_PLAYER_STATUS, payload.readByte());
                // 旧客户端仍能逐字读取既有字段；新快照仅附加在末尾。
                assertEquals("ROOM-TEST", nullableString(payload));
                assertEquals("player", nullableString(payload));
                assertEquals("连接断开", nullableString(payload));
                assertEquals(status.getData(), nullableString(payload));
                assertFalse(payload.isReadable());
            } finally { frame.release(); }
        } finally { channel.finishAndReleaseAll(); }
    }

    @Test void statusWithoutSnapshotRetainsLegacyTextAndNullableTail() {
        EmbeddedChannel channel = new EmbeddedChannel(new BinaryMessageEncoder());
        try {
            GameMessage status = new GameMessage(GameMessage.Type.PLAYER_STATUS);
            status.setMessage("已重连");
            channel.writeOutbound(status);
            BinaryWebSocketFrame frame = channel.readOutbound();
            try {
                ByteBuf payload = frame.content();
                payload.skipBytes(4);
                assertNull(nullableString(payload)); assertNull(nullableString(payload));
                assertEquals("已重连", nullableString(payload));
                assertNull(nullableString(payload));
                assertFalse(payload.isReadable());
            } finally { frame.release(); }
        } finally { channel.finishAndReleaseAll(); }
    }

    private String nullableString(ByteBuf payload) {
        if (payload.readByte() == 0) return null;
        int length = payload.readUnsignedShort();
        return payload.readCharSequence(length, StandardCharsets.UTF_8).toString();
    }
}
