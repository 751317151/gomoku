package com.gomoku.game;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;

class BlackjackAITest {
    @Test void softSeventeenHitsButHardSeventeenStands() {
        assertAction(0, game(1, 6, 10, 8), 8);
        assertAction(1, game(10, 7, 10, 8), 8);
    }
    @Test void softEighteenRespondsToDealerUpcard() {
        assertAction(0, game(1, 7, 9, 8), 8);
        assertAction(0, game(1, 7, 1, 8), 8);
        assertAction(1, game(1, 7, 8, 8), 8);
        assertAction(1, game(1, 8, 1, 8), 8);
    }
    @Test void hardTwelveStandsOnlyAgainstFourFiveSix() {
        for (int up = 1; up <= 10; up++) assertAction(up >= 4 && up <= 6 ? 1 : 0, game(10, 2, up, 8), 8);
    }
    @Test void hardThirteenThroughSixteenRespondToDealerWeakUpcard() {
        for (int rank = 3; rank <= 6; rank++) {
            assertAction(1, game(10, rank, 6, 8), 8);
            assertAction(0, game(10, rank, 7, 8), 8);
        }
    }
    @Test void cannotActForWaitingStoodInvalidOrFinishedSeat() {
        BlackjackEngine e = game(10, 7, 10, 8);
        for (int side : new int[]{0, 2, 8}) {
            assertNull(BlackjackAI.INSTANCE.decide(e, side, 8));
            assertFalse(BlackjackAI.INSTANCE.shouldEndTurn(e, side, 8));
        }
        e.endTurn(1);
        assertNull(BlackjackAI.INSTANCE.decide(e, 1, 8));
        assertFalse(BlackjackAI.INSTANCE.shouldEndTurn(e, 1, 8));
        e.endTurn(2); assertNull(BlackjackAI.INSTANCE.decide(e, 2, 8));
    }
    @Test void policyDoesNotReadHiddenDealerCardOtherHandsViewOrHistory() {
        for (int hole = 1; hole <= 13; hole++) {
            BlackjackEngine e = new BlackjackEngine() {
                @Override public int getDealerTotal() { throw new AssertionError("hole card"); }
                @Override public int getTotal(int side) { assertEquals(1, side); return super.getTotal(side); }
                @Override public Object getViewState(int side) { throw new AssertionError("view"); }
                @Override public List<int[]> getMoveHistory() { throw new AssertionError("history"); }
            };
            e.setDeckForTest(cards(1, 7, 10, 8, 9, hole));
            assertAction(0, e, 8);
        }
    }
    @Test void everyDifficultyRespectsSoftSafetyAndHardNineteen() {
        for (int difficulty = 1; difficulty <= 10; difficulty++) {
            assertAction(0, game(1, 5, 10, 8), difficulty);
            assertAction(1, game(10, 9, 10, 8), difficulty);
        }
    }
    private static BlackjackEngine game(int first, int second, int up, int hole) {
        BlackjackEngine e = new BlackjackEngine(); e.setDeckForTest(cards(first, second, 10, 8, up, hole)); return e;
    }
    private static List<Integer> cards(int... ranks) { return IntStream.of(ranks).map(r -> r - 1).boxed().collect(Collectors.toList()); }
    private static void assertAction(int action, BlackjackEngine e, int difficulty) {
        assertEquals(action, BlackjackAI.INSTANCE.decide(e, 1, difficulty).getAction());
        assertEquals(action == 1, BlackjackAI.INSTANCE.shouldEndTurn(e, 1, difficulty));
    }
}
