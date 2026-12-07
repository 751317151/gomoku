package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/** Real repeated no-bid actions reach the production limit without injected history. */
class DoudizhuActionLimitTest {
    @Test
    void continuousNoBidDrawHasASafeSummaryAndDoesNotRevealTheBottom() {
        DoudizhuEngine game = new DoudizhuEngine(new Random(16001));
        for (int action = 0; !game.isOver() && action < 502; action++) {
            assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), game.getCurrentTurn()));
        }
        assertTrue(game.isOver());
        String summary = assertDoesNotThrow(game::getScoreSummary);
        assertTrue(summary.contains("平局"));
        assertFalse(summary.contains("底牌"), "Unrevealed bottom cards must stay out of the draw summary");
        assertTrue(game.isBidding());
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void biddingEndsOnTheFiveHundredthAcceptedAction() {
        DoudizhuEngine game = afterNoBids(499);
        assertFalse(game.isOver());
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), game.getCurrentTurn()));
        assertTrue(game.isOver(), "Accepted bidding actions count toward the same 500-action limit");
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void positiveBidAtTheLimitDoesNotRevealPreviouslyHiddenBottomCards() {
        DoudizhuEngine game = afterNoBids(499);
        assertTrue(game.applyMove(MoveCommand.action(3), game.getCurrentTurn()));
        assertTrue(game.isOver());
        assertTrue(game.isBidding(), "The limit is reached before awarding a landlord");
        assertEquals(0, game.getLandlord());
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void passingEndsOnTheFiveHundredthAcceptedAction() {
        DoudizhuEngine game = afterNoBids(495);
        assertTrue(game.applyMove(MoveCommand.action(1), 1));
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), 2));
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), 3));
        assertTrue(game.playByIndices(1, List.of(0)));
        assertEquals(499, game.getMoveSeq());
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), 2));
        assertTrue(game.isOver(), "PASS must not leave the room active after the action limit");
        assertArrayEquals(new int[]{2, DoudizhuEngine.PASS_ACTION, 0}, game.getMoveHistory().get(499));
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void nonWinningPlayAtTheLimitSettlesAsADraw() {
        DoudizhuEngine game = afterNoBids(498);
        assertTrue(game.applyMove(MoveCommand.action(3), 1));
        assertTrue(game.playByIndices(1, List.of(0)));
        assertEquals(19, game.getHandCount(1));
        assertTrue(game.isOver());
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void secondPassAtTheLimitClearsTheTrickAndStillEndsTheGame() {
        DoudizhuEngine game = afterNoBids(495);
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), 1));
        assertTrue(game.applyMove(MoveCommand.action(3), 2));
        assertTrue(game.playByIndices(2, List.of(0)));
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), 3));
        assertFalse(game.isOver());
        assertEquals(499, game.getMoveSeq());
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), 1));
        assertTrue(game.isOver());
        assertNull(game.getLastCombo());
        assertEquals(List.of(), game.getLastPlay());
        assertEquals(0, game.getLastPlaySide());
        assertDrawAndRejectsFurtherActions(game);
    }

    @Test
    void winningPlayAtTheLimitKeepsNormalWinPrecedence() {
        DoudizhuEngine game = afterNoBids(498);
        assertTrue(game.applyMove(MoveCommand.action(3), 1));
        // Isolate the winning-move boundary; this remaining hand is a test fixture, not a full deal history.
        game.setHandForTest(1, List.of(3));
        assertTrue(game.playByIndices(1, List.of(0)));
        assertTrue(game.isOver());
        assertEquals(500, game.getMoveSeq());
        assertEquals(1, game.getWinner());
        assertEquals(List.of(1), game.getWinningSides());
        assertTrue(game.getScoreSummary().contains("地主获胜"));
    }

    private static DoudizhuEngine afterNoBids(int count) {
        DoudizhuEngine game = new DoudizhuEngine(new Random(16001));
        for (int action = 0; action < count; action++) {
            assertFalse(game.isOver(), "Premature end at action " + action);
            assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), game.getCurrentTurn()));
            assertEquals(action + 1, game.getMoveSeq());
            assertEquals(action + 1, game.getMoveCount());
        }
        return game;
    }

    private static void assertDrawAndRejectsFurtherActions(DoudizhuEngine game) {
        assertEquals(500, game.getMoveCount());
        assertEquals(500, game.getMoveSeq());
        assertNull(game.getWinner());
        assertEquals(List.of(), game.getWinningSides());
        assertTrue(assertDoesNotThrow(game::getScoreSummary).contains("平局"));
        List<Object> views = new ArrayList<>();
        for (int viewer = 0; viewer <= 3; viewer++) {
            Map<?, ?> view = (Map<?, ?>) game.getViewState(viewer);
            assertEquals(game.isBidding() ? List.of() : game.getBottom(), view.get("bottom"));
            assertEquals(List.of(), view.get("hintIndices"));
            assertEquals(false, view.get("hintPass"));
            List<?> players = (List<?>) view.get("players");
            for (int side = 1; side <= 3; side++) {
                assertEquals(viewer == side, ((Map<?, ?>) players.get(side - 1)).containsKey("hand"));
                assertFalse(game.isAwaitingAction(side));
                assertFalse(game.isBidTurn(side), "A drawn bidding phase cannot offer another bid");
            }
            views.add(view);
        }
        for (int side = 1; side <= 3; side++) {
            assertFalse(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), side));
            assertFalse(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), side));
            assertFalse(game.playByIndices(side, List.of(0)));
        }
        assertEquals(500, game.getMoveSeq());
        for (int viewer = 0; viewer <= 3; viewer++) assertEquals(views.get(viewer), game.getViewState(viewer));
    }
}
