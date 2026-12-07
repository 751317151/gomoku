package com.gomoku.game;

import com.google.gson.JsonParser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 产品漏斗单测：去重、AI/真人拆分、等待分桶、失败率、留存边界与隐私最小化。
 * 用固定时钟和隔离目录，避免依赖机器时区与真实运行数据。
 */
class ProductAnalyticsServiceTest {

    @TempDir Path dir;

    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 21);

    private static class FixedClock extends ProductAnalyticsService {
        long clock = TODAY.atTime(12, 0).atZone(ZONE).toInstant().toEpochMilli();

        FixedClock(Path dir) { super(dir); }

        @Override long now() { return clock; }

        @Override ZoneId zone() { return ZONE; }

        void advanceDays(int days) { clock += days * 86_400_000L; }
        void setDay(LocalDate day) { clock = day.atTime(12, 0).atZone(ZONE).toInstant().toEpochMilli(); }
    }

    private FixedClock service;

    private FixedClock newService() {
        FixedClock created = new FixedClock(dir.resolve("analytics"));
        created.init();
        service = created;
        return created;
    }

    @AfterEach
    void shutdown() {
        if (service != null) service.shutdown();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> stages(ProductAnalyticsService service) {
        return (List<Map<String, Object>>) service.overview(7).get("stages");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> stage(List<Map<String, Object>> rows, String key) {
        for (Map<String, Object> row : rows) if (key.equals(row.get("key"))) return row;
        throw new AssertionError("缺少阶段 " + key);
    }

    @Test
    void funnelDeduplicatesUsersAndCountsEventsSeparately() {
        FixedClock s = newService();
        s.recordLobbyEnter("u1");
        s.recordLobbyEnter("u1"); // 刷新/重连不应抬高漏斗人数
        s.recordLobbyEnter("u2");
        s.recordModeSelect("u1");
        s.recordMatchStart("u1", "QUICK");
        s.recordGameStart("u1", "QUICK", 3200);
        s.recordGameFinish("u1", "QUICK");
        s.recordRematch("u1", "QUICK");

        List<Map<String, Object>> rows = stages(s);
        assertEquals(2, stage(rows, "lobbyEnter").get("users"));
        assertEquals(3, stage(rows, "lobbyEnter").get("events"), "重复进入计为事件，但用户去重");
        assertEquals(1, stage(rows, "matchStart").get("users"));
        assertEquals(1, stage(rows, "rematch").get("users"));
        assertEquals(50.0, stage(rows, "matchStart").get("conversion"), "1/2 进入大厅的人成功入座");
        assertEquals(50.0, stage(rows, "gameFinish").get("conversion"), "完局用户同样以进入大厅人数为分母");
    }

    @Test
    void socialCountersAreIncludedWithoutStoringMessageContent() {
        FixedClock s = newService();
        s.recordRoomChat();
        s.recordRoomChat();
        s.recordDuelInvite();
        s.recordDuelStart();

        @SuppressWarnings("unchecked") Map<String, Object> social =
                (Map<String, Object>) s.overview(7).get("social");
        assertEquals(2, social.get("roomChatMessages"));
        assertEquals(1, social.get("duelInvites"));
        assertEquals(1, social.get("duelStarts"));
        var stored = JsonParser.parseString(s.snapshotJson()).getAsJsonObject()
                .getAsJsonObject(TODAY.toString());
        assertEquals(2, stored.get("roomChatMessages").getAsInt());
        assertTrue(stored.getAsJsonObject("users").entrySet().isEmpty(),
                "社交统计只增加计数，不附带任何身份或消息内容");
        assertTrue(((List<?>) s.overview(7).get("definitions")).stream()
                .anyMatch(text -> text.toString().contains("社交")), "必须解释社交事件的统计口径");
    }

    @Test
    void socialCountersSurviveRestartAndRespectTheDateWindow() throws Exception {
        FixedClock s = newService();
        s.setDay(TODAY.minusDays(7));
        s.recordRoomChat();
        s.recordDuelInvite();
        s.recordDuelStart();
        s.setDay(TODAY.minusDays(1));
        s.recordRoomChat();
        s.recordDuelInvite();
        s.setDay(TODAY);
        s.recordRoomChat();
        s.recordDuelStart();
        s.shutdown();

        FixedClock reloaded = newService();
        assertEquals(Map.of("roomChatMessages", 2, "duelInvites", 1, "duelStarts", 1),
                reloaded.overview(7).get("social"));
        assertEquals(Map.of("roomChatMessages", 1, "duelInvites", 0, "duelStarts", 1),
                reloaded.overview(1).get("social"));
        assertEquals(Map.of("roomChatMessages", 3, "duelInvites", 2, "duelStarts", 2),
                reloaded.overview(8).get("social"));
        assertTrue(Files.exists(dir.resolve("analytics").resolve(TODAY.minusDays(1) + ".json")));
    }

    @Test
    void legacyAnalyticsWithoutSocialFieldsRemainReadable() throws Exception {
        Path analytics = dir.resolve("analytics");
        Files.createDirectories(analytics);
        Files.writeString(analytics.resolve(TODAY + ".json"),
                "{\"date\":\"" + TODAY + "\",\"counts\":{\"lobbyEnter\":{\"NEUTRAL\":3}}}");
        FixedClock s = newService();
        assertEquals(Map.of("roomChatMessages", 0, "duelInvites", 0, "duelStarts", 0),
                s.overview(7).get("social"));
        assertEquals(3, stage(stages(s), "lobbyEnter").get("events"));
        s.recordDuelStart();
        s.flush();
        var stored = JsonParser.parseString(Files.readString(analytics.resolve(TODAY + ".json")))
                .getAsJsonObject();
        assertEquals(1, stored.get("duelStarts").getAsInt());
        assertEquals(3, stored.getAsJsonObject("counts").getAsJsonObject("lobbyEnter")
                .get("NEUTRAL").getAsInt());
    }

    @Test
    void socialEventsMarkTheSameDayDirtyWhenTheClockCrossesMidnight() throws Exception {
        class MidnightClock extends FixedClock {
            boolean crossAfterRead;
            MidnightClock(Path path) { super(path); }
            @Override long now() {
                long value = clock;
                if (crossAfterRead) {
                    crossAfterRead = false;
                    clock = TODAY.plusDays(1).atStartOfDay(ZONE).toInstant().toEpochMilli();
                }
                return value;
            }
        }
        List<Consumer<ProductAnalyticsService>> events = List.of(
                ProductAnalyticsService::recordRoomChat, ProductAnalyticsService::recordDuelInvite,
                ProductAnalyticsService::recordDuelStart);
        List<String> keys = List.of("roomChatMessages", "duelInvites", "duelStarts");
        for (int i = 0; i < events.size(); i++) {
            Path analytics = dir.resolve("midnight-" + i);
            MidnightClock s = new MidnightClock(analytics);
            service = s;
            s.init();
            s.recordLobbyEnter("warmup");
            s.flush();
            s.clock = TODAY.atTime(23, 59, 59).atZone(ZONE).toInstant().toEpochMilli();
            s.crossAfterRead = true;
            events.get(i).accept(s);
            s.flush();
            var stored = JsonParser.parseString(Files.readString(analytics.resolve(TODAY + ".json")))
                    .getAsJsonObject();
            assertEquals(1, stored.get(keys.get(i)).getAsInt(), "跨午夜不能遗漏前一天的 " + keys.get(i));
            s.shutdown();
        }
    }

    @Test
    void aiAndHumanStagesAreSeparated() {
        FixedClock s = newService();
        s.recordLobbyEnter("human");
        s.recordMatchStart("human", "QUICK");
        s.recordGameStart("human", "QUICK", 900);
        s.recordGameFinish("human", "QUICK");

        s.recordLobbyEnter("ai-user");
        s.recordMatchStart("ai-user", "AI");
        s.recordGameStart("ai-user", "AI", 400);
        s.recordGameFinish("ai-user", "AI");

        Map<String, Object> result = s.overview(7);
        @SuppressWarnings("unchecked") List<Map<String, Object>> human =
                (List<Map<String, Object>>) result.get("humanStages");
        @SuppressWarnings("unchecked") List<Map<String, Object>> ai =
                (List<Map<String, Object>>) result.get("aiStages");
        assertEquals(1, stage(human, "gameFinish").get("users"));
        assertEquals(1, stage(ai, "gameFinish").get("users"));
        assertEquals(0, stage(ai, "lobbyEnter").get("users"), "AI 身份不进入真人漏斗");
    }

    @Test
    void waitTimeBucketsExcludeAiAndUseMedianSummaryShape() {
        FixedClock s = newService();
        s.recordLobbyEnter("a");
        s.recordMatchStart("a", "QUICK");
        s.recordGameStart("a", "QUICK", 250);
        s.recordMatchStart("b", "QUICK");
        s.recordGameStart("b", "QUICK", 1200);
        s.recordMatchStart("c", "QUICK");
        s.recordGameStart("c", "QUICK", 9000);
        s.recordMatchStart("d", "AI");
        s.recordGameStart("d", "AI", 60000);

        @SuppressWarnings("unchecked") Map<String, Object> wait =
                (Map<String, Object>) s.overview(7).get("wait");
        assertEquals(3L, wait.get("samples"), "人机等待不应污染匹配等待时长");
        assertEquals(3483L, wait.get("avgMs"));
        @SuppressWarnings("unchecked") List<Map<String, Object>> buckets =
                (List<Map<String, Object>>) wait.get("buckets");
        assertEquals(6, buckets.size());
        assertEquals(1L, buckets.get(0).get("count"));
        assertEquals(1L, buckets.get(1).get("count"));
        assertEquals(1L, buckets.get(2).get("count"), "9 秒落在 5–15 秒桶");
    }

    @Test
    void matchFailureRateAndReconnectRateAreDerived() {
        FixedClock s = newService();
        s.recordLobbyEnter("a");
        s.recordMatchStart("a", "QUICK");
        s.recordMatchFail("ROOM_NOT_FOUND");
        s.recordMatchFail("ROOM_UNAVAILABLE");
        s.recordReconnect(true);
        s.recordReconnect(true);
        s.recordReconnect(false);

        Map<String, Object> result = s.overview(7);
        @SuppressWarnings("unchecked") Map<String, Object> fail =
                (Map<String, Object>) result.get("matchFail");
        assertEquals(2, fail.get("count"));
        assertEquals(3L, fail.get("attempts"));
        assertEquals(66.7, fail.get("rate"));
        @SuppressWarnings("unchecked") Map<String, Object> reconnect =
                (Map<String, Object>) result.get("reconnect");
        assertEquals(2, reconnect.get("success"));
        assertEquals(1, reconnect.get("failure"));
        assertEquals(66.7, reconnect.get("rate"));
    }

    @Test
    void gameModeRankingSortsByStartsAndKeepsFinishRate() {
        FixedClock s = newService();
        s.recordMatchStart("a", "QUICK");
        s.recordGameStart("a", "QUICK", 500);
        s.recordGameFinish("a", "QUICK");
        s.recordMatchStart("b", "QUICK");
        s.recordGameStart("b", "QUICK", 700);
        s.recordMatchStart("c", "AI");
        s.recordGameStart("c", "AI", 100);
        s.recordGameFinish("c", "AI");

        @SuppressWarnings("unchecked") List<Map<String, Object>> modes =
                (List<Map<String, Object>>) s.overview(7).get("gameModes");
        assertEquals("QUICK", modes.get(0).get("mode"), "开局次数多的模式在前");
        assertEquals(2, modes.get(0).get("starts"));
        assertEquals(1, modes.get(0).get("finishes"));
        assertEquals(50.0, modes.get(0).get("finishRate"));
        assertEquals("AI", modes.get(1).get("mode"));
    }

    @Test
    void recommendationConversionIsSeparateFromGenericQuickMatch() {
        FixedClock s = newService();
        s.recordLobbyEnter("recommended-user");
        s.recordRecommendationShown("recommended-user", 3);
        s.recordRecommendationShown("recommended-user", 0);
        s.recordModeSelect("recommended-user", "RECOMMENDED");
        s.recordMatchStart("recommended-user", "RECOMMENDED");
        s.recordGameStart("recommended-user", "RECOMMENDED", 450);
        s.recordGameFinish("recommended-user", "RECOMMENDED");

        s.recordLobbyEnter("quick-user");
        s.recordMatchStart("quick-user", "QUICK");
        s.recordGameStart("quick-user", "QUICK", 500);

        Map<String, Object> result = s.overview(7);
        @SuppressWarnings("unchecked") Map<String, Object> recommendation =
                (Map<String, Object>) result.get("recommendation");
        assertEquals(1, recommendation.get("shownUsers"));
        assertEquals(1, recommendation.get("shownEvents"), "空推荐不产生曝光");
        assertEquals(1, recommendation.get("matchUsers"));
        assertEquals(100.0, recommendation.get("matchRate"));
        assertEquals(1, recommendation.get("startEvents"));
        assertEquals(1, recommendation.get("finishUsers"));
        assertEquals(1, recommendation.get("finishEvents"));
        assertEquals(100.0, recommendation.get("finishRate"));
        assertEquals("RECOMMENDED", ProductAnalyticsService.normalizeMode(" recommended "));

        @SuppressWarnings("unchecked") List<Map<String, Object>> modes =
                (List<Map<String, Object>>) result.get("gameModes");
        Map<String, Object> recommended = modes.stream()
                .filter(row -> "RECOMMENDED".equals(row.get("mode"))).findFirst().orElseThrow();
        assertEquals("推荐匹配", recommended.get("label"));
        assertEquals(1, recommended.get("starts"));
        assertEquals(1, recommended.get("finishes"));
        assertEquals(100.0, recommended.get("finishRate"));
    }

    @Test
    void identityIsHashedAndSaltIsPersistedWithoutRawId() throws Exception {
        FixedClock s = newService();
        s.recordLobbyEnter("raw-secret-identity");
        s.flush();

        Path salt = dir.resolve("analytics.salt");
        assertTrue(Files.exists(salt), "盐要单独持久化，保证重启后同一身份仍可去重");
        assertTrue(Files.readString(salt).trim().matches("[0-9a-f]{64}"));

        try (var files = Files.list(dir.resolve("analytics"))) {
            Path day = files.filter(p -> p.getFileName().toString().endsWith(".json")).findFirst().orElseThrow();
            String json = Files.readString(day);
            assertFalse(json.contains("raw-secret-identity"), "分析日志不能出现原始游客身份");
            assertTrue(json.matches("(?s).*\\\"[0-9a-f]{16}\\\".*"), "保存的是加盐哈希摘要");
        }

        FixedClock loaded = new FixedClock(dir.resolve("analytics"));
        loaded.init();
        try {
            loaded.recordGameFinish("raw-secret-identity", "QUICK");
            @SuppressWarnings("unchecked") List<Map<String, Object>> rows =
                    (List<Map<String, Object>>) loaded.overview(7).get("stages");
            assertEquals(1, stage(rows, "lobbyEnter").get("users"), "重启加载同一盐后仍按同一身份去重");
        } finally {
            loaded.shutdown();
        }
    }

    @Test
    void keepsOnlyRecentDaysAndToleratesCorruptFiles() throws Exception {
        FixedClock s = newService();
        s.recordLobbyEnter("old");
        s.flush();
        Files.writeString(dir.resolve("analytics").resolve("not-a-day.json"), "{broken");

        s.advanceDays(95);
        s.recordLobbyEnter("new");
        s.flush();

        assertTrue(s.retainedDays() <= 90, "内存只保留 90 天");
        try (var files = Files.list(dir.resolve("analytics"))) {
            long dayFiles = files.filter(p -> p.getFileName().toString().matches("\\d{4}-\\d{2}-\\d{2}\\.json")).count();
            assertTrue(dayFiles <= 90, "磁盘按日文件也不能无限增长");
        }
        assertEquals(TODAY.plusDays(95).toString(), s.overview(1).get("to"));
    }

    @Test
    void unknownModeFallsBackToQuickAndNullIdentityIsIgnored() {
        FixedClock s = newService();
        assertEquals("QUICK", ProductAnalyticsService.normalizeMode("not-a-mode"));
        assertEquals("AI", ProductAnalyticsService.normalizeMode(" ai "));
        s.recordLobbyEnter(null);
        s.recordLobbyEnter("");
        @SuppressWarnings("unchecked") List<Map<String, Object>> rows =
                (List<Map<String, Object>>) s.overview(7).get("stages");
        assertEquals(0, stage(rows, "lobbyEnter").get("users"), "无持久身份的请求不制造访客");
    }

    @Test
    void emptyWindowStillReturnsFullShape() {
        FixedClock s = newService();
        Map<String, Object> result = s.overview(7);
        assertEquals(7, result.get("windowDays"));
        assertEquals(TODAY.toString(), result.get("to"));
        assertEquals(7, ((List<?>) result.get("stages")).size());
        assertEquals(7, ((List<?>) result.get("daily")).size(), "无事件也要按天补零");
        assertFalse(((List<?>) result.get("definitions")).isEmpty());
    }

    @Test
    void visitRetentionUsesLobbyEntriesAndKeepsUnobservedDaysUnknown() {
        FixedClock s = newService();
        LocalDate cohort = TODAY.minusDays(8);
        s.setDay(cohort);
        s.recordLobbyEnter("u1");
        s.recordLobbyEnter("u1"); // 同一自然日重复进厅按身份去重
        s.recordLobbyEnter("u2");
        s.recordLobbyEnter("u3");

        s.setDay(cohort.plusDays(1));
        s.recordLobbyEnter("u1");
        s.recordLobbyEnter("u3");

        // 分析文件存在但当天没有大厅访问时，D1 是可观测的 0%，而不是未知值。
        LocalDate zeroReturnDay = TODAY.minusDays(4);
        s.setDay(zeroReturnDay.plusDays(1));
        s.recordMatchFail("ROOM_NOT_FOUND");
        s.setDay(zeroReturnDay);
        s.recordLobbyEnter("u4");

        // D7 目标日是昨天；只有 u2 再次进入大厅。
        s.setDay(cohort.plusDays(7));
        s.recordLobbyEnter("u2");

        // 今天的数据不完整，不能被当成已经成熟的回访目标日。
        s.setDay(TODAY);
        s.recordLobbyEnter("u2");

        @SuppressWarnings("unchecked") List<Map<String, Object>> rows =
                (List<Map<String, Object>>) s.overview(14).get("visitRetention");
        Map<String, Object> firstCohort = rows.stream()
                .filter(row -> cohort.toString().equals(row.get("cohortDate"))).findFirst().orElseThrow();
        assertEquals(3, firstCohort.get("cohortUsers"));
        assertEquals(66.7, firstCohort.get("d1"));
        assertEquals(2, firstCohort.get("d1Returned"));
        assertEquals(33.3, firstCohort.get("d7"));
        assertEquals(1, firstCohort.get("d7Returned"));

        LocalDate recentCohort = TODAY.minusDays(1);
        s.setDay(recentCohort);
        s.recordLobbyEnter("recent");
        s.setDay(TODAY);
        s.recordLobbyEnter("recent");
        @SuppressWarnings("unchecked") List<Map<String, Object>> withRecentRows =
                (List<Map<String, Object>>) s.overview(14).get("visitRetention");
        Map<String, Object> recent = withRecentRows.stream()
                .filter(row -> recentCohort.toString().equals(row.get("cohortDate"))).findFirst().orElseThrow();
        assertNull(recent.get("d1"), "目标日仍是今天时，D1 回访尚未完整观测");
        assertNull(recent.get("d1Returned"));
        assertFalse((Boolean) recent.get("d1Complete"));

        Map<String, Object> zeroReturnCohort = withRecentRows.stream()
                .filter(row -> zeroReturnDay.toString().equals(row.get("cohortDate"))).findFirst().orElseThrow();
        assertEquals(0.0, zeroReturnCohort.get("d1"));
        assertEquals(0, zeroReturnCohort.get("d1Returned"));

        LocalDate missingTargetCohort = TODAY.minusDays(3);
        s.setDay(missingTargetCohort);
        s.recordLobbyEnter("u5");
        s.setDay(TODAY);
        @SuppressWarnings("unchecked") List<Map<String, Object>> afterGapRows =
                (List<Map<String, Object>>) s.overview(14).get("visitRetention");
        Map<String, Object> missingTarget = afterGapRows.stream()
                .filter(row -> missingTargetCohort.toString().equals(row.get("cohortDate"))).findFirst().orElseThrow();
        assertNull(missingTarget.get("d1"), "目标自然日没有分析文件时不可把缺失数据当作 0% 回访");
        assertNull(missingTarget.get("d1Returned"));

        Map<String, Object> todayCohort = afterGapRows.get(afterGapRows.size() - 1);
        assertEquals(TODAY.toString(), todayCohort.get("cohortDate"));
        assertNull(todayCohort.get("d1"), "今天的 cohort 尚未成熟");
        assertNull(todayCohort.get("d7"), "今天的 cohort 尚未成熟");
        assertFalse((Boolean) todayCohort.get("cohortComplete"));
        assertFalse((Boolean) todayCohort.get("cohortCapped"), "未成熟不等于达到采样上限");
        assertTrue((Integer) todayCohort.get("cohortUsers") > 0);
    }

    @Test
    void visitRetentionHidesRatesWhenDailyIdentityBucketIsCapped() throws Exception {
        Path analyticsDir = dir.resolve("analytics");
        Files.createDirectories(analyticsDir);
        LocalDate cohort = TODAY.minusDays(1);
        StringBuilder hashes = new StringBuilder(190_000);
        for (int i = 0; i < 10_000; i++) {
            if (i > 0) hashes.append(',');
            hashes.append('"').append(String.format("%016x", i)).append('"');
        }
        Files.writeString(analyticsDir.resolve(cohort + ".json"),
                "{\"date\":\"" + cohort + "\",\"users\":{\"lobbyEnter\":{\"NEUTRAL\":[" + hashes + "]}}}");
        Files.writeString(analyticsDir.resolve(TODAY + ".json"), "{\"date\":\"" + TODAY + "\"}");

        FixedClock s = new FixedClock(analyticsDir);
        s.init();
        service = s;
        @SuppressWarnings("unchecked") List<Map<String, Object>> rows =
                (List<Map<String, Object>>) s.overview(2).get("visitRetention");
        Map<String, Object> yesterday = rows.get(0);
        assertEquals(10_000, yesterday.get("cohortUsers"));
        assertFalse((Boolean) yesterday.get("cohortComplete"));
        assertTrue((Boolean) yesterday.get("cohortCapped"));
        assertNull(yesterday.get("d1"), "达到去重上限的 cohort 不能给出有偏回访率");
        assertNull(yesterday.get("d1Returned"));
    }

    @Test
    void flushWritesEveryDirtyDayAcrossMidnight() throws Exception {
        FixedClock s = newService();
        s.recordLobbyEnter("before-midnight");
        s.clock = TODAY.plusDays(1).atTime(0, 0, 1).atZone(ZONE).toInstant().toEpochMilli();
        s.recordLobbyEnter("after-midnight");
        s.flush();

        assertTrue(Files.exists(dir.resolve("analytics").resolve(TODAY + ".json")));
        assertTrue(Files.exists(dir.resolve("analytics").resolve(TODAY.plusDays(1) + ".json")));
    }

    @Test
    void oldWaitBucketWithoutHistogramDoesNotCrashOverview() throws Exception {
        Files.createDirectories(dir.resolve("analytics"));
        Files.writeString(dir.resolve("analytics").resolve(TODAY + ".json"),
                "{\"date\":\"" + TODAY + "\",\"wait\":{\"QUICK\":{\"count\":1,\"totalMs\":900}}}");

        FixedClock s = newService();
        @SuppressWarnings("unchecked") Map<String, Object> wait =
                (Map<String, Object>) s.overview(1).get("wait");
        assertEquals(1L, wait.get("samples"));
        assertEquals(6, ((List<?>) wait.get("buckets")).size());
    }

    @Test
    void concurrentFlushesKeepAllAcceptedSocialEventsOnDisk() throws Exception {
        FixedClock s = newService();
        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> tasks = new ArrayList<>();
        try {
            for (int writer = 0; writer < 3; writer++) {
                tasks.add(pool.submit(() -> {
                    start.await();
                    for (int i = 0; i < 30; i++) {
                        s.recordRoomChat();
                        s.flush();
                    }
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> task : tasks) task.get(30, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS));
        }
        s.shutdown();
        FixedClock reloaded = newService();
        assertEquals(Map.of("roomChatMessages", 90, "duelInvites", 0, "duelStarts", 0),
                reloaded.overview(1).get("social"));
    }

    @Test
    void overviewStaysConsistentWhileEventsAreRecordedConcurrently() throws Exception {
        FixedClock s = newService();
        ExecutorService pool = Executors.newFixedThreadPool(4);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> tasks = new ArrayList<>();
        try {
            for (int writer = 0; writer < 2; writer++) {
                final int id = writer;
                tasks.add(pool.submit(() -> {
                    start.await();
                    for (int i = 0; i < 500; i++) {
                        String user = "user-" + id + "-" + (i % 20);
                        s.recordLobbyEnter(user);
                        s.recordMatchStart(user, "QUICK");
                        s.recordGameStart(user, "QUICK", i);
                        s.recordGameFinish(user, "QUICK");
                        s.recordRoomChat();
                        s.recordDuelInvite();
                        s.recordDuelStart();
                    }
                    return null;
                }));
            }
            // 运营看板与对局事件并发读取；旧实现会在集合扩容时抛 ConcurrentModificationException。
            tasks.add(pool.submit(() -> {
                start.await();
                for (int i = 0; i < 300; i++) {
                    Map<String, Object> result = s.overview(7);
                    assertEquals(7, ((List<?>) result.get("stages")).size());
                    assertEquals(7, ((List<?>) result.get("daily")).size());
                }
                return null;
            }));
            start.countDown();
            for (Future<?> task : tasks) task.get(30, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }

        List<Map<String, Object>> rows = stages(s);
        assertEquals(40, stage(rows, "gameFinish").get("users"), "两个写入线程共 40 个去重身份");
        assertEquals(1000, stage(rows, "gameFinish").get("events"));
        assertEquals(Map.of("roomChatMessages", 1000, "duelInvites", 1000, "duelStarts", 1000),
                s.overview(7).get("social"), "社交事件并发记录不可丢计数");
    }

}
