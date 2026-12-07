package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/** Real room exits, broadcasts and disk-backed identity statistics; no injected deals. */
class DoudizhuForfeitRoomTest {
    private static final Gson GSON = new Gson();
    private static final List<Map<String, Object>> RECEIPTS = new ArrayList<>();
    @TempDir Path directory;

    static Stream<Arguments> exits() {
        return Stream.of("initial", "one-bid", "three-redeals")
                .flatMap(phase -> Stream.of("SURRENDER", "LEFT").flatMap(reason ->
                        IntStream.rangeClosed(1, 3).mapToObj(side -> Arguments.of(phase, reason, side))));
    }

    @ParameterizedTest(name = "{0}, {1}, seat {2}")
    @MethodSource("exits")
    void biddingExitSettlesOnceAndSurvivesArchiveRestart(String phase, String reason, int quitter) {
        String id = "DDZ-EXIT-" + phase + "-" + reason + "-" + quitter;
        Path archive = directory.resolve("games");
        GameRecordService records = new GameRecordService(archive);
        records.init();
        String recordId;
        Map<String, Object> receipt = new LinkedHashMap<>();
        try (Table table = new Table(id, records)) {
            table.prepareBidding(phase);
            int acceptedBids = table.game.getMoveCount();
            Player exiting = table.players.get(quitter - 1);
            for (EmbeddedChannel channel : table.channels) drain(channel);
            if ("SURRENDER".equals(reason)) table.room.surrender(exiting);
            else table.room.removePlayer(exiting);

            assertEquals(GameRoom.State.FINISHED, table.room.getState());
            List<Integer> winners = IntStream.rangeClosed(1, 3).filter(side -> side != quitter)
                    .boxed().collect(java.util.stream.Collectors.toList());
            assertEquals(winners, table.game.getWinningSides());
            assertTrue(table.game.getScoreSummary().contains("叫分阶段退出"));
            for (int side = 1; side <= 3; side++) {
                Player player = table.players.get(side - 1);
                assertEquals(side == quitter ? 0 : 1, player.getWins());
                assertEquals(side == quitter ? 1 : 0, player.getLosses());
                assertEquals(side, player.getStone(), "Leaving must not renumber result seats");
            }
            List<Map<String, Object>> terminals = table.assertTerminals(reason, quitter, winners, acceptedBids);
            assertEquals(1, records.getRecentGames(10).size());
            recordId = records.getRecentGames(1).get(0).getId();
            assertRecordAndStatistics(records, recordId, table.players, quitter, acceptedBids);

            // Duplicate and post-terminal commands cannot award another result or recreate an abandoned seat.
            table.room.surrender(exiting);
            table.room.removePlayer(exiting);
            table.room.removePlayer(exiting);
            assertFalse(table.room.handleCommand(table.players.get(winners.get(0) - 1), MoveCommand.action(3), -1));
            assertEquals(GameRoom.State.FINISHED, table.room.getState());
            assertEquals(winners, table.game.getWinningSides());
            for (EmbeddedChannel channel : table.channels) {
                assertTrue(drain(channel).stream().noneMatch(message -> "GAME_OVER".equals(type(message))));
            }
            assertRecordAndStatistics(records, recordId, table.players, quitter, acceptedBids);
            records.flushForTest();
            receipt.put("phase", phase); receipt.put("reason", reason); receipt.put("quitterSide", quitter);
            receipt.put("winningSides", winners); receipt.put("acceptedBids", acceptedBids);
            receipt.put("terminalRecipients", terminals);
            receipt.put("summary", table.game.getScoreSummary());
        } finally {
            records.shutdown();
        }

        GameRecordService restarted = new GameRecordService(archive);
        try {
            restarted.init();
            List<Player> identities = new ArrayList<>();
            for (int side = 1; side <= 3; side++) {
                Player player = new Player(id + "-" + side, "退出玩家" + side, null);
                player.setIdentityId(id + "-identity-" + side);
                identities.add(player);
            }
            assertRecordAndStatistics(restarted, recordId, identities, quitter, (int) receipt.get("acceptedBids"));
            receipt.put("persistedAndReloaded", true);
            RECEIPTS.add(receipt);
        } finally {
            restarted.shutdown();
        }
    }

