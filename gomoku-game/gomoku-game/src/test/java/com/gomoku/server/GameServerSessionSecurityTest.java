package com.gomoku.server;

import com.gomoku.game.*;
import com.gomoku.model.GameMessage;
import com.gomoku.model.Player;
import com.google.gson.Gson;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 验证真实消息分发、房间席位和已撤销凭证之间的边界，防止只测 REST 新登录漏掉旧 WS。 */
class GameServerSessionSecurityTest {
    @TempDir Path dir;
    private final Gson gson = new Gson();
    private final List<EmbeddedChannel> channels = new ArrayList<>();
    private RoomManager manager;
    private GameRecordService records;
    private GuestIdentityService guests;
    private ModerationService moderation;
    private OfflineMessageService offlineMessages;
    private GameServerHandler handler;

    @BeforeEach void setUp() {
        records = new GameRecordService(dir.resolve("games"));
        records.init();
        guests = new GuestIdentityService(dir.resolve("guests.json"));
        guests.init();
        EventService events = new EventService(dir.resolve("events.json"));
        events.init();
        manager = new RoomManager(new SimpleMeterRegistry(),
                mock(EloService.class),
                records, new SeasonService(records, dir.resolve("seasons.json")),
                mock(FriendService.class), new PartyService(), events);
        moderation = mock(ModerationService.class);
        offlineMessages = mock(OfflineMessageService.class);
        when(offlineMessages.drain(anyString())).thenReturn(List.of());
        handler = new GameServerHandler(manager);
        ReflectionTestUtils.setField(handler, "guests", guests);
        ReflectionTestUtils.setField(handler, "analytics", mock(ProductAnalyticsService.class));
        ReflectionTestUtils.setField(handler, "moderation", moderation);
        ReflectionTestUtils.setField(handler, "friends", mock(FriendService.class));
        ReflectionTestUtils.setField(handler, "offlineMessages", offlineMessages);
    }

    @AfterEach void close() {
        manager.notifyAllShutdown();
        channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        records.flushForTest();
    }

    private EmbeddedChannel channel() {
        EmbeddedChannel channel = new EmbeddedChannel(handler);
        channels.add(channel);
        return channel;
    }

    private GameRoom seat(EmbeddedChannel channel, Map<String, String> identity) {
        if (identity != null) assertTrue(manager.bindIdentity(channel, "玩家",
                identity.get("id"), identity.get("token")));
        return manager.joinGame(channel, "玩家", null, GameType.GOMOKU, null, null, true);
    }

    private void reconnect(EmbeddedChannel channel, String sessionId, String token) {
        GameMessage message = new GameMessage(GameMessage.Type.RECONNECT);
        message.setSessionId(sessionId);
        message.setGuestToken(token);
        send(channel, message);
    }

    private void send(EmbeddedChannel channel, GameMessage message) {
        channel.writeInbound(new TextWebSocketFrame(gson.toJson(message)));
        channel.runPendingTasks();
    }

    private List<GameMessage> messages(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<GameMessage> result = new ArrayList<>();
        Object frame;
        while ((frame = channel.readOutbound()) != null) {
            assertTrue(frame instanceof TextWebSocketFrame);
            TextWebSocketFrame text = (TextWebSocketFrame) frame;
            try { result.add(gson.fromJson(text.text(), GameMessage.class)); }
            finally { text.release(); }
        }
        return result;
    }

    private void assertExpired(EmbeddedChannel channel) {
        assertTrue(messages(channel).stream().anyMatch(m -> m.getType() == GameMessage.Type.ERROR
                && "AUTH_EXPIRED".equals(m.getData())), "关闭前必须发出可识别的身份失效原因");
        assertFalse(channel.isActive());
        assertNull(manager.getPlayer(channel));
    }

    @Test void delayedScopedAiRequestIsRejectedByRealMessageDispatch() {
        EmbeddedChannel host = channel();
        GameRoom old = seat(host, null);
        manager.leaveRoom(host);
        GameRoom next = seat(host, null);
        messages(host);
        GameMessage request = new GameMessage(GameMessage.Type.ADD_AI);
        request.setRoomId(old.getRoomId());
        request.setData("4");
        send(host, request);
        assertEquals(1, next.getPlayerCount());
        assertTrue(messages(host).stream().anyMatch(m -> m.getType() == GameMessage.Type.ERROR
                && "ADD_AI_REJECTED".equals(m.getData()) && old.getRoomId().equals(m.getRoomId())));
        request.setRoomId(next.getRoomId());
        send(host, request);
        assertEquals(GameRoom.State.PLAYING, next.getState());
        assertFalse(messages(host).stream().anyMatch(m -> m.getType() == GameMessage.Type.ERROR));
    }

    @Test void legacyUnidentifiedSeatCanStillReconnectWithoutToken() {
        EmbeddedChannel original = channel();
        GameRoom room = seat(original, null);
        Player before = manager.getPlayer(original);
        original.close();
        EmbeddedChannel resumed = channel();
        reconnect(resumed, before.getSessionId(), null);
        assertSame(room, manager.getRoomByPlayer(manager.getPlayer(resumed)));
        assertNull(manager.getPlayer(resumed).getIdentityId());
        assertTrue(messages(resumed).stream().anyMatch(m -> m.getType() == GameMessage.Type.GAME_SYNC));
    }

