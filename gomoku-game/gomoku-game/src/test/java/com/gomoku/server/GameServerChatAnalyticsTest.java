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
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 聊天指标必须以真实房间接受消息为准，限流和被拒请求不能抬高活跃数。 */
class GameServerChatAnalyticsTest {
    @TempDir Path dir;
    private final Gson gson = new Gson();
    private final List<EmbeddedChannel> channels = new ArrayList<>();
    private RoomManager manager;
    private GameRecordService records;
    private ModerationService moderation;
    private ProductAnalyticsService analytics;
    private GameServerHandler handler;

    @BeforeEach void setUp() {
        records = new GameRecordService(dir.resolve("games"));
        records.init();
        manager = new RoomManager(new SimpleMeterRegistry(), mock(EloService.class), records,
                new SeasonService(records, dir.resolve("seasons.json")),
                mock(FriendService.class), new PartyService(), mock(EventService.class));
        moderation = mock(ModerationService.class);
        analytics = mock(ProductAnalyticsService.class);
        handler = new GameServerHandler(manager);
        ReflectionTestUtils.setField(handler, "guests", mock(GuestIdentityService.class));
        ReflectionTestUtils.setField(handler, "moderation", moderation);
        ReflectionTestUtils.setField(handler, "analytics", analytics);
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

    private GameRoom seat(EmbeddedChannel channel) {
        return manager.joinGame(channel, "聊天玩家", null, GameType.GOMOKU, null, null, true);
    }

    private void chat(EmbeddedChannel channel, String text) {
        GameMessage message = new GameMessage(GameMessage.Type.CHAT);
        message.setMessage(text);
        channel.writeInbound(new TextWebSocketFrame(gson.toJson(message)));
        channel.runPendingTasks();
    }

    private List<GameMessage> drain(EmbeddedChannel channel) {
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

    @Test void acceptedMessageIsCountedOnceAfterRoomBroadcast() {
        EmbeddedChannel channel = channel();
        GameRoom room = seat(channel);
        Player player = manager.getPlayer(channel);
        drain(channel);
        chat(channel, "  一起来玩  ");
        verify(analytics).recordRoomChat();
        verifyNoMoreInteractions(analytics);
        assertEquals("一起来玩", room.buildSyncDataForReconnect(player)
                .getRoomData().getChatHistory().get(0).get("message"));
        assertEquals(1, drain(channel).stream().filter(m -> m.getType() == GameMessage.Type.GAME_CHAT).count());
    }

    @Test void throttledMessageDoesNotIncreaseCounterOrHistory() {
        EmbeddedChannel channel = channel();
        GameRoom room = seat(channel);
        Player player = manager.getPlayer(channel);
        // 固定限流前置条件，不依赖两条消息是否在一秒内调度。
        ReflectionTestUtils.setField(player, "lastChatTime", new AtomicLong(System.currentTimeMillis() + 60_000));
        chat(channel, "被限流的消息");
        verifyNoInteractions(analytics);
        assertTrue(room.buildSyncDataForReconnect(player).getRoomData().getChatHistory().isEmpty());
    }

    @Test void emptyAndControlOnlyMessagesDoNotIncreaseCounterOrHistory() {
        EmbeddedChannel channel = channel();
        GameRoom room = seat(channel);
        Player player = manager.getPlayer(channel);
        for (String text : new String[] {null, "", "   ", Character.toString((char) 0x85)}) {
            ReflectionTestUtils.setField(player, "lastChatTime", new AtomicLong(0));
            chat(channel, text);
        }
        verifyNoInteractions(analytics);
        assertTrue(room.buildSyncDataForReconnect(player).getRoomData().getChatHistory().isEmpty());
        chat(channel, "仍可发送正常消息");
        verify(analytics).recordRoomChat();
        assertEquals(1, room.buildSyncDataForReconnect(player).getRoomData().getChatHistory().size());
    }

    @Test void mutedPlayerDoesNotIncreaseCounterOrHistory() {
        EmbeddedChannel channel = channel();
        GameRoom room = seat(channel);
        Player player = manager.getPlayer(channel);
        when(moderation.isMuted(player.getIdentityId())).thenReturn(true);
        drain(channel);
        chat(channel, "禁言消息");
        verifyNoInteractions(analytics);
        assertTrue(room.buildSyncDataForReconnect(player).getRoomData().getChatHistory().isEmpty());
        assertTrue(drain(channel).stream().anyMatch(m -> m.getType() == GameMessage.Type.ERROR
                && m.getMessage().contains("禁言")));
    }

    @Test void unseatedAndDepartedConnectionsDoNotIncreaseCounter() {
        EmbeddedChannel unseated = channel();
        chat(unseated, "还没入房");
        EmbeddedChannel departed = channel();
        seat(departed);
        manager.leaveRoom(departed);
        chat(departed, "已经离房");
        verifyNoInteractions(analytics);
    }

    @Test void departedPlayerReferenceCannotAppendRoomChat() {
        EmbeddedChannel channel = channel();
        GameRoom room = seat(channel);
        Player departed = manager.getPlayer(channel);
        manager.leaveRoom(channel);
        room.handleChat(departed, "迟到的旧房消息");
        assertTrue(room.buildSyncDataForReconnect(departed).getRoomData().getChatHistory().isEmpty());
    }
}