    private static void assertRecordAndStatistics(GameRecordService records, String recordId,
                                                 List<Player> players, int quitter, int acceptedBids) {
        assertEquals(1, records.getRecentGames(10).size());
        GameRecord record = records.getRecord(recordId);
        assertNotNull(record);
        assertFalse(record.isRanked(), "Three-player casual results must not change competitive Elo");
        assertEquals(acceptedBids, record.getMoveCount());
        assertEquals(acceptedBids, record.getMoveHistory().size());
        assertEquals(acceptedBids, record.getMoveEffects().size());
        assertTrue(record.getReason().contains("叫分阶段退出"));
        assertFalse(record.getReason().contains("底牌"));
        assertEquals(3, record.getParticipants().size());
        for (int side = 1; side <= 3; side++) {
            Player player = players.get(side - 1);
            GameRecord.Participant participant = record.getParticipants().get(side - 1);
            boolean win = side != quitter;
            assertEquals(side, participant.getSide());
            assertEquals(player.getIdentityId(), participant.getIdentityId());
            assertEquals(win ? "WIN" : "LOSE", participant.getResult());
            assertEquals(0, participant.getEloChange());
            Map<String, Object> stats = records.getIdentityStats(player.getIdentityId(), "DOUDIZHU");
            assertEquals(1, stats.get("total"));
            assertEquals(win ? 1 : 0, stats.get("wins"));
            assertEquals(win ? 0 : 1, stats.get("losses"));
            assertEquals(0, stats.get("draws"));
            assertEquals(0, stats.get("rankedTotal"));
            assertEquals(1, stats.get("casualTotal"));
            Map<String, Object> daily = records.getIdentityDailyProgress(player.getIdentityId());
            assertEquals(1, daily.get("todayGames"));
            assertEquals(win ? 1 : 0, daily.get("todayWins"));
            assertEquals(win, daily.get("winsDone"));
            assertEquals(1, daily.get("todayGameTypes"));
            Map<String, Object> season = records.getSeasonStats(player.getIdentityId(), 0, Long.MAX_VALUE);
            assertEquals(win ? 3 : 0, season.get("points"));
            assertEquals(win ? 1 : 0, season.get("wins"));
            assertEquals(win ? 0 : 1, season.get("losses"));
            Map<String, Object> weekly = records.getWeeklyActivityLeaderboard(10).stream()
                    .filter(row -> player.getName().equals(row.get("name"))).findFirst().orElseThrow();
            assertEquals(win ? 1 : 0, weekly.get("wins"));
            assertEquals(1, weekly.get("games"));
        }
    }

