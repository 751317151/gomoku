package com.gomoku.game;

import com.google.gson.Gson;
import org.junit.jupiter.api.Test;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.*;

class LiarsDiceEngineTest {
    @Test void supportsTwoToEightSeatsAndStartsWithFivePrivateOrdinaryDice() {
        LiarsDiceEngine engine = new LiarsDiceEngine(new Random(1));
        assertEquals(GameType.LIARS_DICE, engine.type());
        assertEquals(4, engine.getPlayerCount());
        assertEquals(30, engine.getStepTimeSeconds()); assertEquals(600, engine.getTotalTimeSeconds());
        assertThrows(IllegalArgumentException.class, () -> engine.configurePlayers(1));
        assertThrows(IllegalArgumentException.class, () -> engine.configurePlayers(9));
        for (int seats : List.of(2, 4, 8)) {
            engine.configurePlayers(seats); engine.reset();
            assertEquals(seats * 5, engine.getTotalDice());
            assertEquals(1, engine.getCurrentTurn()); assertEquals(1, engine.getRound());
            for (int side = 1; side <= seats; side++) {
                assertTrue(engine.isActive(side)); assertEquals(5, engine.getDiceCount(side));
                for (int face : engine.getDice(side)) assertTrue(face >= 1 && face <= 6);
            }
            assertFalse(engine.isActive(0)); assertFalse(engine.isActive(seats + 1));
            assertArrayEquals(new int[0], engine.getDice(0));
            assertEquals(0, engine.getDiceCount(9));
        }
    }

    @Test void malformedOutOfTurnAndPrematureChallengeAreAtomicRejections() {
        LiarsDiceEngine engine = game(4);
        String before = json(engine.getViewState(1));
        for (MoveCommand bad : Arrays.asList(null, MoveCommand.at(0, 0), MoveCommand.action(-1),
                MoveCommand.action(0), MoveCommand.action(1), MoveCommand.action(10), MoveCommand.action(17),
                MoveCommand.action(211), MoveCommand.action(Integer.MAX_VALUE))) {
            assertFalse(engine.applyMove(bad, 1)); assertEquals(before, json(engine.getViewState(1)));
        }
        for (int side : List.of(0, 2, 5, -1)) assertFalse(engine.applyMove(MoveCommand.action(11), side));
        assertEquals(0, engine.getMoveCount()); assertTrue(engine.getLastMoveEffects().isEmpty());
        assertFalse(engine.forfeit(0)); assertFalse(engine.forfeit(5));
    }

    @Test void bidsIncreaseQuantityFirstOrFaceAtEqualQuantity() {
        LiarsDiceEngine engine = game(4);
        assertEquals(120, engine.getLegalBids(1).size());
        assertEquals(11, engine.getLegalBids(1).get(0)); assertEquals(206, engine.getLegalBids(1).get(119));
        assertTrue(engine.getLegalBids(2).isEmpty());
        assertTrue(engine.applyMove(MoveCommand.action(23), 1));
        String before = json(engine.getViewState(2));
        for (int action : List.of(21, 22, 23, 16, 27, 20)) {
            assertFalse(engine.applyMove(MoveCommand.action(action), 2)); assertEquals(before, json(engine.getViewState(2)));
        }
        assertTrue(engine.applyMove(MoveCommand.action(24), 2));
        assertTrue(engine.applyMove(MoveCommand.action(31), 3));
        assertTrue(engine.applyMove(MoveCommand.action(36), 4));
        assertTrue(engine.applyMove(MoveCommand.action(41), 1));
        assertEquals(4, engine.getBidQuantity()); assertEquals(1, engine.getBidFace()); assertEquals(1, engine.getBidder());
        assertEquals(2, engine.getCurrentTurn()); assertEquals(5, engine.getMoveSeq());
        assertArrayEquals(new int[]{1, 0, 1, 2, 3}, engine.getMoveHistory().get(0));
    }

