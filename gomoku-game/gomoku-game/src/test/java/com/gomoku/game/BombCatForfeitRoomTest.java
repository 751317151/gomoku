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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Real addPlayer/surrender/leave, recipient channels and disk-backed result consumers. */
class BombCatForfeitRoomTest {
    private static final Gson GSON = new Gson();
    private static final List<Map<String, Object>> RECEIPTS = new ArrayList<>();
    @TempDir Path directory;

    @ParameterizedTest(name = "three-player {0}")
    @ValueSource(strings = {"SURRENDER", "LEFT"})
    void realThreePlayerExitsKeepLivePrivateViewsAndArchiveConsumersConsistent(String reason) {
        exerciseRoom(3, reason);
    }

    @Test
    void twoPlayerSurrenderBroadcastsTheFinalPrivateAndSpectatorViewsBeforeSettlement() {
        exerciseRoom(2, "SURRENDER");
    }

    @Test
    void normalHighCardActionsKeepMoveCountAndMessageSequenceAsSeparateAuthoritativeFields() {
        GameRoom room = new GameRoom("BOMB-COUNT-CONTRACT", GameType.HIGH_CARD, true, 2);
        List<EmbeddedChannel> channels = new ArrayList<>();
        List<Player> players = new ArrayList<>();
        try {
            for (int side = 1; side <= 2; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                Player player = new Player("count-player-" + side, "手数玩家" + side, channel);
                channels.add(channel); players.add(player);
                assertTrue(room.addPlayer(player));
            }
            for (EmbeddedChannel channel : channels) drain(channel);
            int accepted = 0;
            for (int card = 1; card <= 2; card++) {
                for (Player actor : players) {
                    assertTrue(room.handleCommand(actor, MoveCommand.action(card), -1));
                    accepted++;
                    assertEquals(accepted, room.getEngine().getMoveCount());
                    assertEquals(accepted, room.getEngine().getMoveSeq());
                    for (int viewer = 0; viewer < channels.size(); viewer++) {
                        JsonObject move = drain(channels.get(viewer)).stream()
                                .filter(message -> "GAME_MOVE".equals(type(message)))
                                .reduce((first, second) -> second).orElseThrow();
                        assertTrue(payload(move).has("moveCount"), "MOVE data must explicitly carry history size");
                        assertEquals(room.getEngine().getMoveCount(), payload(move).get("moveCount").getAsInt());
                        assertEquals(room.getEngine().getMoveSeq(), move.get("moveSeq").getAsInt());
                        GameSyncDto sync = room.buildSyncDataForReconnect(players.get(viewer));
                        assertEquals(sync.getMoveCount(), payload(move).get("moveCount").getAsInt());
                        assertEquals(sync.getMoveSeq(), move.get("moveSeq").getAsInt());
                    }
                }
            }
        } finally {
            room.notifyShutdown();
            for (EmbeddedChannel channel : channels) channel.finishAndReleaseAll();
        }
    }

