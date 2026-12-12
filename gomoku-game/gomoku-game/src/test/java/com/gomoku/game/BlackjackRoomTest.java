package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.*;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;

class BlackjackRoomTest {
    @TempDir Path directory;

    @Test void stoodPlayerLeavingKeepsTableAndCurrentClockRunning() {
        try (Table t = new Table(4, 10,7, 10,8, 9,9, 10,9, 10,8)) {
            assertTrue(t.room.handleEndTurn(t.players.get(0)));
            int[] clocks = (int[]) ReflectionTestUtils.getField(t.room, "seatStepTimeLeft"); clocks[1] = 13;
            t.room.removePlayer(t.players.get(0));
            assertEquals(GameRoom.State.PLAYING, t.room.getState());
            assertEquals(2, t.room.getEngine().getCurrentTurn());
            assertEquals(13, ((int[]) ReflectionTestUtils.getField(t.room, "seatStepTimeLeft"))[1]);
            assertTrue(view(t.sync(2)).getAsJsonArray("players").get(0).getAsJsonObject().get("left").getAsBoolean());
            assertTrue(t.room.handleEndTurn(t.players.get(1)));
            assertTrue(t.room.handleEndTurn(t.players.get(2)));
            assertTrue(t.room.handleEndTurn(t.players.get(3)));
            assertEquals(GameRoom.State.FINISHED, t.room.getState());
            assertEquals(4, t.record().getParticipants().size());
            assertEquals("LOSE", t.record().getParticipants().get(0).getResult());
        }
    }

    @Test void departedSeatCleanupPreservesOtherSeatsResultsOnFinishedReconnect() {
        try (Table t = new Table(4, 10,7, 10,6, 10,9, 10,8, 10,8)) {
            assertTrue(t.room.handleEndTurn(t.players.get(0))); t.room.removePlayer(t.players.get(0));
            for (int side = 2; side <= 4; side++) assertTrue(t.room.handleEndTurn(t.players.get(side - 1)));
            assertEquals(GameRoom.State.FINISHED, t.room.getState());
            for (int side = 2; side <= 4; side++) {
                assertEquals(side, t.players.get(side - 1).getStone());
                GameSyncDto sync = t.sync(side);
                JsonObject data = over(sync);
                int result = data.getAsJsonObject("view").getAsJsonArray("players").get(side - 1).getAsJsonObject().get("result").getAsInt();
                assertEquals(side == 2 ? -1 : side == 3 ? 1 : 0, result);
                assertEquals(view(sync), data.getAsJsonObject("view"));
            }
            t.room.removePlayer(t.players.get(1));
            assertEquals(3, t.players.get(2).getStone());
            assertEquals(4, t.players.get(3).getStone());
        }
    }

    @Test void bustedPlayerLeavingDoesNotEndTableOrAppendAnotherMove() {
        try (Table t = new Table(4, 10,9, 10,8, 9,9, 10,9, 10,8, 10)) {
            assertTrue(t.move(1, 0, t.version(1)));
            t.room.removePlayer(t.players.get(0));
            assertEquals(GameRoom.State.PLAYING, t.room.getState());
            assertEquals(1, t.room.getEngine().getMoveSeq());
            for (int side = 2; side <= 4; side++) assertTrue(t.room.handleEndTurn(t.players.get(side - 1)));
            assertEquals("LOSE", t.record().getParticipants().get(0).getResult());
        }
    }

    @Test void dealerWinRecordsLossesAndStatsAcrossStorageRestart() throws Exception {
        String id;
        try (Table t = new Table(2, 10,7, 10,8, 10,9)) {
            assertTrue(t.room.handleEndTurn(t.players.get(0))); assertTrue(t.room.handleEndTurn(t.players.get(1)));
            JsonObject over = over(t.sync(1));
            assertTrue(over.get("decisiveNoWinner").getAsBoolean());
            assertEquals("NORMAL", over.get("finishReason").getAsString());
            assertEquals(1, t.players.get(0).getLosses()); assertEquals(1, t.players.get(1).getLosses());
            GameRecord record = t.record(); id = record.getId();
            assertFalse(record.isRanked());
            for (GameRecord.Participant p : record.getParticipants()) { assertEquals("LOSE", p.getResult()); assertEquals(0, p.getEloChange()); }
            assertTrue(Files.exists(directory.resolve(id + ".json")));
        }
        GameRecordService restored = new GameRecordService(directory);
        try { restored.init(); assertEquals(List.of("LOSE", "LOSE"), restored.getRecord(id).getParticipants().stream().map(GameRecord.Participant::getResult).collect(Collectors.toList())); }
        finally { restored.shutdown(); }
    }

