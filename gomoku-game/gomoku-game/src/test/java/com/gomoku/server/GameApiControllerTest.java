package com.gomoku.server;

import com.gomoku.game.AccountService;
import com.gomoku.game.GameRecommendationService;
import com.gomoku.game.GameRecord;
import com.gomoku.game.GameRecordService;
import com.gomoku.game.GuestIdentityService;
import com.gomoku.game.FriendService;
import com.gomoku.game.PartyService;
import com.gomoku.game.ProductAnalyticsService;
import com.gomoku.game.RoomManager;
import com.gomoku.game.SeasonService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.ArrayList;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 推荐接口必须服务端记录曝光，避免只靠客户端上报伪造漏斗。 */
class GameApiControllerTest {

    @TempDir Path dir;

    @AfterEach
    void stopAnalytics() {
        if (analytics != null) analytics.shutdown();
    }

    private ProductAnalyticsService analytics;

    @Test
    void recommendationsEndpointRecordsServerSideExposure() throws Exception {
        Path recordsDir = dir.resolve("records");
        Files.createDirectories(recordsDir);
        GameRecordService records = new GameRecordService(recordsDir);
        try {
            SeasonService seasons = new SeasonService(records, dir.resolve("seasons.json"));
            GuestIdentityService guests = new GuestIdentityService(dir.resolve("guests.json"));
            guests.init();
            AccountService accounts = new AccountService(dir.resolve("accounts.json"), guests);
            accounts.init();
            FriendService friends = new FriendService(dir.resolve("friends.json"), accounts);
            friends.init();
            RoomManager rooms = new RoomManager(new SimpleMeterRegistry(),
                    new com.gomoku.game.EloService() {
                        @Override public java.util.List<Map<String, Object>> getLeaderboard(
                                com.gomoku.game.GameType gameType, int topN) {
                            return new java.util.ArrayList<>();
                        }
                    },
                    records, seasons, friends, new PartyService(),
                    new com.gomoku.game.EventService(dir.resolve("events.json")));
            GameRecommendationService recommendations = new GameRecommendationService(records);
            analytics = new ProductAnalyticsService(dir.resolve("analytics"));
            analytics.init();
            GameApiController controller = new GameApiController(
                    rooms, records, seasons, guests, recommendations, analytics);
            MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller).build();

            mockMvc.perform(get("/api/recommendations").param("limit", "3"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendations.length()").value(3))
                    .andExpect(jsonPath("$.identityBound").value(false));

            Map<String, Object> funnel = analytics.overview(1);
            @SuppressWarnings("unchecked")
            Map<String, Object> recommendation = (Map<String, Object>) funnel.get("recommendation");
            org.junit.jupiter.api.Assertions.assertEquals(0, recommendation.get("shownUsers"),
                    "匿名请求没有持久身份，不能伪造访客");

            String token = guests.issue().get("token");
            mockMvc.perform(get("/api/recommendations").param("limit", "3")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.identityBound").value(true));
            analytics.flush();
            recommendation = (Map<String, Object>) analytics.overview(1).get("recommendation");
            org.junit.jupiter.api.Assertions.assertEquals(1, recommendation.get("shownUsers"));
            org.junit.jupiter.api.Assertions.assertEquals(1, recommendation.get("shownEvents"));
        } finally {
            records.shutdown();
        }
    }

    @Test
    void publicArchiveEndpointsDoNotExposeParticipantIdentifiers() throws Exception {
        Path recordsDir = dir.resolve("public-records");
        GameRecordService records = new GameRecordService(recordsDir);
        try {
            records.init();
            GameRecord record = new GameRecord();
            record.setId("PUBLIC-PRIVACY-1");
            record.setGameType("GOMOKU");
            record.setRoomId("ROOM-PUBLIC");
            record.setStartedAt(1000L);
            record.setEndedAt(2000L);
            record.setWinnerName("PublicPlayer");
            record.setReason("五子连珠！");
            record.setMoveCount(1);
            record.setRanked(true);
            record.setMoveHistory(List.of(new int[]{7, 7, 1}));
            record.setMoveEffects(List.of(List.of()));
            GameRecord.Participant participant = new GameRecord.Participant("session-secret", "PublicPlayer", 1,
                    "WIN", false, 1200, 1216, 16);
            participant.setIdentityId("identity-stable-secret");
            record.setParticipants(new ArrayList<>(List.of(participant)));
            records.saveAsync(record);
            records.flushForTest();

            SeasonService seasons = new SeasonService(records, dir.resolve("public-seasons.json"));
            GuestIdentityService guests = new GuestIdentityService(dir.resolve("public-guests.json"));
            guests.init();
            AccountService accounts = new AccountService(dir.resolve("public-accounts.json"), guests);
            accounts.init();
            FriendService friends = new FriendService(dir.resolve("public-friends.json"), accounts);
            friends.init();
            RoomManager rooms = new RoomManager(new SimpleMeterRegistry(), new com.gomoku.game.EloService() {
                @Override public List<Map<String, Object>> getLeaderboard(com.gomoku.game.GameType gameType, int topN) {
                    return new ArrayList<>();
                }
            }, records, seasons, friends, new PartyService(),
                    new com.gomoku.game.EventService(dir.resolve("public-events.json")));
            GameRecommendationService recommendations = new GameRecommendationService(records);
            analytics = new ProductAnalyticsService(dir.resolve("public-analytics"));
            analytics.init();
            MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new GameApiController(
                    rooms, records, seasons, guests, recommendations, analytics)).build();

            mockMvc.perform(get("/api/games"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].participants[0].name").value("PublicPlayer"))
                    .andExpect(jsonPath("$[0].participants[0].eloChange").value(16))
                    .andExpect(jsonPath("$[0].participants[0].identityId").doesNotExist())
                    .andExpect(jsonPath("$[0].participants[0].playerId").doesNotExist());

            mockMvc.perform(get("/api/games/PUBLIC-PRIVACY-1"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.participants[0].name").value("PublicPlayer"))
                    .andExpect(jsonPath("$.participants[0].eloChange").value(16))
                    .andExpect(jsonPath("$.moveHistory.length()").value(1))
                    .andExpect(jsonPath("$.moveEffects.length()").value(1))
                    .andExpect(jsonPath("$.participants[0].identityId").doesNotExist())
                    .andExpect(jsonPath("$.participants[0].playerId").doesNotExist());

            mockMvc.perform(get("/api/player/PublicPlayer/games"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].participants[0].name").value("PublicPlayer"))
                    .andExpect(jsonPath("$[0].participants[0].identityId").doesNotExist())
                    .andExpect(jsonPath("$[0].participants[0].playerId").doesNotExist());

            org.junit.jupiter.api.Assertions.assertEquals("identity-stable-secret",
                    records.getRecord("PUBLIC-PRIVACY-1").getParticipants().get(0).getIdentityId(),
                    "公开映射不得清除内部归档中的身份关联");
        } finally {
            records.shutdown();
        }
    }
}