    @Test void maximalBidLeavesOnlyChallengeAndCannotOverflowToAnotherAction() {
        LiarsDiceEngine engine = game(2);
        assertTrue(engine.applyMove(MoveCommand.action(106), 1));
        assertTrue(engine.getLegalBids(2).isEmpty());
        Map<?, ?> view = view(engine, 2);
        assertEquals(false, view.get("canBid")); assertEquals(true, view.get("canChallenge"));
        assertFalse(engine.applyMove(MoveCommand.action(111), 2));
        assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertEquals(9, engine.getTotalDice());
    }

    @Test void exactClaimIsTrueAndChallengerLosesOneThenStartsNextRound() {
        LiarsDiceEngine engine = game(3);
        engine.setDiceForTest(1, 1, 2); engine.setDiceForTest(2, 2, 3); engine.setDiceForTest(3, 4);
        engine.setPlayerName(1, "叫注者"); engine.setPlayerName(2, "质疑者");
        assertTrue(engine.applyMove(MoveCommand.action(22), 1));
        assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertEquals(1, engine.getDiceCount(2)); assertEquals(4, engine.getTotalDice());
        assertEquals(2, engine.getRound()); assertEquals(2, engine.getCurrentTurn());
        assertEquals(0, engine.getBidQuantity()); assertEquals(0, engine.getBidFace()); assertEquals(0, engine.getBidder());
        Map<?, ?> reveal = reveal(engine);
        assertEquals(1, reveal.get("round")); assertEquals(2, reveal.get("actual")); assertEquals(2, reveal.get("loser")); assertEquals(1, reveal.get("remaining"));
        assertArrayEquals(new int[]{2, 1, 1, 2, 2, 1, 2, 2, 1, 1, 2, 1, 2, 2, 2, 2, 3, 3, 1, 4}, engine.getMoveHistory().get(1));
        assertTrue(engine.applyMove(MoveCommand.action(11), 2));
        assertEquals(1, reveal(engine).get("round"), "本轮首次叫注不应删除上轮公开结果");
    }

    @Test void unsupportedClaimLosesBidderDiceAndOnesAreNotWild() {
        LiarsDiceEngine engine = game(3);
        engine.setDiceForTest(1, 1, 1); engine.setDiceForTest(2, 1, 2); engine.setDiceForTest(3, 1);
        assertTrue(engine.applyMove(MoveCommand.action(16), 1));
        assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertEquals(0, reveal(engine).get("actual")); assertEquals(1, reveal(engine).get("loser"));
        assertEquals(1, engine.getDiceCount(1)); assertEquals(1, engine.getCurrentTurn());
        assertEquals(2, engine.getRound());
    }

    @Test void eliminationSkipsSeatAndLastSurvivorWinsWithoutRerollingAgain() {
        CountingRandom random = new CountingRandom(); LiarsDiceEngine engine = new LiarsDiceEngine(random);
        engine.configurePlayers(3); engine.reset();
        engine.setDiceForTest(1, 1); engine.setDiceForTest(2, 2); engine.setDiceForTest(3, 3);
        assertTrue(engine.applyMove(MoveCommand.action(16), 1)); assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertFalse(engine.isActive(1)); assertEquals(2, engine.getCurrentTurn());
        assertEquals(false, player(engine, 0, 1).get("departed"));
        assertFalse(engine.applyMove(MoveCommand.action(11), 1));
        assertTrue(engine.applyMove(MoveCommand.action(11), 2));
        int calls = random.calls;
        assertTrue(engine.applyMove(MoveCommand.action(0), 3));
        // CountingRandom 的骰子均为1，叫注成立，第三席被淘汰而第二席获胜。
        assertTrue(engine.isOver()); assertEquals(2, engine.getWinner());
        assertEquals(List.of(2), engine.getWinningSides()); assertEquals(calls, random.calls);
        assertTrue(engine.getScoreSummary().contains("最后留在场上"));
        assertTrue(engine.getLegalBids(2).isEmpty());
        assertFalse(engine.applyMove(MoveCommand.action(0), 2)); assertFalse(engine.forfeit(2));
        assertEquals(4, engine.getMoveCount()); assertEquals(engine.getMoveCount(), engine.getMoveSeq());
    }

