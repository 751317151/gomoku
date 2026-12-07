package com.gomoku.game;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.*;

class LiarsDiceAITest {
    @Test void binomialProbabilityTreatsEveryFaceEquallyAndHandlesKnownCertainties() {
        assertEquals(1, LiarsDiceAI.probabilityAtLeast(4, 0));
        assertEquals(0, LiarsDiceAI.probabilityAtLeast(4, 5));
        assertEquals(1.0 / 6, LiarsDiceAI.probabilityAtLeast(1, 1), 1e-12);
        assertEquals(1.0 / 36, LiarsDiceAI.probabilityAtLeast(2, 2), 1e-12);
        assertEquals(11.0 / 36, LiarsDiceAI.probabilityAtLeast(2, 1), 1e-12);
        assertEquals(1 - Math.pow(5.0 / 6, 35), LiarsDiceAI.probabilityAtLeast(35, 1), 1e-12);
    }

    @Test void refusesToActForWaitingDepartedOrFinishedSeats() {
        LiarsDiceEngine engine = game(4, 12); LiarsDiceAI ai = new LiarsDiceAI(new Random(1));
        assertNull(ai.decide(engine, 2, 6)); assertNull(ai.decide(engine, 0, 6));
        assertTrue(engine.forfeit(2)); assertNull(ai.decide(engine, 2, 6));
        assertTrue(engine.forfeit(3)); assertTrue(engine.forfeit(4)); assertNull(ai.decide(engine, 1, 6));
        assertNull(ai.decide(new UnoBattleEngine(), 1, 6));
    }

    @Test void impossibleBidIsChallengedWithoutReadingOpponentsDice() {
        for (int level : List.of(2, 4, 6)) {
            LiarsDiceEngine engine = guardedOwnDice();
            engine.setDiceForTest(1, 1); engine.setDiceForTest(2, 2);
            assertTrue(engine.applyMove(MoveCommand.action(11), 1));
            assertTrue(engine.applyMove(MoveCommand.action(22), 2));
            LiarsDiceAI ai = new LiarsDiceAI(new Random(2));
            MoveCommand choice = ai.decide(engine, 1, level);
            assertNotNull(choice); assertEquals(0, choice.getAction());
            assertTrue(engine.applyMove(choice, 1)); assertEquals(1, engine.getWinner());
        }
    }

    @Test void strongerAiUsesOwnKnownFacesRatherThanBlindlyRaisingOrCallingCertainTruth() {
        for (int level : List.of(4, 6)) {
            LiarsDiceEngine engine = guardedOwnDice();
            engine.setDiceForTest(1, 6, 6, 6, 6, 6); engine.setDiceForTest(2, 1);
            LiarsDiceAI ai = new LiarsDiceAI(new Random(4));
            assertEquals(16, ai.decide(engine, 1, level).getAction());
            assertTrue(engine.applyMove(MoveCommand.action(11), 1));
            assertTrue(engine.applyMove(MoveCommand.action(16), 2));
            MoveCommand choice = ai.decide(engine, 1, level);
            assertNotEquals(0, choice.getAction(), "自己已有五颗6，不能质疑至少一个6");
            assertTrue(engine.getLegalBids(1).contains(choice.getAction()));
            assertTrue(engine.applyMove(choice, 1));
        }
    }

    @Test void maximalLegalBidAlwaysProducesAChallenge() {
        LiarsDiceEngine engine = guardedOwnDice();
        assertTrue(engine.applyMove(MoveCommand.action(11), 1));
        assertTrue(engine.applyMove(MoveCommand.action(106), 2));
        for (int level : List.of(2, 4, 6)) assertEquals(0, new LiarsDiceAI(new Random(1)).decide(engine, 1, level).getAction());
    }

    @Test void everyDifficultyFinishesLegalSeededGamesAtTwoFourAndEightSeats() {
        for (int seats : List.of(2, 4, 8)) for (int level : List.of(2, 4, 6)) for (int seed = 0; seed < 4; seed++) {
            LiarsDiceEngine engine = game(seats, seed); LiarsDiceAI ai = new LiarsDiceAI(new Random(100L + seed));
            int challenges = 0, previousDice = engine.getTotalDice();
            while (!engine.isOver() && engine.getMoveSeq() < 5100) {
                int side = engine.getCurrentTurn(); MoveCommand choice = ai.decide(engine, side, level);
                assertNotNull(choice); assertTrue(engine.applyMove(choice, side), "AI 生成非法行动 " + choice);
                if (choice.getAction() == 0) {
                    challenges++; assertEquals(previousDice - 1, engine.getTotalDice()); previousDice--;
                }
            }
            assertTrue(engine.isOver()); assertNotNull(engine.getWinner());
            assertTrue(engine.isActive(engine.getWinner()));
            assertTrue(challenges <= seats * 5 - 1); assertTrue(challenges >= (seats - 1) * 5);
            assertEquals(engine.getMoveCount(), engine.getMoveSeq());
            for (int side = 1; side <= seats; side++) assertEquals(side == engine.getWinner(), engine.isActive(side));
        }
    }

    private static LiarsDiceEngine game(int seats, int seed) { LiarsDiceEngine engine = new LiarsDiceEngine(new Random(seed)); engine.configurePlayers(seats); engine.reset(); return engine; }
    private static LiarsDiceEngine guardedOwnDice() {
        LiarsDiceEngine engine = new LiarsDiceEngine(new Random(8)) {
            @Override public int[] getDice(int side) {
                if (side != 1) throw new AssertionError("AI 不得读取对手骰盅");
                return super.getDice(side);
            }
            @Override public Object getViewState(int side) {
                if (side != 0 && side != 1) throw new AssertionError("AI 不得借用对手视图");
                return super.getViewState(side);
            }
        };
        engine.configurePlayers(2); engine.reset(); return engine;
    }
}