    @Test void persistentSeatCannotBeRecoveredWithSessionIdAlone() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        GameRoom room = seat(original, identity);
        Player before = manager.getPlayer(original);
        EmbeddedChannel attacker = channel();
        reconnect(attacker, before.getSessionId(), null);
        assertExpired(attacker);
        assertSame(before, manager.getPlayer(original));
        assertSame(room, manager.getRoomByPlayer(before));
        assertTrue(original.isActive());
        assertNull(manager.reconnect(channel(), before.getSessionId()),
                "旧两参 API 也不能绕开持久身份校验");
    }

    @Test void revokedTokenCannotReviveDisconnectedSeat() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, identity);
        String session = manager.getPlayer(original).getSessionId();
        original.close();
        guests.revoke(identity.get("token"));
        EmbeddedChannel resumed = channel();
        reconnect(resumed, session, identity.get("token"));
        assertExpired(resumed);
        assertNotNull(manager.getPlayerBySession(session), "拒绝凭证不应删除合法账号仍可恢复的席位");
    }

    @Test void validDifferentIdentityCannotTakeSeatOrDisconnectOwner() {
        Map<String, String> owner = guests.issue(), other = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, owner);
        Player before = manager.getPlayer(original);
        EmbeddedChannel attacker = channel();
        reconnect(attacker, before.getSessionId(), other.get("token"));
        assertNull(manager.getPlayer(attacker));
        assertSame(before, manager.getPlayer(original));
        assertTrue(original.isActive());
        assertFalse(messages(attacker).stream().anyMatch(m -> m.getType() == GameMessage.Type.GAME_SYNC));
    }

    @Test void newValidTokenForSameIdentityCanResumeAfterPasswordRotation() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        GameRoom room = seat(original, identity);
        Player before = manager.getPlayer(original);
        String replacement = guests.replaceAllForIdentity(identity.get("id"));
        original.close();
        EmbeddedChannel resumed = channel();
        reconnect(resumed, before.getSessionId(), replacement);
        assertSame(room, manager.getRoomByPlayer(manager.getPlayer(resumed)));
        assertEquals(before.getId(), manager.getPlayer(resumed).getId());
        assertEquals(identity.get("id"), manager.getPlayer(resumed).getIdentityId());
        assertTrue(manager.isConnectionAuthorized(resumed, guests::resolve));
        assertTrue(messages(resumed).stream().anyMatch(m -> m.getType() == GameMessage.Type.GAME_SYNC));
    }

    @Test void reconnectedSocketRemainsTrackedByTokenForLogoutOtherDevices() {
        Map<String, String> identity = guests.issue();
        String trustedToken = guests.issueForId(identity.get("id"));
        EmbeddedChannel original = channel();
        seat(original, identity);
        String session = manager.getPlayer(original).getSessionId();
        original.close();
        EmbeddedChannel resumed = channel();
        reconnect(resumed, session, identity.get("token"));
        assertNotNull(manager.getPlayer(resumed));
        messages(resumed);
        guests.revokeOtherSessions(trustedToken);
        assertEquals(1, manager.disconnectOtherSessions(identity.get("id"), trustedToken, null));
        assertTrue(messages(resumed).stream().anyMatch(m -> "SESSION_REVOKED".equals(m.getData())));
        assertFalse(resumed.isActive());
        assertNull(manager.getPlayer(resumed));
        EmbeddedChannel retry = channel();
        reconnect(retry, session, identity.get("token"));
        assertExpired(retry);
    }

    @Test void revokedConnectedSocketCannotAddAiOrKeepItsIdentity() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        GameRoom room = seat(original, identity);
        messages(original);
        guests.revoke(identity.get("token"));
        send(original, new GameMessage(GameMessage.Type.ADD_AI));
        assertExpired(original);
        assertEquals(1, room.getPlayerCount());
        assertEquals(GameRoom.State.WAITING, room.getState());
        assertFalse(manager.isIdentityOnline(identity.get("id")));
    }

    @Test void revokedConnectedSocketCannotSendFriendMessages() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, identity);
        messages(original);
        guests.revoke(identity.get("token"));
        GameMessage direct = new GameMessage(GameMessage.Type.DIRECT_MSG);
        direct.setData("friend");
        direct.setMessage("不能再发送");
        send(original, direct);
        assertExpired(original);
        verify(offlineMessages, never()).store(anyString(), anyString(), anyString(), anyString());
    }

    @Test void hallBindCanReplaceRevokedTokenWithNewTokenForSameIdentity() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, identity);
        messages(original);
        String replacement = guests.replaceAllForIdentity(identity.get("id"));
        GameMessage bind = new GameMessage(GameMessage.Type.HALL_BIND);
        bind.setPlayerName("玩家");
        bind.setGuestToken(replacement);
        send(original, bind);
        assertTrue(original.isActive());
        assertTrue(manager.isConnectionAuthorized(original, guests::resolve));
        send(original, new GameMessage(GameMessage.Type.PING));
        assertTrue(original.isActive());
        assertFalse(messages(original).stream().anyMatch(m -> "AUTH_EXPIRED".equals(m.getData())));
    }

    @Test void pingReceivesApplicationHeartbeatAck() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, identity);
        messages(original);
        send(original, new GameMessage(GameMessage.Type.PING));
        assertTrue(messages(original).stream().anyMatch(m -> m.getType() == GameMessage.Type.PING));
        assertTrue(original.isActive());
    }

    @Test void bannedIdentityCannotBypassHallBanThroughReconnect() {
        Map<String, String> identity = guests.issue();
        EmbeddedChannel original = channel();
        seat(original, identity);
        String session = manager.getPlayer(original).getSessionId();
        original.close();
        when(moderation.isBanned(identity.get("id"))).thenReturn(true);
        EmbeddedChannel resumed = channel();
        reconnect(resumed, session, identity.get("token"));
        assertNull(manager.getPlayer(resumed));
        assertTrue(messages(resumed).stream().anyMatch(m -> m.getMessage() != null
                && m.getMessage().contains("封禁")));
    }
}