    @Test void noPlayerWinStillDistinguishesPushFromLossInViewAndRecord() {
        try (Table t = new Table(2, 10,9, 10,8, 10,9)) {
            assertTrue(t.room.handleEndTurn(t.players.get(0))); assertTrue(t.room.handleEndTurn(t.players.get(1)));
            JsonObject data = over(t.sync(2));
            assertEquals(0, data.getAsJsonArray("winningSides").size());
            assertEquals(1, data.getAsJsonArray("drawingSides").size());
            assertEquals(0, t.players.get(0).getLosses()); assertEquals(1, t.players.get(1).getLosses());
            assertEquals(List.of("DRAW", "LOSE"), t.record().getParticipants().stream().map(GameRecord.Participant::getResult).collect(Collectors.toList()));
            assertEquals(-1, data.getAsJsonObject("view").getAsJsonArray("players").get(1).getAsJsonObject().get("result").getAsInt());
        }
    }

    @Test void allNaturalSeatsFinishImmediatelyWithNoClockOrPhantomMove() {
        try (Table t = new Table(2, 1,10, 1,10, 1,10)) {
            assertEquals(GameRoom.State.FINISHED, t.room.getState());
            assertEquals(0, t.room.getEngine().getMoveSeq());
            assertEquals(List.of("DRAW", "DRAW"), t.record().getParticipants().stream().map(GameRecord.Participant::getResult).collect(Collectors.toList()));
            assertEquals("DRAW", over(t.sync(1)).get("finishReason").getAsString());
            assertTrue(view(t.sync(1)).get("over").getAsBoolean());
            assertTrue(drain(t.channels.get(0)).stream().anyMatch(m -> m.get("type").getAsString().equals("GAME_OVER")));
        }
    }

    @Test void blackjackReplaySnapshotSurvivesArchiveReload() {
        String id;
        GameRecord.BlackjackReplaySnapshot expected;
        try (Table t = new Table(2, 2, 3, 10, 8, 10, 7, 9)) {
            assertTrue(t.room.handleEndTurn(t.players.get(0)));
            assertTrue(t.room.handleEndTurn(t.players.get(1)));
            GameRecord record = t.record();
            id = record.getId();
            expected = record.getBlackjackReplay();
            assertNotNull(expected);
        }
        GameRecordService restored = new GameRecordService(directory);
        try {
            restored.init();
            GameRecord.BlackjackReplaySnapshot actual = restored.getRecord(id).getBlackjackReplay();
            assertNotNull(actual);
            assertEquals(expected.getPlayerHands(), actual.getPlayerHands());
            assertEquals(expected.getDealerInitial(), actual.getDealerInitial());
            assertEquals(expected.getDealerFinal(), actual.getDealerFinal());
        } finally {
            restored.shutdown();
        }
    }

    @Test void eightNaturalSeatsFinishAndArchiveEverySeatWithoutWaitingForAction() {
        int[] ranks = new int[18];
        for (int i = 0; i < 16; i++) ranks[i] = i % 2 == 0 ? 1 : 10;
        ranks[16] = 10; ranks[17] = 8;
        try (Table t = new Table(8, ranks)) {
            assertEquals(GameRoom.State.FINISHED, t.room.getState());
            assertEquals(8, t.room.getEngine().getWinningSides().size());
            assertEquals(0, t.record().getMoveCount());
            assertEquals(8, t.record().getParticipants().size());
            assertTrue(t.record().getParticipants().stream().allMatch(p -> p.getResult().equals("WIN")));
            GameRecord.BlackjackReplaySnapshot snapshot = t.record().getBlackjackReplay();
            assertNotNull(snapshot);
            assertEquals(8, snapshot.getPlayerHands().size());
            assertTrue(snapshot.getPlayerHands().stream().allMatch(hand -> hand != null && hand.size() == 2));
            assertEquals(2, snapshot.getDealerInitial().size());
            assertEquals(snapshot.getDealerInitial(), snapshot.getDealerFinal(), "零行动局不应伪造玩家行动");
            for (Player p : t.players) assertEquals(1, p.getWins());
        }
    }

