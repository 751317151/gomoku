package com.gomoku.game;

import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class HighCardAITest {
    @Test void everyDifficultyFinishesFiveRoundsLegallyWithExactlyOneAcePerSeat() {
        for (int seats : List.of(2, 4, 8)) for (int difficulty : List.of(2, 4, 6)) for (int seed = 0; seed < 5; seed++) {
            HighCardEngine engine = game(seats); HighCardAI ai = new HighCardAI(new Random(seed));
            int[] aces = new int[seats + 1];
            for (int round = 1; round <= 5; round++) for (int side = seats; side >= 1; side--) {
                MoveCommand move = ai.decide(engine, side, difficulty); assertNotNull(move);
                if (move.getAction() == 100) { aces[side]++; assertEquals(1, move.getTargetSide()); }
                assertTrue(engine.applyMove(move, side));
                if (side > 1 || round == 5) assertNull(ai.decide(engine, side, difficulty));
            }
            assertTrue(engine.isOver()); assertEquals(seats * 5, engine.getMoveCount());
            for (int side = 1; side <= seats; side++) assertEquals(1, aces[side]);
        }
    }

    @Test void hardReservesLargestCardAndUsesAceInTheReachableFinalRound() {
        HighCardEngine engine = game(2); HighCardAI ai = new HighCardAI(new Random(1));
        for (int round = 1; round <= 5; round++) {
            MoveCommand move = ai.decide(engine, 1, 6);
            if (round < 5) { assertNotEquals(10, move.getAction()); assertNotEquals(100, move.getAction()); }
            else { assertEquals(100, move.getAction()); assertEquals(10, move.getTargetIndex()); }
            assertTrue(engine.applyMove(move, 1)); assertTrue(engine.applyMove(MoveCommand.action(round), 2));
        }
    }

    @Test void currentHiddenCardAndAceDoNotAffectHardDecisionEvenAfterAnotherSeatAnswers() {
        HighCardEngine normal = guarded(), ace = guarded();
        assertTrue(normal.applyMove(MoveCommand.action(1), 2));
        assertTrue(ace.applyMove(MoveCommand.withTarget(100, 1, 10), 2));
        HighCardAI ai = new HighCardAI(new Random(1));
        MoveCommand a = ai.decide(normal, 1, 6), b = ai.decide(ace, 1, 6);
        assertEquals(a.getAction(), b.getAction()); assertEquals(a.getTargetIndex(), b.getTargetIndex());
        assertTrue(normal.applyMove(a, 1)); assertTrue(ace.applyMove(b, 1));
    }

    @Test void neverActsForInvalidDepartedFinishedOrWrongGameSeats() {
        HighCardEngine engine = game(3); HighCardAI ai = new HighCardAI();
        assertNull(ai.decide(null, 1, 6)); assertNull(ai.decide(new UnoBattleEngine(), 1, 6));
        assertNull(ai.decide(engine, 0, 6)); assertEquals(-1, ai.chooseAction(engine, 99, 6));
        assertTrue(engine.forfeit(2)); assertNull(ai.decide(engine, 2, 6));
        assertTrue(engine.forfeit(3)); assertNull(ai.decide(engine, 1, 6));
    }

    @Test void hardUsesAlreadyRevealedCardsToAvoidOverpayingAWinningFinalCard() {
        HighCardEngine engine = game(2); HighCardAI ai = new HighCardAI();
        for (int round = 1; round <= 4; round++) {
            assertTrue(engine.applyMove(MoveCommand.action(round), 1));
            assertTrue(engine.applyMove(round == 1 ? MoveCommand.withTarget(100, 1, 10) : MoveCommand.action(11 - round), 2));
        }
        // 对手王牌已用、10/9/8/7已揭晓：最小余牌5翻倍已能覆盖其全部未知牌。
        MoveCommand choice = ai.decide(engine, 1, 6);
        assertEquals(100, choice.getAction()); assertEquals(5, choice.getTargetIndex());
        assertTrue(engine.applyMove(choice, 1));
    }

    private static HighCardEngine game(int seats) { HighCardEngine e = new HighCardEngine(); e.configurePlayers(seats); e.reset(); return e; }
    private static HighCardEngine guarded() {
        HighCardEngine e = new HighCardEngine() {
            @Override public Object getViewState(int side) { assertEquals(1, side, "AI只能读取本方视角"); return super.getViewState(side); }
            @Override public List<int[]> getMoveHistory() { throw new AssertionError("原始历史含未揭晓暗选，不可供AI读取"); }
        };
        e.configurePlayers(2); e.reset(); return e;
    }
}
