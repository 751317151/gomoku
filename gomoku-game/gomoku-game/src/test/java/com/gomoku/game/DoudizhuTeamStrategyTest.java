package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/** Fixed, public-information scenarios for farmer cooperation; no random win-rate claims. */
class DoudizhuTeamStrategyTest {

    @Test void normalAndHardFarmersPassInsteadOfOvertakingTheirTeammateInEverySeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = farmerResponse(landlord, false, List.of(6),
                        List.of(7, 9, 12), List.of(8, 10, 14));
                assertPass(game, difficulty);
            }
        }
    }

    @Test void simpleFarmerKeepsItsExistingLowestLegalResponse() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                List.of(7, 9, 12), List.of(8, 10, 14));
        assertPlay(game, 2, List.of(7));
    }

    @Test void teammateRetainsControlWhenLandlordHasAlreadyPassedEvenWithOneCardLeft() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = farmerResponse(landlord, true, List.of(6),
                        List.of(7, 9, 12), List.of(14));
                int leader = game.getLastPlaySide();
                MoveCommand pass = assertPass(game, difficulty);
                assertTrue(game.applyMove(pass, game.getCurrentTurn()));
                assertEquals(leader, game.getCurrentTurn());
                assertNull(game.getLastCombo(), "两家过牌后应由队友重新领出");
                assertEquals(0, game.getLastPlaySide());
                assertPlay(game, difficulty, List.of(difficulty >= 6 ? 13 : 11));
            }
        }
    }

    @Test void oneHandFinishTakesPriorityOverYieldingToTeammate() {
        for (int difficulty : new int[] {2, 4, 6}) {
            DoudizhuEngine game = farmerResponse(1, false, List.of(6, 6),
                    List.of(7, 7), List.of(8, 10, 14));
            int side = game.getCurrentTurn();
            List<Integer> indices = assertPlay(game, difficulty, List.of(7, 7));
            assertTrue(game.playByIndices(side, indices));
            assertTrue(game.isOver());
            assertEquals(List.of(2, 3), game.getWinningSides());
        }
    }

    @Test void oneHandFinishStillTakesPriorityWhenLandlordCouldFinishNext() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6), List.of(7), List.of(14));
        int side = game.getCurrentTurn();
        assertTrue(game.playByIndices(side, assertPlay(game, 6, List.of(7))));
        assertTrue(game.isOver());
        assertEquals(List.of(2, 3), game.getWinningSides());
    }

    @Test void farmerUsesHighestSingleToBlockLandlordWithOneCardActingNext() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = farmerResponse(landlord, false, List.of(6),
                        List.of(7, 9, 16), List.of(14));
                int farmer = game.getCurrentTurn();
                assertTrue(game.playByIndices(farmer, assertPlay(game, difficulty, List.of(16))));
                assertEquals(landlord, game.getCurrentTurn());
                assertFalse(game.canPlay(landlord, List.of(0)), "地主不能用已知测试单牌直接走完");
            }
        }
    }

    @Test void farmerUsesHighestPairWhenLandlordHasTwoCardsActingNext() {
        for (int difficulty : new int[] {4, 6}) {
            DoudizhuEngine game = farmerResponse(1, false, List.of(6, 6),
                    List.of(7, 7, 9, 9, 12), List.of(8, 8));
            assertPlay(game, difficulty, List.of(9, 9));
        }
    }

    @Test void immediateSameSizeThreatAlsoAppliesToLongerCombinations() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(3, 4, 5, 6, 7),
                List.of(4, 5, 6, 7, 8, 9, 12), List.of(5, 6, 7, 8, 9));
        assertPlay(game, 6, List.of(5, 6, 7, 8, 9));
    }

    @Test void immediateThreatMayBreakAGroupToUseTheHighestResponse() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                List.of(7, 8, 8), List.of(8));
        assertPlay(game, 4, List.of(8));
    }

    @Test void farmerDoesNotSpendBombOrRocketOverTeammateWithoutImmediateThreat() {
        for (List<Integer> hand : List.of(List.of(9, 9, 9, 9, 12), List.of(8, 16, 17))) {
            DoudizhuEngine game = farmerResponse(1, false, List.of(7, 7), hand, List.of(8, 10, 14));
            assertPass(game, 6);
        }
    }

    @Test void sameTypeDefenceKeepsBombWhenBlockingAnImmediateThreat() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                List.of(7, 9, 9, 9, 9, 16), List.of(14));
        assertPlay(game, 6, List.of(16));
    }

    @Test void bombCanDefendWhenNoSameTypeResponseExists() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(14),
                List.of(3, 9, 9, 9, 9), List.of(17));
        assertPlay(game, 6, List.of(9, 9, 9, 9));
    }

    @Test void farmerStillPassesWhenNoLegalDefenceExists() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(14),
                List.of(3, 5, 7), List.of(17));
        assertPass(game, 6);
        assertEquals(true, ((Map<?, ?>) game.getViewState(game.getCurrentTurn())).get("hintPass"));
    }

    @Test void farmersStillRespondToLandlordAndLandlordStillRespondsToFarmers() {
        DoudizhuEngine farmer = new DoudizhuEngine(new Random(31));
        farmer.setBiddingForTest(1, 2, 1);
        farmer.setHandForTest(1, List.of(6, 11));
        farmer.setHandForTest(2, List.of(7, 9, 12));
        assertTrue(farmer.playByIndices(1, List.of(0)));
        assertPlay(farmer, 6, List.of(7));

        DoudizhuEngine landlord = new DoudizhuEngine(new Random(31));
        landlord.setBiddingForTest(3, 2, 1);
        landlord.setHandForTest(3, List.of(6, 11));
        landlord.setHandForTest(1, List.of(7, 9, 12));
        assertTrue(landlord.playByIndices(3, List.of(0)));
        assertPlay(landlord, 6, List.of(7));
    }

    @Test void hintsShareCooperationAndDefenceWithoutChangingGameState() {
        for (List<Integer> landlordHand : List.of(List.of(14), List.of(8, 10, 14))) {
            DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                    List.of(7, 9, 16), landlordHand);
            int side = game.getCurrentTurn();
            List<List<Integer>> beforeHands = List.of(game.getHand(1), game.getHand(2), game.getHand(3));
            String beforeView = game.getViewState(0).toString();
            String beforeHistory = Arrays.deepToString(game.getMoveHistory().toArray());
            int beforeSeq = game.getMoveSeq();
            int beforeMultiplier = game.getMultiplier();
            Map<?, ?> view = (Map<?, ?>) game.getViewState(side);
            List<?> hint = (List<?>) view.get("hintIndices");
            assertEquals(landlordHand.size() == 1 ? List.of(16) : List.of(), cardsAt(game.getHand(side), hint));
            assertEquals(landlordHand.size() != 1, view.get("hintPass"));
            assertEquals(beforeHands, List.of(game.getHand(1), game.getHand(2), game.getHand(3)));
            assertEquals(beforeView, game.getViewState(0).toString());
            assertEquals(beforeHistory, Arrays.deepToString(game.getMoveHistory().toArray()));
            assertEquals(beforeSeq, game.getMoveSeq());
            assertEquals(beforeMultiplier, game.getMultiplier());
            assertEquals(side, game.getCurrentTurn());
            assertFalse(game.isOver());
            for (int viewer = 0; viewer <= 3; viewer++) {
                Map<?, ?> otherView = (Map<?, ?>) game.getViewState(viewer);
                if (viewer != side) {
                    assertEquals(List.of(), otherView.get("hintIndices"));
                    assertEquals(false, otherView.get("hintPass"));
                }
                for (Object rawPlayer : (List<?>) otherView.get("players")) {
                    Map<?, ?> player = (Map<?, ?>) rawPlayer;
                    assertEquals(player.get("side").equals(viewer), player.containsKey("hand"));
                }
            }
        }
    }

    @Test void decisionsUseOnlyOwnCardsAndPublicCountsRegardlessOfOtherHands() {
        for (List<Integer> hiddenLandlordHand : List.of(List.of(4), List.of(17))) {
            DoudizhuEngine game = farmerResponse(new OwnHandOnlyEngine(3), 1, false,
                    List.of(6), List.of(7, 9, 16), hiddenLandlordHand);
            assertPlay(game, 6, List.of(16));
        }
    }

    @Test void passDecisionDiscardsIndicesLeftByAnEarlierPlayDecision() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                List.of(7, 9, 12), List.of(8, 10, 14));
        DoudizhuAI.playCommand(List.of(2));
        assertPass(game, 6);
    }

    @Test void publicHandCountsHandleInvalidSeatsAndTrackAcceptedPlay() {
        DoudizhuEngine game = farmerResponse(1, false, List.of(6),
                List.of(7), List.of(8, 10, 14));
        assertEquals(0, game.getHandCount(0));
        assertEquals(0, game.getHandCount(-1));
        assertEquals(0, game.getHandCount(4));
        assertEquals(2, game.getHandCount(2));
        assertEquals(1, game.getHandCount(3));
        assertTrue(game.playByIndices(3, assertPlay(game, 4, List.of(7))));
        assertEquals(0, game.getHandCount(3));
        for (int viewer = 0; viewer <= 3; viewer++) {
            assertEquals(false, ((Map<?, ?>) game.getViewState(viewer)).get("hintPass"));
        }
    }

    @Test void biddingAndFreeLeadNeverRecommendPassing() {
        DoudizhuEngine game = new DoudizhuEngine(new Random(31));
        assertEquals(false, ((Map<?, ?>) game.getViewState(1)).get("hintPass"));
        game.setBiddingForTest(1, 2, 1);
        game.setHandForTest(1, List.of(7, 9, 12));
        Map<?, ?> view = (Map<?, ?>) game.getViewState(1);
        assertEquals(false, view.get("hintPass"));
        assertFalse(((List<?>) view.get("hintIndices")).isEmpty());
    }

    private static MoveCommand assertPass(DoudizhuEngine game, int difficulty) {
        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, game.getCurrentTurn(), difficulty);
        List<Integer> pending = DoudizhuAI.pendingIndices();
        assertNotNull(command);
        assertEquals(DoudizhuEngine.PASS_ACTION, command.getAction(), "应把牌权留给农民队友");
        assertTrue(pending.isEmpty(), "过牌不能残留另一决策的手牌下标");
        return command;
    }

    private static List<Integer> assertPlay(DoudizhuEngine game, int difficulty, List<Integer> expectedCards) {
        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, game.getCurrentTurn(), difficulty);
        List<Integer> indices = DoudizhuAI.pendingIndices();
        assertNotNull(command);
        assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction());
        assertEquals(expectedCards, cardsAt(game.getHand(game.getCurrentTurn()), indices));
        assertTrue(game.canPlay(game.getCurrentTurn(), indices));
        return indices;
    }

    private static List<Integer> cardsAt(List<Integer> hand, List<?> indices) {
        List<Integer> cards = new ArrayList<>();
        for (Object index : indices) cards.add(hand.get((Integer) index));
        return cards;
    }

    private static DoudizhuEngine farmerResponse(int landlord, boolean landlordPassed,
                                                List<Integer> table, List<Integer> hand, List<Integer> landlordHand) {
        return farmerResponse(new DoudizhuEngine(new Random(31)), landlord, landlordPassed, table, hand, landlordHand);
    }

    private static DoudizhuEngine farmerResponse(DoudizhuEngine game, int landlord, boolean landlordPassed,
                                                List<Integer> table, List<Integer> hand, List<Integer> landlordHand) {
        int leader = (landlord + (landlordPassed ? 1 : 0)) % 3 + 1;
        int responder = landlordPassed ? landlord % 3 + 1 : (landlord + 1) % 3 + 1;
        game.setBiddingForTest(leader, 2, landlord);
        List<Integer> leadHand = new ArrayList<>(table);
        leadHand.addAll(List.of(11, 13));
        game.setHandForTest(leader, leadHand);
        game.setHandForTest(responder, hand);
        game.setHandForTest(landlord, landlordHand);
        List<Integer> indices = new ArrayList<>();
        List<Integer> sortedHand = new ArrayList<>(leadHand);
        sortedHand.sort(Integer::compareTo);
        for (int rank : table) {
            for (int i = 0; i < sortedHand.size(); i++) {
                if (sortedHand.get(i) == rank && !indices.contains(i)) { indices.add(i); break; }
            }
        }
        assertTrue(game.playByIndices(leader, indices));
        if (landlordPassed) assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), landlord));
        assertEquals(responder, game.getCurrentTurn());
        return game;
    }

    private static final class OwnHandOnlyEngine extends DoudizhuEngine {
        private final int allowedSide;
        private OwnHandOnlyEngine(int allowedSide) { super(new Random(31)); this.allowedSide = allowedSide; }
        @Override public List<Integer> getHand(int side) {
            assertEquals(allowedSide, side, "AI 不得读取其他座位的私牌，张数须走公开计数入口");
            return super.getHand(side);
        }
    }
}
