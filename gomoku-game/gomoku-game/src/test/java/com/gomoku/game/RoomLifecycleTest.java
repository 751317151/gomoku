package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.dto.PlayerInfoDto;
import com.gomoku.model.Player;
import com.google.gson.JsonParser;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import io.netty.channel.embedded.EmbeddedChannel;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

class RoomLifecycleTest {
    @TempDir Path dir;
    private RoomManager manager;
    private GameRecordService records;
    private EventService events;
    private final List<EmbeddedChannel> channels = new ArrayList<>();

    @BeforeEach void setUp() {
        records = new GameRecordService(dir.resolve("games"));
        records.init();
        GuestIdentityService guests = new GuestIdentityService(dir.resolve("guests.json"));
        guests.init();
        AccountService accounts = new AccountService(dir.resolve("accounts.json"), guests);
        accounts.init();
        FriendService friends = new FriendService(dir.resolve("friends.json"), accounts);
        friends.init();
        events = new EventService(dir.resolve("events.json"));
        events.init();
        manager = new RoomManager(new SimpleMeterRegistry(),
                new EloService(dir.resolve("elo.properties"), dir.resolve("legacy.json")), records,
                new SeasonService(records, dir.resolve("seasons.json")), friends, new PartyService(),
                events);
    }

    @AfterEach void close() {
        manager.notifyAllShutdown();
        for (EmbeddedChannel channel : channels) channel.finishAndReleaseAll();
        // 异步写盘线程可能在 JUnit 删除 @TempDir 之后重建 games/ 目录，
        // 导致 Windows 上删除失败。先等待所有待写任务落盘再交还临时目录。
        records.flushForTest();
    }

