package com.gomoku.server;

import com.gomoku.game.RoomManager;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.DefaultFullHttpRequest;
import io.netty.handler.codec.http.FullHttpRequest;
import io.netty.handler.codec.http.FullHttpResponse;
import io.netty.handler.codec.http.HttpHeaderNames;
import io.netty.handler.codec.http.HttpMethod;
import io.netty.handler.codec.http.HttpVersion;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class WebSocketIpLimitHandlerTest {

    @Test
    void silentWebSocketHandshakesConsumeTheIpLimitUntilTheirChannelsClose() {
        LimitFixture limit = new LimitFixture(1);
        EmbeddedChannel first = channel(limit.manager);
        EmbeddedChannel rejected = channel(limit.manager);

        assertTrue(first.writeInbound(handshake("198.51.100.10")));
        releaseInbound(first);
        assertEquals(1, limit.count("198.51.100.10"),
                "连接在发送任何业务帧前就必须占用 IP 额度");

        assertFalse(rejected.writeInbound(handshake("198.51.100.10")),
                "同一 IP 的超限握手应被消费并拒绝");
        FullHttpResponse response = rejected.readOutbound();
        assertNotNull(response);
        assertEquals(429, response.status().code());
        ReferenceCountUtil.release(response);
        rejected.runPendingTasks();
        assertEquals(1, limit.count("198.51.100.10"),
                "被拒绝的握手不得泄漏或释放已有连接的额度");

        first.finishAndReleaseAll();
        assertEquals(0, limit.count("198.51.100.10"), "静默连接关闭后应释放额度");

        EmbeddedChannel replacement = channel(limit.manager);
        assertTrue(replacement.writeInbound(handshake("198.51.100.10")),
                "释放额度后同一 IP 应可重新连接");
        releaseInbound(replacement);
        replacement.finishAndReleaseAll();
        rejected.finishAndReleaseAll();
    }

    @Test
    void trustedForwardedClientIpsHaveIndependentLimits() {
        LimitFixture limit = new LimitFixture(1);
        EmbeddedChannel first = channel(limit.manager);
        EmbeddedChannel second = channel(limit.manager);

        assertTrue(first.writeInbound(handshake("198.51.100.10")));
        assertTrue(second.writeInbound(handshake("203.0.113.20")),
                "受信代理下不同 X-Forwarded-For 客户端不能共用代理 IP 的额度");
        releaseInbound(first);
        releaseInbound(second);
        assertEquals(1, limit.count("198.51.100.10"));
        assertEquals(1, limit.count("203.0.113.20"));

        first.finishAndReleaseAll();
        second.finishAndReleaseAll();
        assertEquals(0, limit.count("198.51.100.10"));
        assertEquals(0, limit.count("203.0.113.20"));
    }

    private static EmbeddedChannel channel(RoomManager manager) {
        return new EmbeddedChannel(
                new ClientAddressHandler(true),
                new WebSocketIpLimitHandler(manager));
    }

    private static FullHttpRequest handshake(String clientIp) {
        FullHttpRequest request = new DefaultFullHttpRequest(
                HttpVersion.HTTP_1_1, HttpMethod.GET, "/ws");
        request.headers().set(HttpHeaderNames.HOST, "localhost");
        request.headers().set(HttpHeaderNames.CONNECTION, "Upgrade");
        request.headers().set(HttpHeaderNames.UPGRADE, "websocket");
        request.headers().set("Sec-WebSocket-Version", "13");
        request.headers().set("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==");
        request.headers().set("X-Forwarded-For", clientIp);
        return request;
    }

    private static void releaseInbound(EmbeddedChannel channel) {
        Object request = channel.readInbound();
        assertNotNull(request);
        ReferenceCountUtil.release(request);
    }

    private static final class LimitFixture {
        private final Map<String, Integer> activeByIp = new HashMap<>();
        private final RoomManager manager = mock(RoomManager.class);

        private LimitFixture(int maxPerIp) {
            when(manager.getMaxConnectionsPerIp()).thenReturn(maxPerIp);
            when(manager.checkIpLimit(anyString())).thenAnswer(invocation -> {
                String ip = invocation.getArgument(0);
                synchronized (activeByIp) {
                    int next = activeByIp.getOrDefault(ip, 0) + 1;
                    if (next > maxPerIp) return false;
                    activeByIp.put(ip, next);
                    return true;
                }
            });
            doAnswer(invocation -> {
                String ip = invocation.getArgument(0);
                synchronized (activeByIp) {
                    int current = activeByIp.getOrDefault(ip, 0);
                    if (current <= 1) activeByIp.remove(ip);
                    else activeByIp.put(ip, current - 1);
                }
                return null;
            }).when(manager).releaseIp(anyString());
        }

        private int count(String ip) {
            synchronized (activeByIp) {
                return activeByIp.getOrDefault(ip, 0);
            }
        }
    }
}
