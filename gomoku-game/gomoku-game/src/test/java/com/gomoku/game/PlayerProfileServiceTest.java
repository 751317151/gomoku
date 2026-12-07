package com.gomoku.game;

import com.gomoku.model.Player;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.lang.reflect.Method;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 玩家名片：公开码定位、隐私边界、派生统计、最近对局和一对一手交战绩。
 */
class PlayerProfileServiceTest {

    @TempDir
    Path temp;

    private GameRecordService records;
    private FriendService friends;
    private SeasonService seasons;
    private PlayerProfileService service;

    @BeforeEach
    void setUp() {
        records = new GameRecordService(temp.resolve("games"));
        records.init();
        GuestIdentityService guests = new GuestIdentityService(temp.resolve("guests.json"));
        AccountService accounts = new AccountService(temp.resolve("accounts.json"), guests);
        friends = new FriendService(temp.resolve("friends.json"), accounts);
        friends.init();
        seasons = new SeasonService(records, temp.resolve("seasons.json"));
        CheckInService checkIns = new CheckInService(temp.resolve("checkins.json"));
        DailyQuestService quests = new DailyQuestService(temp.resolve("quests.json"), records);
        PlayerProgressService progress = new PlayerProgressService(records);
        RoomManager rooms = mock(RoomManager.class);
        when(rooms.getIdentityPresence(anyString())).thenReturn(Map.of("online", true));
        service = new PlayerProfileService(friends, accounts, records, progress, seasons, checkIns, quests, rooms);
    }

    @AfterEach
    void tearDown() {
        if (records != null) records.shutdown();
    }

    @Test
    void profileUsesCodeDerivesStatsAndProtectsIdentity() {
        play("ROOM-A", "id-a", "阿甲", "id-b", "阿乙", true);
        play("ROOM-B", "id-a", "阿甲", "id-b", "阿乙", false);
        String code = friends.friendCodeOf("id-a");

        Map<String, Object> self = service.profile(code.toLowerCase(), "id-a");
        assertNotNull(self);
        assertEquals("self", self.get("relationship"));
        assertEquals("id-a", self.get("id"));
        assertEquals("阿甲", self.get("name"));
        assertEquals(2, self.get("totalGames"));
        assertEquals(1, self.get("wins"));
        assertEquals(1, self.get("losses"));
        assertEquals(50.0, ((Number) self.get("winRate")).doubleValue(), 0.01);
        assertTrue(((Number) self.get("level")).intValue() >= 1);
        assertNotNull(self.get("season"));
        assertTrue(((List<?>) self.get("recentGames")).size() >= 2);
        assertTrue(((List<?>) self.get("achievements")).size() >= 1, "首局成就应已解锁");

        Map<String, Object> stranger = service.profile(code, "id-b");
        assertEquals("none", stranger.get("relationship"));
        assertFalse(stranger.containsKey("id"), "陌生人名片不应暴露身份 ID");
        assertFalse(stranger.containsKey("online"), "陌生人名片不应暴露在线状态");
        assertNotNull(stranger.get("headToHead"), "一对一交手记录可公开");

        friends.request("id-b", "id-a");
        friends.accept("id-a", "id-b");
        Map<String, Object> friend = service.profile(code, "id-b");
        assertEquals("friend", friend.get("relationship"));
        assertEquals("id-a", friend.get("id"));
        assertEquals(true, friend.get("online"));
    }

    @Test
    void headToHeadCountsOnlyTwoHumanPlayersAndUsesViewerPerspective() {
        play("ROOM-1", "id-a", "阿甲", "id-b", "阿乙", true);  // A 胜
        play("ROOM-2", "id-a", "阿甲", "id-b", "阿乙", false); // B 胜

        // 多人局不计入一对一：即使 A/B 都在，第三人的胜负无法解释成单挑。
        records.saveAsync(multiRecord("MULTI-1", "id-a", "id-b", "id-c"));

        // 人机局也不计入：对手不是另一个持久身份。
        Player human = player("p-ai", "id-a", "阿甲");
        GameRoom aiRoom = room("ROOM-AI", 2);
        aiRoom.addPlayer(human);
        aiRoom.addAI(2);
        aiRoom.surrender(human);

        Map<String, Object> profile = service.profile(friends.friendCodeOf("id-a"), "id-b");
        Map<?, ?> h2h = (Map<?, ?>) profile.get("headToHead");
        assertEquals(2, h2h.get("games"), "只应统计两局真人一对一");
        assertEquals(1, h2h.get("wins"), "查看者 B 赢了一局");
        assertEquals(1, h2h.get("losses"), "查看者 B 输了一局");
        assertEquals(0, h2h.get("draws"));
    }