    private EmbeddedChannel channel() {
        EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel); return channel;
    }

    @Test void ipConnectionLimitCanBeRaisedForSharedNatWithoutChangingDefaultGuard() {
        assertEquals(16, manager.getMaxConnectionsPerIp());
        manager.setMaxConnectionsPerIp(2);
        assertEquals(2, manager.getMaxConnectionsPerIp());
        assertTrue(manager.checkIpLimit("198.51.100.10"));
        assertTrue(manager.checkIpLimit("198.51.100.10"));
        assertFalse(manager.checkIpLimit("198.51.100.10"));
        manager.releaseIp("198.51.100.10");
        assertTrue(manager.checkIpLimit("198.51.100.10"), "释放连接后应立即允许共享出口的新连接");
        manager.releaseIp("198.51.100.10");
        manager.releaseIp("198.51.100.10");
        manager.setMaxConnectionsPerIp(0);
        assertEquals(1, manager.getMaxConnectionsPerIp(), "零上限必须钳制为安全的至少 1 个连接");
    }

    private GameRoom create(EmbeddedChannel channel, int count) {
        return manager.joinGame(channel, "玩家", null, GameType.HIGH_CARD, null, null, true, count);
    }

    @Test void reconnectClearsExpiredTimestampAndReplacesOldConnection() {
        EmbeddedChannel original = channel(); GameRoom room = create(original, 3);
        Player old = manager.getPlayer(original);
        manager.handleDisconnect(original);
        @SuppressWarnings("unchecked") Map<String, Long> disconnected =
                (Map<String, Long>) ReflectionTestUtils.getField(manager, "disconnectedAt");
        disconnected.put(old.getId(), System.currentTimeMillis() - TimeUnit.MINUTES.toMillis(11));
        EmbeddedChannel resumed = channel();
        assertSame(room, manager.reconnect(resumed, old.getSessionId()));
        assertFalse(disconnected.containsKey(old.getId()));
        ReflectionTestUtils.invokeMethod(manager, "cleanupIdleRooms");
        assertNotNull(manager.getPlayerBySession(old.getSessionId()));
        assertSame(room, manager.getRoomByPlayer(manager.getPlayer(resumed)));
        assertFalse(original.isActive());
        assertNull(manager.getPlayer(original));
    }

    @Test void boundConnectionCannotStealAnotherSession() {
        EmbeddedChannel first = channel(), second = channel();
        GameRoom firstRoom = create(first, 3), secondRoom = create(second, 3);
        Player owner = manager.getPlayer(first), bound = manager.getPlayer(second);
        assertNull(manager.reconnect(second, owner.getSessionId()));
        assertSame(bound, manager.getPlayer(second));
        assertSame(secondRoom, manager.getRoomByPlayer(bound));
        assertSame(firstRoom, manager.getRoomByPlayer(owner));
        assertTrue(first.isActive());
    }

    @Test void roomSnapshotRestoresBoundedChatHistoryForReconnect() {
        EmbeddedChannel first = channel(), second = channel();
        GameRoom room = manager.joinGame(first, "甲", null, GameType.GOMOKU, null, null, true);
        manager.joinGame(second, "乙", room.getRoomId(), GameType.GOMOKU);
        Player a = manager.getPlayer(first);
        for (int i = 0; i < 45; i++) {
            ReflectionTestUtils.setField(a, "lastChatTime", new java.util.concurrent.atomic.AtomicLong(0));
            room.handleChat(a, "消息-" + i);
        }
        GameSyncDto sync = room.buildSyncDataForReconnect(a);
        List<Map<String, String>> history = sync.getRoomData().getChatHistory();
        assertNotNull(history);
        assertEquals(40, history.size());
        assertEquals("消息-5", history.get(0).get("message"));
        assertEquals("消息-44", history.get(39).get("message"));
    }

    @Test void quickMatchPrefersTheOldestCompatibleWaitingRoom() {
        EmbeddedChannel first = channel();
        GameRoom oldest = manager.joinGame(first, "先到玩家", null, GameType.GOMOKU, null, null, false);
        Player disconnected = manager.getPlayer(first);
        manager.handleDisconnect(first);
        first.close();

        EmbeddedChannel second = channel();
        GameRoom newer = manager.joinGame(second, "后到玩家", null, GameType.GOMOKU, null, null, false);
        assertNotSame(oldest, newer, "掉线宽限中的房间不能被新匹配占用");

        EmbeddedChannel resumed = channel();
        assertSame(oldest, manager.reconnect(resumed, disconnected.getSessionId()));
        @SuppressWarnings("unchecked") Map<String, GameRoom> rooms =
                (Map<String, GameRoom>) ReflectionTestUtils.getField(manager, "rooms");
        List<GameRoom> iterationOrder = new ArrayList<>();
        for (GameRoom room : rooms.values()) {
            if (room.getGameType() == GameType.GOMOKU && room.isAvailableForMatching()) {
                iterationOrder.add(room);
            }
        }
        assertEquals(2, iterationOrder.size());
        GameRoom firstByMapOrder = iterationOrder.get(0);
        GameRoom expectedOldest = iterationOrder.get(1);
        ReflectionTestUtils.setField(firstByMapOrder, "lastActivityTime", 200L);
        ReflectionTestUtils.setField(expectedOldest, "lastActivityTime", 100L);

        EmbeddedChannel third = channel();
        GameRoom matched = manager.joinGame(third, "新加入玩家", null, GameType.GOMOKU, null, null, false);
        assertSame(expectedOldest, matched, "兼容房间应按等待活跃时间优先，而非哈希遍历顺序");
        assertEquals(2, matched.getPlayerCount());
        assertEquals(1, (matched == oldest ? newer : oldest).getPlayerCount());
    }

    @Test void spectatorRefreshKeepsOnePublicSeatAndCanBecomePlayer() {
        EmbeddedChannel owner = channel(), spectator = channel(); GameRoom room = create(owner, 3);
        String code = room.getRoomId().replace("ROOM-", "").toLowerCase();
        assertSame(room, manager.spectateGame(spectator, "观众", code));
        assertSame(room, manager.spectateGame(spectator, "观众", code));
        assertEquals(1, room.getSpectatorCount());
        Player old = manager.getPlayer(spectator);
        manager.handleDisconnect(spectator);
        EmbeddedChannel replacement = channel();
        assertSame(room, manager.reconnect(replacement, old.getSessionId()));
        Player resumed = manager.getPlayer(replacement);
        assertEquals(0, resumed.getStone());
        assertEquals(1, room.getSpectatorCount());
        assertSame(resumed, room.getSpectators().get(0));
        assertFalse(room.handleCommand(resumed, MoveCommand.action(10), -1));
        assertSame(room, manager.joinGame(replacement, "观众", code, GameType.HIGH_CARD));
        assertEquals(0, room.getSpectatorCount());
        assertEquals(2, room.getPlayerCount());
        assertNull(manager.spectateGame(replacement, "观众", code));
    }

    @Test void switchingRoomsPreservesArchivedSeatAndDoesNotLeakPrivateHand() {
        EmbeddedChannel first = channel(), second = channel(), third = channel(), other = channel();
        GameRoom original = create(first, 3);
        manager.joinGame(second, "二号", original.getRoomId(), GameType.HIGH_CARD);
        manager.joinGame(third, "三号", original.getRoomId(), GameType.HIGH_CARD);
        Player historical = manager.getPlayer(third);
        GameRoom target = create(other, 3);
        assertSame(target, manager.spectateGame(third, "三号", target.getRoomId()));
        Player current = manager.getPlayer(third);
        assertNotSame(historical, current);
        assertEquals(3, historical.getStone()); assertEquals(0, current.getStone());
        assertFalse(original.hasPlayer(current));
        String publicView = new com.google.gson.Gson().toJson(original.buildSyncDataForReconnect(current));
        assertFalse(publicView.contains("\"hand\""));
        original.surrender(manager.getPlayer(first));
        records.flushForTest();
        GameRecord archived = records.getRecentGames(1).get(0);
        assertEquals(3, archived.getParticipants().size());
        assertEquals(3, archived.getParticipants().stream().filter(p -> p.getPlayerId().equals(historical.getId()))
                .findFirst().orElseThrow().getSide());
        assertSame(target, manager.getRoomByPlayer(current));
    }

    @Test void leavingSoloRoomStopsAiGameAndRemovesRoom() {
        EmbeddedChannel human = channel(); GameRoom room = create(human, 8);
        for (int i = 0; i < 7; i++) manager.addAI(human);
        assertEquals(GameRoom.State.PLAYING, room.getState());
        manager.leaveRoom(human);
        assertEquals(0, room.getPlayerCount());
        assertEquals(GameRoom.State.WAITING, room.getState());
        assertEquals(0, ((Number) manager.getStats().get("totalRooms")).intValue());
    }

    @Test void syncRestoresAuthoritativeSequenceTimersAndFinishedResult() {
        EmbeddedChannel first = channel(), second = channel();
        GameRoom room = manager.joinGame(first, "甲", null, GameType.GO9, null, null, true);
        manager.joinGame(second, "乙", room.getRoomId(), GameType.GO9);
        Player a = manager.getPlayer(first), b = manager.getPlayer(second);
        assertTrue(room.handlePass(a));
        GameSyncDto playing = room.buildSyncDataForReconnect(a);
        assertEquals(1, playing.getMoveCount()); assertEquals(1, playing.getMoveSeq());
        assertNotNull(playing.getTimers()); assertNull(playing.getGameOver());
        assertTrue(room.handlePass(b));
        GameSyncDto finished = room.buildSyncDataForReconnect(a);
        assertNotNull(finished.getGameOver());
        assertEquals(2, finished.getMoveCount());
        assertTrue(JsonParser.parseString(finished.getGameOver().getData()).getAsJsonObject().has("winningSides"));
    }

    @Test void settlementStampsActiveEventIntoRecord() {
        EventService.Event event = events.create("测试加成", "ALL", 50, "24h");
        EmbeddedChannel first = channel(), second = channel();
        GameRoom room = manager.joinGame(first, "甲", null, GameType.GOMOKU, null, null, true);
        manager.joinGame(second, "乙", room.getRoomId(), GameType.GOMOKU);
        room.surrender(manager.getPlayer(first));
        records.flushForTest();

        GameRecord archived = records.getRecentGames(1).get(0);
        assertEquals(event.id, archived.getEventId());
        assertEquals("测试加成", archived.getEventTitle());
        assertEquals(50, archived.getEventXpPercent());

        events.setActive(event.id, false);
        EmbeddedChannel third = channel(), fourth = channel();
        GameRoom later = manager.joinGame(third, "丙", null, GameType.GOMOKU, null, null, true);
        manager.joinGame(fourth, "丁", later.getRoomId(), GameType.GOMOKU);
        later.surrender(manager.getPlayer(third));
        records.flushForTest();

        GameRecord plain = records.getRecentGames(1).get(0);
        assertNull(plain.getEventId(), "活动暂停后新终局不再刻活动");
        assertEquals(0, plain.getEventXpPercent());
    }

    @Test void roomInfoShowsSeasonTierForPersistentIdentity() {
        // 本月四场胜利 = 12 赛季分 → 白银（阶梯 10 分起）
        for (int i = 0; i < 4; i++) {
            GameRecord win = new GameRecord();
            win.setRoomId("ROOM-TIER" + i);
            win.setGameType("HIGH_CARD");
            win.setEndedAt(System.currentTimeMillis() - i * 1000L);
            GameRecord.Participant winner = new GameRecord.Participant(
                    "p-tier" + i, "段位玩家", 1, "WIN", false, 1200, 1200, 0);
            winner.setIdentityId("tier-guest");
            win.getParticipants().add(winner);
            records.saveAsync(win);
        }
        records.flushForTest();
        GameRecord rec = new GameRecord();
        rec.setRoomId("ROOM-TIER");
        rec.setGameType("HIGH_CARD");
        rec.setEndedAt(System.currentTimeMillis());
        GameRecord.Participant me = new GameRecord.Participant("p-tier", "段位玩家", 1, "WIN", false, 1200, 1200, 0);
        me.setIdentityId("tier-guest");
        rec.getParticipants().add(me);
        records.saveAsync(rec);
        records.flushForTest();

        GameRoom room = create(channel(), 2);
        io.netty.channel.embedded.EmbeddedChannel bound = channel();
        assertTrue(manager.bindIdentity(bound, "段位玩家", "tier-guest"));
        assertSame(room, manager.joinGame(bound, "段位玩家",
                room.getRoomId().replace("ROOM-", ""), GameType.HIGH_CARD));

        Player joined = manager.getPlayer(bound);
        GameSyncDto sync = room.buildSyncDataForReconnect(joined);
        PlayerInfoDto dto = sync.getRoomData().getPlayers().stream()
                .filter(p -> "段位玩家".equals(p.getName())).findFirst().orElseThrow();
        assertEquals("白银", dto.getTier(), "座位信息应携带赛季段位徽章");
    }

    @Test void boundSeatsExposeStablePublicFriendCodesForPostgameSocial() {
        EmbeddedChannel first = channel(), second = channel();
        assertTrue(manager.bindIdentity(first, "甲", "identity-a"));
        assertTrue(manager.bindIdentity(second, "乙", "identity-b"));
        GameRoom room = manager.joinGame(first, "甲", null, GameType.GOMOKU, null, null, true);
        manager.joinGame(second, "乙", room.getRoomId(), GameType.GOMOKU);

        List<PlayerInfoDto> seats = room.buildSyncDataForReconnect(manager.getPlayer(first))
                .getRoomData().getPlayers();
        assertEquals(2, seats.size());
        for (PlayerInfoDto seat : seats) {
            assertTrue(seat.getFriendCode().matches("[A-HJ-NP-Z2-9]{8}"),
                    "真人座位必须带公开好友码，结算页才能打开赛后社交卡");
        }
        assertEquals(seats.get(0).getFriendCode(), room.buildSyncDataForReconnect(manager.getPlayer(first))
                .getRoomData().getPlayers().get(0).getFriendCode(), "同一身份的好友码必须稳定");
        assertNotEquals(seats.get(0).getFriendCode(), seats.get(1).getFriendCode());
    }

    @Test void roomDataExposesVisibilityAndAiSeatsForSettlementEntry() {
        EmbeddedChannel human = channel();
        GameRoom room = manager.joinGame(human, "房主", null, GameType.GOMOKU, null, null, true);
        GameSyncDto waiting = room.buildSyncDataForReconnect(manager.getPlayer(human));
        assertTrue(waiting.getRoomData().isPrivateRoom(), "房号房必须标为私有，结算页才不会引导去公开匹配");
        assertEquals(0, waiting.getRoomData().getAiSeats());
        assertEquals(1, waiting.getRoomData().getHumanSeats());

        manager.addAI(human);
        GameSyncDto withAi = room.buildSyncDataForReconnect(manager.getPlayer(human));
        assertEquals(1, withAi.getRoomData().getAiSeats(), "人机席位必须显式下发，而不是靠昵称猜测");
        assertTrue(withAi.getRoomData().getPlayers().stream().anyMatch(PlayerInfoDto::isAi));

        EmbeddedChannel publicHost = channel();
        GameRoom publicRoom = manager.joinGame(publicHost, "公开房主", null, GameType.GOMOKU);
        assertFalse(publicRoom.buildSyncDataForReconnect(manager.getPlayer(publicHost))
                .getRoomData().isPrivateRoom(), "快速匹配房应标为公开，允许结算页直接再匹配");
    }

    @Test void leavingSettlementKeepsOpponentOnResultAndNeverRequeuesTheSameRoom() {
        EmbeddedChannel first = channel(), second = channel();
        GameRoom finished = manager.joinGame(first, "甲", null, GameType.GOMOKU, null, null, false);
        manager.joinGame(second, "乙", finished.getRoomId(), GameType.GOMOKU);
        finished.surrender(manager.getPlayer(first));
        assertEquals(GameRoom.State.FINISHED, finished.getState());

        manager.leaveRoom(first);
        assertEquals(GameRoom.State.FINISHED, finished.getState(),
                "离开终局房不能把仍看结算的对手切回等待房");
        assertEquals(1, finished.getPlayerCount());
        assertFalse(finished.isAvailableForMatching());
        assertSame(finished, manager.getRoomByPlayer(manager.getPlayer(second)));

        GameRoom next = manager.joinGame(first, "甲", null, GameType.GOMOKU);
        assertNotSame(finished, next, "结算后再匹配不能回到刚离开的终局房");
        assertEquals(GameRoom.State.WAITING, next.getState());
        assertTrue(next.isAvailableForMatching());

        manager.leaveRoom(second);
        assertEquals(1, ((Number) manager.getStats().get("totalRooms")).intValue(),
                "最后一名真人离开终局房时房间必须被回收");
    }

    @Test void delayedAiRequestCannotFillTheNextRoom() {
        EmbeddedChannel host = channel();
        GameRoom old = create(host, 4);
        manager.leaveRoom(host);
        GameRoom next = create(host, 4);
        assertNull(manager.addAI(host, 4, null, old.getRoomId()));
        assertEquals(1, next.getPlayerCount());
        assertEquals(GameRoom.State.WAITING, next.getState());
        assertSame(next, manager.addAI(host, 4, null, next.getRoomId()));
        assertEquals(2, next.getPlayerCount());
    }

    @Test void spectatorsCannotFillWaitingSeatsEvenWithTheCorrectRoomId() {
        EmbeddedChannel host = channel(), viewer = channel();
        GameRoom room = create(host, 4);
        assertSame(room, manager.spectateGame(viewer, "观众", room.getRoomId()));
        assertNull(manager.addAI(viewer, 4, null, room.getRoomId()));
        assertNull(manager.addAI(viewer));
        assertEquals(1, room.getPlayerCount());
        assertEquals(GameRoom.State.WAITING, room.getState());
    }

    @Test void legacySeatedClientsCanStillFillButCannotChangeAStartedRoom() {
        EmbeddedChannel host = channel();
        GameRoom room = manager.joinGame(host, "房主", null, GameType.GOMOKU, null, null, true);
        assertSame(room, manager.addAI(host));
        assertEquals(GameRoom.State.PLAYING, room.getState());
        assertNull(manager.addAI(host, 4, null, room.getRoomId()));
        assertEquals(2, room.getPlayerCount());
    }

    @Test void settlementCarriesMachineReadableFinishReason() {
        EmbeddedChannel first = channel(), second = channel();
        GameRoom room = manager.joinGame(first, "甲", null, GameType.GOMOKU, null, null, true);
        manager.joinGame(second, "乙", room.getRoomId(), GameType.GOMOKU);
        room.surrender(manager.getPlayer(first));

        GameSyncDto sync = room.buildSyncDataForReconnect(manager.getPlayer(second));
        var data = JsonParser.parseString(sync.getGameOver().getData()).getAsJsonObject();
        assertEquals("SURRENDER", data.get("finishReason").getAsString(),
                "认输必须在结算数据中可识别，客户端不能据此显示五连原因");
        assertTrue(data.getAsJsonArray("forfeitedPlayerIds").size() >= 1);
    }

    @Test void playerNamesCannotOverrideFinishReasonForExplicitRoomLeave() {
        Map<String, String> observedReasons = new LinkedHashMap<>();
        for (String name : List.of("超时玩家", "认输玩家", "断线玩家")) {
            EmbeddedChannel leaving = channel(), staying = channel();
            GameRoom room = manager.joinGame(leaving, name, null, GameType.GOMOKU, null, null, true);
            manager.joinGame(staying, "继续对局的玩家", room.getRoomId(), GameType.GOMOKU);

            String leavingId = manager.getPlayer(leaving).getId();
            manager.leaveRoom(leaving);

            GameSyncDto resumed = room.buildSyncDataForReconnect(manager.getPlayer(staying));
            var over = JsonParser.parseString(resumed.getGameOver().getData()).getAsJsonObject();
            observedReasons.put(name, over.get("finishReason").getAsString());
            assertTrue(over.getAsJsonArray("forfeitedPlayerIds").toString().contains(leavingId));
        }

        Map<String, String> expectedReasons = Map.of(
                "超时玩家", "LEFT", "认输玩家", "LEFT", "断线玩家", "LEFT");
        assertEquals(expectedReasons, observedReasons,
                "machine-readable finish reason comes from the explicit LEAVE action, not player-supplied text");
    }
}