    @Test void eliminatedChallengerHandsOpeningToNextActiveSeat() {
        LiarsDiceEngine engine = game(3);
        engine.setDiceForTest(1, 6); engine.setDiceForTest(2, 2); engine.setDiceForTest(3, 3);
        assertTrue(engine.applyMove(MoveCommand.action(16), 1)); assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertFalse(engine.isActive(2)); assertEquals(3, engine.getCurrentTurn()); assertFalse(engine.isOver());
        assertEquals(0, engine.getDiceCount(2)); assertFalse(engine.forfeit(2));
    }

    @Test void anyDepartureInvalidatesBidAndRerollsOnlySurvivors() {
        for (int leaving : List.of(1, 2, 3)) {
            CountingRandom random = new CountingRandom(); LiarsDiceEngine engine = new LiarsDiceEngine(random);
            engine.configurePlayers(4); engine.reset();
            assertTrue(engine.applyMove(MoveCommand.action(26), 1));
            int calls = random.calls; assertTrue(engine.forfeit(leaving));
            assertEquals(calls + 15, random.calls); assertEquals(2, engine.getRound());
            assertEquals(leaving + 1, engine.getCurrentTurn()); assertEquals(0, engine.getBidder());
            assertEquals(0, engine.getBidQuantity()); assertEquals(15, engine.getTotalDice());
            assertEquals(true, player(engine, 0, leaving).get("departed")); assertFalse(engine.isActive(leaving));
            assertArrayEquals(new int[]{leaving, 2, 1, 15}, engine.getMoveHistory().get(1));
            assertFalse(engine.forfeit(leaving)); assertEquals(2, engine.getMoveSeq());
        }
    }

    @Test void departureClearsOldRevealAndFinalDepartureFinishesWithoutReroll() {
        CountingRandom random = new CountingRandom(); LiarsDiceEngine engine = new LiarsDiceEngine(random);
        engine.configurePlayers(3); engine.reset();
        assertTrue(engine.applyMove(MoveCommand.action(11), 1)); assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertNotNull(reveal(engine)); assertTrue(engine.forfeit(3)); assertNull(reveal(engine));
        assertTrue(engine.applyMove(MoveCommand.action(16), 1));
        int calls = random.calls, round = engine.getRound(); assertTrue(engine.forfeit(1));
        assertEquals(calls, random.calls); assertTrue(engine.isOver()); assertEquals(2, engine.getWinner());
        assertEquals(round, engine.getRound());
        assertEquals(0, engine.getBidQuantity()); assertEquals(0, engine.getBidFace()); assertEquals(0, engine.getBidder());
        assertEquals(5, engine.getMoveSeq()); assertEquals(4, engine.getDiceCount(2));
    }

    @Test void currentDiceStayPrivateForSpectatorsOtherPlayersAndEliminatedSeats() {
        LiarsDiceEngine engine = game(3);
        for (int viewer : List.of(-1, 0, 1, 2, 3, 4)) {
            List<?> players = (List<?>) view(engine, viewer).get("players");
            for (Object row : players) {
                Map<?, ?> player = (Map<?, ?>) row;
                assertEquals(player.get("side").equals(viewer), player.containsKey("dice"));
            }
            if (viewer != 1) {
                assertEquals(false, view(engine, viewer).get("canBid")); assertEquals(false, view(engine, viewer).get("canChallenge"));
            }
        }
        engine.setDiceForTest(1, 1); assertTrue(engine.applyMove(MoveCommand.action(16), 1));
        // 其他两盅都不包含6，使第一席确定淘汰。
        engine.setDiceForTest(2, 2); engine.setDiceForTest(3, 3);
        assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertEquals(false, view(engine, 1).get("canBid")); assertEquals(false, view(engine, 1).get("canChallenge"));
        assertFalse(player(engine, 1, 2).containsKey("dice"));
        assertArrayEquals(new int[0], (int[]) player(engine, 1, 1).get("dice"));
        assertNotNull(reveal(engine)); assertEquals(3, ((List<?>) reveal(engine).get("players")).size());
    }