    private void exerciseRoom(int count, String reason) {
        String id = "BOMB-FORFEIT-" + count + "-" + reason;
        Path archive = directory.resolve("games");
        GameRecordService records = new GameRecordService(archive);
        records.init();
        String recordId;
        List<Player> identities;
        List<Recipient> terminals;
        List<JsonObject> continuingMoves = new ArrayList<>();
        Map<String, Object> receipt = new LinkedHashMap<>();
        try (Table table = new Table(id, count, records)) {
            identities = new ArrayList<>(table.players);
            for (int side = 1; side <= count; side++) assertTrue(table.game.hasCard(side, BombCatEngine.CardType.DEFUSE));
            assertEquals(0, table.game.getMoveSeq());
            if (count == 3) {
                table.exit(1, reason);
                assertEquals(GameRoom.State.PLAYING, table.room.getState());
                assertFalse(table.game.isActive(1));
                assertEquals(2, table.game.getCurrentTurn());
                assertEquals(0, table.game.getMoveCount());
                assertEquals(0, table.game.getMoveSeq());
                assertEquals(0, records.getRecentGames(10).size(), "A continuing game cannot be archived early");
                table.assertContinuingViews(reason, continuingMoves);
            }
            table.exit(count - 1, reason);
            assertEquals(GameRoom.State.FINISHED, table.room.getState());
            assertEquals(count, table.game.getWinner());
            assertEquals(List.of(count), table.game.getWinningSides());
            assertEquals(0, table.game.getMoveCount());
            assertEquals(0, table.game.getMoveSeq());
            assertTrue(table.game.getMoveHistory().isEmpty());
            terminals = table.captureTerminals(reason);
            assertEquals(1, records.getRecentGames(10).size());
            recordId = records.getRecentGames(1).get(0).getId();
            assertRecordAndStatistics(records, recordId, identities, count);

            Player alreadyOut = table.players.get(0);
            table.room.surrender(alreadyOut);
            table.room.removePlayer(alreadyOut);
            table.room.removePlayer(alreadyOut);
            assertFalse(table.room.handleCommand(table.players.get(count - 1), MoveCommand.action(BombCatEngine.DRAW_ACTION), -1));
            assertEquals(GameRoom.State.FINISHED, table.room.getState());
            assertEquals(count, table.game.getWinner());
            assertEquals(0, table.game.getMoveCount());
            assertEquals(0, table.game.getMoveSeq());
            for (EmbeddedChannel channel : table.channels) {
                assertTrue(drain(channel).stream().noneMatch(message -> "GAME_OVER".equals(type(message))),
                        "Duplicate exit must not settle or archive twice");
            }
            assertRecordAndStatistics(records, recordId, identities, count);
            records.flushForTest();
        } finally {
            records.shutdown();
        }

        GameRecordService restarted = new GameRecordService(archive);
        try {
            restarted.init();
            assertRecordAndStatistics(restarted, recordId, identities, count);
        } finally {
            restarted.shutdown();
        }
        receipt.put("players", count);
        receipt.put("reason", reason);
        receipt.put("moveCount", 0);
        receipt.put("persistedAndReloaded", true);
        List<Map<String, Object>> broadcasts = new ArrayList<>();
        for (Recipient recipient : terminals) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("viewerSide", recipient.side);
            item.put("moveBeforeGameOver", recipient.moveIndex >= 0 && recipient.overIndex > recipient.moveIndex);
            item.put("hasFinalView", recipient.lastMove != null);
            broadcasts.add(item);
        }
        receipt.put("terminalRecipients", broadcasts);
        RECEIPTS.add(receipt);
        assertAll("Every still-authorized player and spectator receives the terminal view before settlement",
                java.util.stream.Stream.concat(
                        terminals.stream().map(recipient -> (org.junit.jupiter.api.function.Executable) () ->
                                recipient.assertTerminal(reason, count)),
                        continuingMoves.stream().map(move -> (org.junit.jupiter.api.function.Executable) () -> {
                            assertTrue(payload(move).has("moveCount"), "A state-only MOVE must preserve the authoritative zero count");
                            assertEquals(0, payload(move).get("moveCount").getAsInt());
                        })));
    }

    private static void assertRecordAndStatistics(GameRecordService records, String recordId,
                                                 List<Player> players, int winnerSide) {
        assertEquals(1, records.getRecentGames(10).size());
        GameRecord record = records.getRecord(recordId);
        assertNotNull(record);
        assertEquals("BOMB_CAT", record.getGameType());
        assertEquals(winnerSide == 2, record.isRanked());
        assertEquals(0, record.getMoveCount());
        assertTrue(record.getMoveHistory().isEmpty());
        assertTrue(record.getMoveEffects().isEmpty());
        assertEquals(winnerSide, record.getParticipants().size(), "Early departures remain in the archive");
        for (int side = 1; side <= winnerSide; side++) {
            Player player = players.get(side - 1);
            boolean win = side == winnerSide;
            GameRecord.Participant participant = record.getParticipants().get(side - 1);
            assertEquals(side, participant.getSide());
            assertEquals(player.getIdentityId(), participant.getIdentityId());
            assertEquals(win ? "WIN" : "LOSE", participant.getResult());
            assertEquals(win ? 1 : 0, player.getWins());
            assertEquals(win ? 0 : 1, player.getLosses());
            Map<String, Object> stats = records.getIdentityStats(player.getIdentityId(), "BOMB_CAT");
            assertEquals(1, stats.get("total"));
            assertEquals(win ? 1 : 0, stats.get("wins"));
            assertEquals(win ? 0 : 1, stats.get("losses"));
            assertEquals(0, stats.get("draws"));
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
            assertEquals(1, weekly.get("games"));
            assertEquals(win ? 1 : 0, weekly.get("wins"));
        }
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final BombCatEngine game;
        final List<Player> players = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();
        final Player spectator;
        Table(String id, int count, GameRecordService records) {
            room = new GameRoom(id, GameType.BOMB_CAT, true, count);
            room.setRecordService(records);
            for (int side = 1; side <= count; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                Player player = new Player(id + "-" + side, "炸弹猫退出玩家" + side, channel);
                player.setIdentityId(id + "-identity-" + side);
                players.add(player); channels.add(channel);
                assertTrue(room.addPlayer(player));
            }
            EmbeddedChannel watching = new EmbeddedChannel();
            channels.add(watching);
            spectator = new Player(id + "-watcher", "炸弹猫观战者", watching);
            room.addSpectator(spectator);
            game = (BombCatEngine) room.getEngine();
            for (EmbeddedChannel channel : channels) drain(channel);
        }
        void exit(int side, String reason) {
            if ("LEFT".equals(reason)) room.removePlayer(players.get(side - 1));
            else room.surrender(players.get(side - 1));
        }
        void assertContinuingViews(String reason, List<JsonObject> continuingMoves) {
            for (int index = 0; index < channels.size(); index++) {
                List<JsonObject> messages = drain(channels.get(index));
                boolean removed = "LEFT".equals(reason) && index == 0;
                assertTrue(messages.stream().noneMatch(message -> "GAME_OVER".equals(type(message))));
                if (removed) {
                    assertTrue(messages.stream().noneMatch(message -> "GAME_MOVE".equals(type(message))));
                    continue;
                }
                JsonObject move = messages.stream().filter(message -> "GAME_MOVE".equals(type(message)))
                        .reduce((first, second) -> second).orElseThrow();
                Player viewer = index < players.size() ? players.get(index) : spectator;
                GameSyncDto sync = room.buildSyncDataForReconnect(viewer);
                JsonObject view = payload(move).getAsJsonObject("view");
                assertEquals(GSON.toJsonTree(sync.getView()), view, "Live and reconnect views must match per identity");
                assertFalse(view.get("over").getAsBoolean());
                assertFalse(view.getAsJsonArray("players").get(0).getAsJsonObject().get("active").getAsBoolean());
                assertEquals(0, move.get("moveSeq").getAsInt());
                assertEquals(0, sync.getMoveCount());
                assertEquals(0, sync.getMoveSeq());
                continuingMoves.add(move);
                assertPrivacy(view, index < players.size() ? index + 1 : 0);
            }
        }
        List<Recipient> captureTerminals(String reason) {
            List<Recipient> recipients = new ArrayList<>();
            for (int index = 0; index < channels.size(); index++) {
                List<JsonObject> messages = drain(channels.get(index));
                boolean removed = "LEFT".equals(reason) && index < players.size() - 1;
                if (removed) {
                    assertTrue(messages.stream().noneMatch(message -> "GAME_MOVE".equals(type(message)) || "GAME_OVER".equals(type(message))));
                    continue;
                }
                Player viewer = index < players.size() ? players.get(index) : spectator;
                recipients.add(new Recipient(index < players.size() ? index + 1 : 0, messages, room.buildSyncDataForReconnect(viewer)));
            }
            return recipients;
        }
        @Override public void close() {
            room.notifyShutdown();
            for (EmbeddedChannel channel : channels) channel.finishAndReleaseAll();
        }
    }

    private static final class Recipient {
        final int side;
        final GameSyncDto sync;
        JsonObject lastMove;
        JsonObject over;
        int moveIndex = -1, overIndex = -1, overCount;
        Recipient(int side, List<JsonObject> messages, GameSyncDto sync) {
            this.side = side; this.sync = sync;
            for (int index = 0; index < messages.size(); index++) {
                JsonObject message = messages.get(index);
                assertNotEquals("WAITING", type(message));
                if ("GAME_MOVE".equals(type(message))) { lastMove = message; moveIndex = index; }
                if ("GAME_OVER".equals(type(message))) { over = message; overIndex = index; overCount++; }
            }
        }
        void assertTerminal(String reason, int winnerSide) {
            assertEquals(1, overCount, "Exactly one settlement for viewer " + side);
            assertEquals("FINISHED", sync.getState());
            assertEquals(GSON.toJsonTree(sync.getGameOver()), over);
            assertNotNull(lastMove, "Missing final GAME_MOVE for viewer " + side);
            assertTrue(moveIndex >= 0 && overIndex > moveIndex, "Final view must arrive before GAME_OVER for viewer " + side);
            assertEquals(0, lastMove.get("moveSeq").getAsInt());
            assertEquals(0, sync.getMoveCount());
            assertEquals(0, sync.getMoveSeq());
            assertTrue(payload(lastMove).has("moveCount"));
            assertEquals(sync.getMoveCount(), payload(lastMove).get("moveCount").getAsInt());
            JsonObject view = payload(lastMove).getAsJsonObject("view");
            assertEquals(GSON.toJsonTree(sync.getView()), view);
            assertTrue(view.get("over").getAsBoolean());
            assertEquals(winnerSide, view.get("winner").getAsInt());
            for (int player = 1; player <= winnerSide; player++) {
                assertEquals(player == winnerSide, view.getAsJsonArray("players").get(player - 1).getAsJsonObject().get("active").getAsBoolean());
            }
            assertPrivacy(view, side);
            JsonObject result = payload(over);
            assertEquals(reason, result.get("finishReason").getAsString());
            assertEquals(winnerSide - 1, result.getAsJsonArray("forfeitedPlayerIds").size());
            assertEquals(0, result.getAsJsonArray("moveHistory").size());
            assertEquals(0, result.getAsJsonArray("moveEffects").size());
        }
    }

    private static void assertPrivacy(JsonObject view, int side) {
        for (var value : view.getAsJsonArray("players")) {
            JsonObject player = value.getAsJsonObject();
            assertEquals(player.get("side").getAsInt() == side, player.has("hand"), "Only the authorized owner sees a hand");
        }
    }
    private static JsonObject payload(JsonObject message) {
        return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject();
    }
    private static String type(JsonObject message) { return message.get("type").getAsString(); }
    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object message;
        while ((message = channel.readOutbound()) != null) {
            try {
                String json = message instanceof TextWebSocketFrame ? ((TextWebSocketFrame) message).text() : String.valueOf(message);
                messages.add(JsonParser.parseString(json).getAsJsonObject());
            } finally { ReferenceCountUtil.release(message); }
        }
        return messages;
    }
    @AfterAll
    static void writeReport() throws IOException {
        Path path = Path.of(System.getProperty("basedir", "."), "target", "v163-bomb-cat-forfeit-room.json");
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("source", "Normal initial deals; public addPlayer/surrender/removePlayer; authorized recipient views and archive restart");
        report.put("scenarios", RECEIPTS);
        Files.createDirectories(path.getParent());
        Files.writeString(path, new GsonBuilder().setPrettyPrinting().create().toJson(report));
    }
}