    @Test void finalForfeitIncludesRevealedDealerAndLossForAllLiveAndRestoredViewers() {
        try (Table t = new Table(2, 10,8, 10,9, 10,7)) {
            Player watcher = t.watch();
            assertTrue(t.room.handleEndTurn(t.players.get(0)));
            t.room.surrender(t.players.get(1));
            JsonObject data = over(t.sync(1));
            assertEquals("SURRENDER", data.get("finishReason").getAsString());
            JsonObject finalView = data.getAsJsonObject("view");
            assertEquals(17, finalView.get("dealerTotal").getAsInt());
            assertFalse(finalView.getAsJsonArray("dealer").get(1).getAsJsonObject().get("hidden").getAsBoolean());
            assertEquals(-1, finalView.getAsJsonArray("players").get(1).getAsJsonObject().get("result").getAsInt());
            assertEquals(finalView, over(t.room.buildSyncDataForReconnect(watcher)).getAsJsonObject("view"));
            for (EmbeddedChannel channel : t.channels) {
                JsonObject message = drain(channel).stream().filter(m -> m.get("type").getAsString().equals("GAME_OVER")).findFirst().orElseThrow();
                assertEquals(finalView, JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject().getAsJsonObject("view"));
            }
            assertEquals(2, t.record().getMoveEffects().size());
            assertEquals(-1, t.record().getMoveEffects().get(1).get(0)[1]);
        }
    }

    @Test void retransmittedHitOrOldVersionCannotDrawAnExtraCard() {
        try (Table t = new Table(2, 2,3, 10,8, 10,8, 2,2)) {
            String version = t.version(1);
            assertTrue(t.move(1, 0, version)); assertFalse(t.move(1, 0, version));
            assertEquals(1, t.room.getEngine().getMoveSeq());
            assertEquals(3, view(t.sync(1)).getAsJsonArray("players").get(0).getAsJsonObject().getAsJsonArray("cards").size());
            assertTrue(t.move(1, 1, t.version(1)));
            assertFalse(t.move(1, 0, t.version(2)));
            assertTrue(view(t.sync(1)).getAsJsonArray("dealer").get(1).getAsJsonObject().get("hidden").getAsBoolean());
        }
    }

    private static JsonObject view(GameSyncDto s) { return new Gson().toJsonTree(s.getView()).getAsJsonObject(); }
    private static JsonObject over(GameSyncDto s) { assertNotNull(s.getGameOver()); return JsonParser.parseString(s.getGameOver().getData()).getAsJsonObject(); }
    private static List<JsonObject> drain(EmbeddedChannel c) {
        c.runPendingTasks(); List<JsonObject> messages = new ArrayList<>(); Object m;
        while ((m = c.readOutbound()) != null) { try { if (m instanceof TextWebSocketFrame) messages.add(JsonParser.parseString(((TextWebSocketFrame)m).text()).getAsJsonObject()); } finally { ReferenceCountUtil.release(m); } }
        return messages;
    }
    private final class Table implements AutoCloseable {
        final GameRoom room; final GameRecordService records = new GameRecordService(directory);
        final List<Player> players = new ArrayList<>(); final List<EmbeddedChannel> channels = new ArrayList<>();
        Table(int count, int... ranks) {
            room = new GameRoom("BJ-BOUNDARY-" + count, GameType.BLACKJACK, true, count); room.setRecordService(records);
            ((BlackjackEngine)room.getEngine()).setDeckForTest(IntStream.of(ranks).map(r -> r - 1).boxed().collect(Collectors.toList()));
            for (int side = 1; side <= count; side++) { EmbeddedChannel c = new EmbeddedChannel(); channels.add(c); Player p = new Player("bj-" + side, "牌手" + side, c); players.add(p); assertTrue(room.addPlayer(p)); }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        }
        Player watch() { EmbeddedChannel c = new EmbeddedChannel(); channels.add(c); Player p = new Player("watch", "观众", c); room.addSpectator(p); return p; }
        GameSyncDto sync(int side) { return room.buildSyncDataForReconnect(players.get(side - 1)); }
        String version(int side) { return sync(side).getRoomData().getActionVersion(); }
        boolean move(int side, int action, String version) { return room.handleCommand(players.get(side - 1), MoveCommand.action(action), -1, version); }
        GameRecord record() { records.flushForTest(); return records.getRecord(records.getRecentGames(1).get(0).getId()); }
        public void close() { room.notifyShutdown(); records.shutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll); }
    }
}
