package com.gomoku.game;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class LiarsDiceRecordTest {
    @TempDir Path directory;

    @Test void aCompleteSlowBidGameKeepsEveryPublicMoveAndEffectAfterRestart() throws Exception {
        LiarsDiceEngine engine = new LiarsDiceEngine(new Random(321));
        engine.configurePlayers(8);
        engine.reset();
        List<List<int[]>> effects = new ArrayList<>();
        while (!engine.isOver()) {
            assertTrue(engine.getMoveSeq() < 4953, "规则的数学上界必须约束完整对局");
            int side = engine.getCurrentTurn(), round = engine.getRound();
            List<Integer> legal = engine.getLegalBids(side);
            int action = legal.isEmpty() ? 0 : legal.get(0);
            int[] expected = action == 0 ? publicChallenge(engine, side)
                    : new int[]{side, 0, round, action / 10, action % 10};
            assertTrue(engine.applyMove(MoveCommand.action(action), side));
            List<int[]> latest = engine.getLastMoveEffects();
            assertEquals(1, latest.size());
            assertArrayEquals(expected, latest.get(0), "叫注只存公开叫注，开盅才存已揭晓骰子");
            effects.add(latest);
        }
        assertTrue(engine.getMoveCount() > 600);
        assertTrue(engine.getMoveCount() <= 4953);
        GameRecord record = record("LIARS-LONG", "LIARS_DICE", engine.getMoveCount());
        record.setWinnerName("玩家" + engine.getWinner());
        record.setMoveHistory(engine.getMoveHistory());
        record.setMoveEffects(effects);
        for (int side = 1; side <= 8; side++) {
            record.getParticipants().add(new GameRecord.Participant("p" + side, "玩家" + side, side,
                    engine.getWinner() == side ? "WIN" : "LOSE", false, 1200, 1200, 0));
        }
        saveAndStop(record);

        JsonObject json = JsonParser.parseString(Files.readString(directory.resolve(record.getId() + ".json"))).getAsJsonObject();
        assertFalse(json.has("view"));
        assertFalse(json.has("players"));
        assertFalse(json.has("dice"), "私有当前骰盅不能成为持久化快照");
        GameRecordService restarted = new GameRecordService(directory);
        try {
            restarted.init();
            GameRecord loaded = restarted.getRecord(record.getId());
            assertNotNull(loaded);
            assertEquals(engine.getMoveCount(), loaded.getMoveCount());
            assertEquals(8, loaded.getParticipants().size());
            assertMovesEqual(record.getMoveHistory(), loaded.getMoveHistory());
            assertNotNull(loaded.getMoveEffects());
            assertEquals(effects.size(), loaded.getMoveEffects().size());
            for (int i = 0; i < effects.size(); i++) assertMovesEqual(effects.get(i), loaded.getMoveEffects().get(i));
            assertNull(restarted.getRecentGames(1).get(0).getMoveHistory(), "列表仍仅持有摘要");
        } finally {
            restarted.shutdown();
        }
    }

    @Test void oversizedLiarsDiceRecordRetainsItsSummaryWithoutHistoryOrEffects() {
        GameRecord oversized = syntheticRecord("LIARS-TOO-LONG", "LIARS_DICE", 6001);
        saveAndStop(oversized);
        GameRecordService restarted = new GameRecordService(directory);
        try {
            restarted.init();
            GameRecord detail = restarted.getRecord(oversized.getId());
            assertNotNull(detail);
            assertEquals(6001, detail.getMoveCount());
            assertNull(detail.getMoveHistory());
            assertNull(detail.getMoveEffects());
            List<GameRecord> summaries = restarted.getRecentGames(10);
            assertEquals(1, summaries.size());
            assertEquals(oversized.getId(), summaries.get(0).getId());
            assertEquals(6001, summaries.get(0).getMoveCount());
        } finally {
            restarted.shutdown();
        }
    }

    @Test void otherGamesKeepTheirExistingSixHundredMoveLimit() {
        GameRecord accepted = syntheticRecord("GOMOKU-LIMIT", "GOMOKU", 600);
        GameRecord rejected = syntheticRecord("GOMOKU-TOO-LONG", "GOMOKU", 601);
        GameRecordService first = new GameRecordService(directory);
        try {
            first.saveAsync(accepted);
            first.saveAsync(rejected);
            first.flushForTest();
        } finally {
            first.shutdown();
        }
        GameRecordService restarted = new GameRecordService(directory);
        try {
            restarted.init();
            assertMovesEqual(accepted.getMoveHistory(), restarted.getRecord(accepted.getId()).getMoveHistory());
            assertNotNull(restarted.getRecord(accepted.getId()).getMoveEffects());
            GameRecord oversized = restarted.getRecord(rejected.getId());
            assertNotNull(oversized);
            assertEquals(601, oversized.getMoveCount());
            assertNull(oversized.getMoveHistory());
            assertNull(oversized.getMoveEffects());
            assertEquals(2, restarted.getRecentGames(10).size());
        } finally {
            restarted.shutdown();
        }
    }

    private void saveAndStop(GameRecord record) {
        GameRecordService first = new GameRecordService(directory);
        try {
            first.saveAsync(record);
            first.flushForTest();
        } finally {
            first.shutdown();
        }
    }

    private static GameRecord record(String id, String type, int moveCount) {
        GameRecord record = new GameRecord();
        record.setId(id);
        record.setGameType(type);
        record.setRoomId("ROOM-" + id);
        record.setStartedAt(1000L);
        record.setEndedAt(2000L);
        record.setMoveCount(moveCount);
        record.setReason("完整对局");
        return record;
    }

    private static GameRecord syntheticRecord(String id, String type, int size) {
        GameRecord record = record(id, type, size);
        List<int[]> moves = new ArrayList<>();
        List<List<int[]>> effects = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            moves.add(new int[]{1, 0, i + 1, 1, 1});
            effects.add(List.of(moves.get(i).clone()));
        }
        record.setMoveHistory(moves);
        record.setMoveEffects(effects);
        return record;
    }

    private static int[] publicChallenge(LiarsDiceEngine engine, int challenger) {
        List<Integer> result = new ArrayList<>();
        int actual = 0;
        for (int side = 1; side <= engine.getPlayerCount(); side++) {
            for (int value : engine.getDice(side)) if (value == engine.getBidFace()) actual++;
        }
        int loser = actual >= engine.getBidQuantity() ? challenger : engine.getBidder();
        for (int value : new int[]{challenger, 1, engine.getRound(), engine.getBidQuantity(), engine.getBidFace(),
                engine.getBidder(), actual, loser, engine.getDiceCount(loser) - 1}) result.add(value);
        for (int side = 1; side <= engine.getPlayerCount(); side++) if (engine.isActive(side)) {
            int[] dice = engine.getDice(side);
            result.add(side); result.add(dice.length);
            for (int value : dice) result.add(value);
        }
        return result.stream().mapToInt(Integer::intValue).toArray();
    }

    private static void assertMovesEqual(List<int[]> expected, List<int[]> actual) {
        assertNotNull(actual);
        assertEquals(expected.size(), actual.size());
        for (int i = 0; i < expected.size(); i++) assertArrayEquals(expected.get(i), actual.get(i), "第 " + i + " 手");
    }
}