    @AfterAll
    static void writeReport() throws IOException {
        Path path = Path.of(System.getProperty("basedir", "."), "target", "doudizhu-forfeit-room.json");
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("source", "Real deals, public bid APIs and room surrender/leave; EmbeddedChannel recipients and TempDir archive restart");
        report.put("scenarios", RECEIPTS);
        report.put("completedScenarios", RECEIPTS.size());
        Files.writeString(path, new GsonBuilder().setPrettyPrinting().create().toJson(report));
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final DoudizhuEngine game;
        final List<Player> players = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();
        final Player spectator;

        Table(String id, GameRecordService records) {
            room = new GameRoom(id, GameType.DOUDIZHU, true, 3);
            room.setRecordService(records);
            for (int side = 1; side <= 3; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                Player player = new Player(id + "-" + side, "退出玩家" + side, channel);
                player.setIdentityId(id + "-identity-" + side);
                channels.add(channel); players.add(player);
                assertTrue(room.addPlayer(player));
            }
            EmbeddedChannel watching = new EmbeddedChannel();
            channels.add(watching);
            spectator = new Player(id + "-watcher", "退出观战者", watching);
            room.addSpectator(spectator);
            game = (DoudizhuEngine) room.getEngine();
            for (EmbeddedChannel channel : channels) drain(channel);
        }

        void prepareBidding(String phase) {
            int noBids = "three-redeals".equals(phase) ? 9 : 0;
            for (int i = 0; i < noBids; i++) bid(DoudizhuEngine.NO_BID_ACTION);
            if ("one-bid".equals(phase)) bid(1);
        }

        private void bid(int action) {
            Player actor = players.get(game.getCurrentTurn() - 1);
            assertTrue(room.handleCommand(actor, MoveCommand.action(action), -1));
        }

        List<Map<String, Object>> assertTerminals(String reason, int quitter, List<Integer> winners, int bids) {
            List<Map<String, Object>> receipts = new ArrayList<>();
            for (int recipient = 0; recipient < channels.size(); recipient++) {
                List<JsonObject> ends = new ArrayList<>();
                List<JsonObject> deliveries = drain(channels.get(recipient));
                List<JsonObject> terminalViews = new ArrayList<>();
                for (JsonObject message : deliveries) {
                    if ("GAME_OVER".equals(type(message))) ends.add(message);
                    if ("GAME_MOVE".equals(type(message))) terminalViews.add(message);
                    assertNotEquals("WAITING", type(message), "Direct leave must preserve the remaining players' result");
                }
                boolean removed = "LEFT".equals(reason) && recipient == quitter - 1;
                assertEquals(removed ? 0 : 1, ends.size(), "Exactly one terminal per remaining recipient");
                assertEquals(removed ? 0 : 1, terminalViews.size(),
                        "Each connected recipient must receive the final table view before settlement");
                Player viewer = recipient < 3 ? players.get(recipient) : spectator;
                GameSyncDto sync = room.buildSyncDataForReconnect(viewer);
                assertEquals("FINISHED", sync.getState());
                JsonObject cached = GSON.toJsonTree(sync.getGameOver()).getAsJsonObject();
                assertNotNull(sync.getGameOver());
                if (!removed) assertEquals(ends.get(0), cached, "Reconnect must recover the original result");
                JsonObject data = JsonParser.parseString(cached.get("data").getAsString()).getAsJsonObject();
                assertEquals(reason, data.get("finishReason").getAsString());
                assertEquals(winners, integers(data, "winningSides"));
                assertEquals(List.of(), integers(data, "drawingSides"));
                assertEquals(1, data.getAsJsonArray("forfeitedPlayerIds").size());
                assertEquals(players.get(quitter - 1).getId(), data.getAsJsonArray("forfeitedPlayerIds").get(0).getAsString());
                assertEquals(bids, data.getAsJsonArray("moveHistory").size());
                assertEquals(bids, data.getAsJsonArray("moveEffects").size());
                assertFalse(data.has("view"));
                assertFalse(data.get("scoreSummary").getAsString().contains("底牌"));
                assertNotEquals("draw", cached.get("winner").getAsString());
                assertNotEquals(players.get(quitter - 1).getId(), cached.get("winner").getAsString());
                JsonObject view = GSON.toJsonTree(sync.getView()).getAsJsonObject();
                assertTrue(view.get("over").getAsBoolean());
                assertTrue(view.get("bidding").getAsBoolean());
                assertEquals(0, view.getAsJsonArray("bottom").size());
                if (!removed) {
                    JsonObject terminalMove = terminalViews.get(0);
                    assertTrue(deliveries.indexOf(terminalMove) < deliveries.indexOf(ends.get(0)),
                            "Final view must arrive before GAME_OVER");
                    assertEquals(bids, terminalMove.get("moveSeq").getAsInt());
                    JsonObject terminalData = JsonParser.parseString(terminalMove.get("data").getAsString()).getAsJsonObject();
                    assertEquals(bids, terminalData.get("moveCount").getAsInt(),
                            "Forfeit view refresh must not count as a played action");
                    assertEquals(view, terminalData.getAsJsonObject("view"),
                            "Live final view must match the reconnect view for this recipient");
                }
                int viewerSide = recipient < 3 && !removed ? recipient + 1 : 0;
                for (int side = 1; side <= 3; side++) {
                    JsonObject player = view.getAsJsonArray("players").get(side - 1).getAsJsonObject();
                    assertEquals(viewerSide == side, player.has("hand"));
                }
                Map<String, Object> receipt = new LinkedHashMap<>();
                receipt.put("recipientSide", recipient < 3 ? recipient + 1 : 0);
                receipt.put("broadcasts", ends.size()); receipt.put("cachedResultMatches", !removed);
                receipt.put("privateViewChecked", true);
                receipts.add(receipt);
            }
            return receipts;
        }

        @Override public void close() {
            room.notifyShutdown();
            for (EmbeddedChannel channel : channels) channel.finishAndReleaseAll();
        }
    }

    private static List<Integer> integers(JsonObject object, String key) {
        List<Integer> result = new ArrayList<>();
        for (var value : object.getAsJsonArray(key)) result.add(value.getAsInt());
        return result;
    }

    private static String type(JsonObject message) { return message.get("type").getAsString(); }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object message;
        while ((message = channel.readOutbound()) != null) {
            try {
                String json = message instanceof TextWebSocketFrame
                        ? ((TextWebSocketFrame) message).text() : String.valueOf(message);
                messages.add(JsonParser.parseString(json).getAsJsonObject());
            } finally { ReferenceCountUtil.release(message); }
        }
        return messages;
    }
}
