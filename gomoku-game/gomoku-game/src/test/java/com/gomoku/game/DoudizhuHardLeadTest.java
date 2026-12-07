package com.gomoku.game;

import com.google.gson.Gson;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/** Legal rank-limited positions for hard-only free leads against a one-card opponent. */
class DoudizhuHardLeadTest {
    @Test void hardLandlordDeniesNextFarmersImmediateSingleFinishInEverySeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            DoudizhuEngine game = position(landlord, landlord, List.of(3, 5, 5, 12),
                    next(landlord), List.of(10), List.of(4, 8));
            play(game, 6, List.of(5, 5));
            assertEquals(next(landlord), game.getCurrentTurn());
            assertFalse(game.canPlay(game.getCurrentTurn(), List.of(0)));
        }
    }

    @Test void hardLandlordAlsoDeniesFarmerActingAfterTheNextSeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            DoudizhuEngine game = position(landlord, landlord, List.of(3, 5, 5, 12),
                    next(next(landlord)), List.of(10), List.of(4, 8));
            play(game, 6, List.of(5, 5));
            assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), next(landlord)));
            assertEquals(next(next(landlord)), game.getCurrentTurn());
            assertFalse(game.canPlay(game.getCurrentTurn(), List.of(0)));
        }
    }

    @Test void hardFarmerDeniesOneCardLandlordInBothRelativeSeats() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int farmer : List.of(next(landlord), next(next(landlord)))) {
                DoudizhuEngine game = position(farmer, landlord, List.of(3, 5, 5, 12),
                        landlord, List.of(14), List.of(4, 8));
                play(game, 6, List.of(5, 5));
                if (game.getCurrentTurn() != landlord) {
                    assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), game.getCurrentTurn()));
                }
                assertEquals(landlord, game.getCurrentTurn());
                assertFalse(game.canPlay(landlord, List.of(0)));
            }
        }
    }

    @Test void simpleAndMediumKeepTheirExistingFreeLeadAndCanBeOvertakenByTheFixtureSingle() {
        for (int difficulty : new int[]{2, 4}) {
            DoudizhuEngine game = threatenedLandlord(List.of(3, 5, 5, 12));
            play(game, difficulty, List.of(3));
            assertTrue(game.playByIndices(2, List.of(0)));
            assertTrue(game.isOver());
            assertEquals(List.of(2, 3), game.getWinningSides());
        }
    }

    @Test void highOrdinaryPairTakesPriorityOverLowSingleForHardDifficulty() {
        play(threatenedLandlord(List.of(3, 14, 14, 16)), 6, List.of(14, 14));
    }

    @Test void teammateWithOneCardDoesNotTriggerDefensiveFreeLead() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            int actor = next(landlord), teammate = next(actor);
            DoudizhuEngine game = position(actor, landlord, List.of(3, 5, 5, 12),
                    teammate, List.of(10), List.of(4, 8));
            play(game, 6, List.of(3));
        }
    }

    @Test void opponentsWithMoreThanOneCardKeepTheExistingFreeLead() {
        DoudizhuEngine game = position(1, 1, List.of(3, 5, 5, 12), 2, List.of(10, 13), List.of(4, 8));
        play(game, 6, List.of(3));
    }

    @Test void allSingletonsLeadTheHighestButAnUnknownHigherCardCanStillWin() {
        DoudizhuEngine game = position(1, 1, List.of(3, 8, 12), 2, List.of(14), List.of(4, 9));
        play(game, 6, List.of(12));
        assertTrue(game.playByIndices(2, List.of(0)), "最高自有单张不保证压住未知的敌方大牌");
        assertTrue(game.isOver());
    }

    @Test void ordinaryPairIsPreferredWithoutSpendingTheRocket() {
        DoudizhuEngine game = threatenedLandlord(List.of(3, 5, 5, 16, 17));
        play(game, 6, List.of(5, 5));
        assertEquals(List.of(3, 16, 17), game.getHand(1));
        assertEquals(2, game.getMultiplier());
    }

    @Test void withoutOrdinaryMultiCardPlayTheHighestJokerIsLedInsteadOfRocket() {
        DoudizhuEngine game = threatenedLandlord(List.of(3, 16, 17));
        play(game, 6, List.of(17));
        assertEquals(List.of(3, 16), game.getHand(1));
        assertEquals(2, game.getMultiplier());
    }

    @Test void legalWholeHandWinStillTakesPriorityForEveryDifficulty() {
        for (List<Integer> hand : List.of(List.of(3), List.of(5, 5), List.of(3, 4, 5, 6, 7), List.of(16, 17))) {
            for (int difficulty : new int[]{2, 4, 6}) {
                DoudizhuEngine game = threatenedLandlord(hand);
                play(game, difficulty, hand);
                assertTrue(game.isOver());
                assertEquals(List.of(1), game.getWinningSides());
            }
        }
    }

    @Test void respondingToAnExistingSingleRetainsTheExistingChoice() {
        DoudizhuEngine game = position(1, 1, List.of(7, 9, 12), 3, List.of(6, 14), List.of(4, 8));
        game.setBiddingForTest(3, 2, 1);
        assertTrue(game.playByIndices(3, List.of(0)));
        assertEquals(1, game.getHandCount(3));
        play(game, 6, List.of(7));
    }

    @Test void privateOpponentRanksDoNotChangeTheDecisionOrGetRead() {
        for (int rank : new int[]{4, 14, 17}) {
            GuardedEngine game = new GuardedEngine();
            prepare(game, 1, 1, List.of(3, 5, 5, 12), 2, List.of(rank), List.of(6, 8));
            game.protectedSide = 1;
            List<Integer> indices;
            try { indices = choose(game, 6); }
            finally { game.protectedSide = 0; }
            assertEquals(List.of(5, 5), cardsAt(game, indices));
        }
    }

    @Test void humanHintRemainsMediumAndBothDecisionsLeaveThePositionUnchanged() {
        DoudizhuEngine game = threatenedLandlord(List.of(3, 5, 5, 12));
        Gson json = new Gson();
        String before = json.toJson(game.getViewState(0));
        List<List<Integer>> hands = List.of(game.getHand(1), game.getHand(2), game.getHand(3));
        Map<?, ?> view = (Map<?, ?>) game.getViewState(1);
        assertEquals(List.of(3), cardsAt(game, (List<?>) view.get("hintIndices")));
        assertEquals(false, view.get("hintPass"));
        assertEquals(List.of(5, 5), cardsAt(game, choose(game, 6)));
        assertEquals(before, json.toJson(game.getViewState(0)));
        assertEquals(hands, List.of(game.getHand(1), game.getHand(2), game.getHand(3)));
        assertEquals(0, game.getMoveSeq());
        assertTrue(game.getMoveHistory().isEmpty());
    }

    private static DoudizhuEngine threatenedLandlord(List<Integer> hand) {
        return position(1, 1, hand, 2, List.of(10), List.of(4, 8));
    }

    private static DoudizhuEngine position(int actor, int landlord, List<Integer> hand,
                                          int other, List<Integer> otherHand, List<Integer> thirdHand) {
        DoudizhuEngine game = new DoudizhuEngine(new Random(159));
        prepare(game, actor, landlord, hand, other, otherHand, thirdHand);
        return game;
    }

    private static void prepare(DoudizhuEngine game, int actor, int landlord, List<Integer> hand,
                                int other, List<Integer> otherHand, List<Integer> thirdHand) {
        game.setBiddingForTest(actor, 2, landlord);
        game.setHandForTest(actor, hand);
        game.setHandForTest(other, otherHand);
        game.setHandForTest(6 - actor - other, thirdHand);
        int[] known = new int[18];
        for (List<Integer> cards : List.of(hand, otherHand, thirdHand)) {
            for (int rank : cards) {
                assertTrue(rank >= 3 && rank <= 17);
                assertTrue(++known[rank] <= (rank < 16 ? 4 : 1), "固定局面不能重复一副牌之外的牌张");
            }
        }
    }

    private static List<Integer> choose(DoudizhuEngine game, int difficulty) {
        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, game.getCurrentTurn(), difficulty);
        List<Integer> indices = DoudizhuAI.pendingIndices();
        assertNotNull(command);
        assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction());
        assertTrue(DoudizhuAI.pendingIndices().isEmpty());
        assertEquals(indices.size(), indices.stream().distinct().count());
        assertTrue(game.canPlay(game.getCurrentTurn(), indices));
        return indices;
    }

    private static void play(DoudizhuEngine game, int difficulty, List<Integer> expected) {
        List<Integer> indices = choose(game, difficulty);
        assertEquals(expected, cardsAt(game, indices));
        assertTrue(game.playByIndices(game.getCurrentTurn(), indices));
    }

    private static List<Integer> cardsAt(DoudizhuEngine game, List<?> indices) {
        List<Integer> hand = game.getHand(game.getCurrentTurn());
        List<Integer> cards = new ArrayList<>();
        for (Object index : indices) cards.add(hand.get((Integer) index));
        return cards;
    }

    private static int next(int side) { return side % 3 + 1; }

    private static final class GuardedEngine extends DoudizhuEngine {
        int protectedSide;
        GuardedEngine() { super(new Random(159)); }
        @Override public List<Integer> getHand(int side) {
            if (protectedSide != 0) assertEquals(protectedSide, side, "不得读取敌方或队友私牌");
            return super.getHand(side);
        }
        @Override public Object getViewState(int side) {
            if (protectedSide != 0) assertEquals(protectedSide, side, "不得读取敌方或队友私有视图");
            return super.getViewState(side);
        }
        @Override public List<Integer> getBottom() {
            if (protectedSide != 0) assertFalse(isBidding(), "不得读取尚未公开的底牌");
            return super.getBottom();
        }
    }
}