    @SuppressWarnings("unchecked")
    @Test void snapshotsHistoryEffectsAndRevealCannotMutateEngine() {
        LiarsDiceEngine engine = game(3);
        engine.setDiceForTest(1, 1, 2); engine.setDiceForTest(2, 2, 3); engine.setDiceForTest(3, 4);
        engine.getDice(1)[0] = 6; assertArrayEquals(new int[]{1, 2}, engine.getDice(1));
        int[] input = {1, 2}; engine.setDiceForTest(1, input); input[0] = 6; assertEquals(1, engine.getDice(1)[0]);
        assertTrue(engine.applyMove(MoveCommand.action(22), 1)); assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        String before = json(engine.getViewState(2));
        List<int[]> history = engine.getMoveHistory(), effects = engine.getLastMoveEffects();
        history.get(0)[0] = 99; history.clear(); effects.get(0)[0] = 99; effects.clear();
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(2);
        Map<String, Object> reveal = (Map<String, Object>) view.get("lastReveal");
        List<Map<String, Object>> revealedPlayers = (List<Map<String, Object>>) reveal.get("players");
        ((int[]) revealedPlayers.get(0).get("dice"))[0] = 99; revealedPlayers.clear(); reveal.clear();
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        ((int[]) players.get(1).get("dice"))[0] = 99; players.clear();
        ((List<?>) view.get("legalBids")).clear(); ((List<?>) view.get("log")).clear(); view.clear();
        assertEquals(before, json(engine.getViewState(2))); assertEquals(2, engine.getMoveSeq());
    }

    @Test void resetRestoresDiceTurnsAndClearsAllPriorRoundAssets() {
        LiarsDiceEngine engine = game(3);
        engine.setPlayerName(1, "小骰");
        assertTrue(engine.applyMove(MoveCommand.action(11), 1)); assertTrue(engine.applyMove(MoveCommand.action(0), 2));
        assertTrue(engine.forfeit(3)); engine.reset();
        assertEquals(15, engine.getTotalDice()); assertEquals(1, engine.getRound()); assertEquals(1, engine.getCurrentTurn());
        assertEquals(0, engine.getMoveSeq()); assertTrue(engine.getLastMoveEffects().isEmpty());
        assertNull(reveal(engine)); assertNull(engine.getWinner()); assertNull(engine.getScoreSummary());
        assertFalse(engine.isOver()); assertTrue(engine.isActive(3));
        assertEquals("小骰", player(engine, 0, 1).get("name"));
    }

    private static LiarsDiceEngine game(int seats) { LiarsDiceEngine engine = new LiarsDiceEngine(new Random(77)); engine.configurePlayers(seats); engine.reset(); return engine; }
    private static Map<?, ?> view(LiarsDiceEngine engine, int side) { return (Map<?, ?>) engine.getViewState(side); }
    private static Map<?, ?> reveal(LiarsDiceEngine engine) { return (Map<?, ?>) view(engine, 0).get("lastReveal"); }
    private static Map<?, ?> player(LiarsDiceEngine engine, int viewer, int side) { return (Map<?, ?>) ((List<?>) view(engine, viewer).get("players")).get(side - 1); }
    private static String json(Object value) { return new Gson().toJson(value); }
    private static class CountingRandom extends Random { int calls; @Override public int nextInt(int bound) { calls++; return 0; } }
}