    @Test
    void recentPlayersAggregatesOpponentsAndOnlyExposesFriendPresence() {
        play("ROOM-R1", "id-a", "阿甲", "id-b", "阿乙", true);
        play("ROOM-R2", "id-a", "阿甲", "id-b", "阿乙", false);
        play("ROOM-R3", "id-a", "阿甲", "id-c", "阿丙", true);

        // 人机局与人机席位不得出现在最近同玩里。
        Player human = player("p-recent-ai", "id-a", "阿甲");
        GameRoom aiRoom = room("ROOM-RECENT-AI", 2);
        aiRoom.addPlayer(human);
        aiRoom.addAI(2);
        aiRoom.surrender(human);

        List<Map<String, Object>> recent = service.recentPlayers("id-a", 10);
        assertEquals(2, recent.size(), "只应聚合两个真人对手");
        Map<String, Object> b = findByName(recent, "阿乙");
        Map<String, Object> c = findByName(recent, "阿丙");
        assertNotNull(b);
        assertNotNull(c);
        assertEquals(2, b.get("games"));
        assertEquals("none", b.get("relationship"));
        assertFalse(b.containsKey("id"), "最近同玩列表不应暴露身份 ID");
        assertFalse(b.containsKey("online"), "非好友不应暴露在线状态");
        assertEquals("GOMOKU", b.get("gameType"));
        assertNotNull(b.get("lastPlayedAt"));

        friends.request("id-b", "id-a");
        friends.accept("id-a", "id-b");
        Map<String, Object> friend = findByName(service.recentPlayers("id-a", 10), "阿乙");
        assertEquals("friend", friend.get("relationship"));
        assertEquals(true, friend.get("online"), "好友可看到在线状态");

        List<Map<String, Object>> capped = service.recentPlayers("id-a", 1);
        assertEquals(1, capped.size(), "limit 应限制返回条数");
    }

    private static Map<String, Object> findByName(List<Map<String, Object>> rows, String name) {
        return rows.stream().filter(row -> name.equals(row.get("name"))).findFirst().orElse(null);
    }

    @Test
    void unknownOrMalformedCodeReturnsNull() {
        assertNull(service.profile("ABCDEFGH", "id-a"));
        assertNull(service.profile("../etc/passwd", "id-a"));
        assertNull(service.profile(null, "id-a"));
    }

    private void play(String roomId, String aId, String aName, String bId, String bName, boolean aWins) {
        GameRoom room = room(roomId, 2);
        Player a = player("p-" + roomId + "-a", aId, aName);
        Player b = player("p-" + roomId + "-b", bId, bName);
        room.addPlayer(a);
        room.addPlayer(b);
        if (aWins) {
            room.handleMove(a, 7, 7, 1);
            room.surrender(b);
        } else {
            room.handleMove(a, 7, 7, 1);
            room.surrender(a);
        }
    }

    private GameRoom room(String roomId, int size) {
        GameRoom room = new GameRoom(roomId, GameType.GOMOKU, false, size);
        room.setEloService(new EloService(temp.resolve("elo-" + roomId + ".properties"), null));
        room.setRecordService(records);
        room.setSeasonService(seasons);
        room.setFriendService(friends);
        return room;
    }

    private static Player player(String id, String identityId, String name) {
        Player player = new Player(id, name, null);
        player.setIdentityId(identityId);
        return player;
    }

    private static GameRecord multiRecord(String id, String... identityIds) {
        GameRecord record = new GameRecord();
        record.setId(id);
        record.setGameType("UNO");
        record.setRoomId("ROOM-MULTI");
        record.setStartedAt(System.currentTimeMillis() - 60_000L);
        record.setEndedAt(System.currentTimeMillis() - 1_000L);
        record.setMoveCount(20);
        List<GameRecord.Participant> participants = new ArrayList<>();
        for (int i = 0; i < identityIds.length; i++) {
            GameRecord.Participant p = new GameRecord.Participant();
            p.setIdentityId(identityIds[i]);
            p.setName("玩家" + (i + 1));
            p.setSide(i + 1);
            p.setResult(i == 0 ? "WIN" : "LOSE");
            participants.add(p);
        }
        record.setParticipants(participants);
        return record;
    }
}