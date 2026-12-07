package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

/** Legal fixed hands for the public-information, four-card landlord bomb threat. */
class DoudizhuBombDefenceTest {

    @Test void rocketBlocksAFourCardLandlordAfterATeammateSingleInEverySeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = response(landlord, false, List.of(6),
                        List.of(9, 16, 17), List.of(7, 7, 7, 7));
                play(game, difficulty, List.of(16, 17));
                assertEquals(landlord, game.getCurrentTurn());
                assertFalse(game.canPlay(landlord, all(4)));
                assertEquals(4, game.getHandCount(landlord));
            }
        }
    }

    @Test void bombDefenceTakesPriorityOverAnOrdinaryFourCardResponse() {
        for (int difficulty : new int[] {4, 6}) {
            DoudizhuEngine game = response(1, false, List.of(3, 3, 3, 4),
                    List.of(9, 9, 9, 9, 12), List.of(7, 7, 7, 7));
            play(game, difficulty, List.of(9, 9, 9, 9));
            assertFalse(game.canPlay(1, all(4)), "不能用普通三带一给整手炸弹放行");
        }
    }

    @Test void rocketTakesPriorityOverABombThatCouldBeOvertaken() {
        DoudizhuEngine game = response(1, false, List.of(6, 6, 6, 6),
                List.of(9, 9, 9, 9, 12, 16, 17), List.of(11, 11, 11, 11));
        play(game, 6, List.of(16, 17));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void strongestAvailableBombIsUsedWhenNoRocketExists() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(8, 8, 8, 8, 12, 12, 12, 12, 14), List.of(10, 10, 10, 10));
        play(game, 6, List.of(12, 12, 12, 12));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void anyBombCanBeatAKingSingleEvenWhenItsRankIsLower() {
        List<Integer> hand = new ArrayList<>(List.of(4, 4, 4, 4));
        hand.addAll(IntStream.rangeClosed(5, 15).boxed().collect(Collectors.toList()));
        DoudizhuEngine game = response(1, false, List.of(17), hand, List.of(3, 3, 3, 3));
        play(game, 4, List.of(4, 4, 4, 4));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void anUnknownHigherLandlordBombCanStillWinAgainstTheHeuristic() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(9, 9, 9, 9, 12), List.of(14, 14, 14, 14));
        play(game, 6, List.of(9, 9, 9, 9));
        assertTrue(game.playByIndices(1, all(4)), "最高可用炸弹不是对未知私牌的必胜保证");
        assertTrue(game.isOver());
        assertEquals(List.of(1), game.getWinningSides());
    }

    @Test void samePublicCountsProduceTheSameDefenceWithoutReadingOtherHands() {
        for (int hiddenRank : new int[] {7, 14}) {
            DoudizhuEngine game = response(new OwnHandOnlyEngine(3), 1, false, List.of(6),
                    List.of(9, 9, 9, 9, 12), List.of(hiddenRank, hiddenRank, hiddenRank, hiddenRank));
            assertEquals(List.of(9, 9, 9, 9), cards(game, choose(game, 6)));
        }
    }

    @Test void teammateTopBombKeepsControlAgainstAFourCardLandlord() {
        DoudizhuEngine game = response(1, false, List.of(15, 15, 15, 15),
                List.of(9, 16, 17), List.of(7, 7, 7, 7));
        pass(game, 6);
    }

    @Test void ownTwoExcludesTheOnlyBombAboveATeammateAceBomb() {
        DoudizhuEngine game = response(1, false, List.of(14, 14, 14, 14),
                List.of(9, 15, 16, 17), List.of(7, 7, 7, 7));
        pass(game, 4);
    }

    @Test void allHigherBombRanksCanBeExcludedUsingOwnCards() {
        DoudizhuEngine game = response(1, false, List.of(13, 13, 13, 13),
                List.of(9, 14, 15, 16, 17), List.of(7, 7, 7, 7));
        pass(game, 6);
    }

    @Test void ownTwoDoesNotExcludeAnUnseenAceBombAboveATeammateKingBomb() {
        DoudizhuEngine game = response(1, false, List.of(13, 13, 13, 13),
                List.of(15, 16, 17), List.of(14, 14, 14, 14));
        play(game, 6, List.of(16, 17));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void currentPublicTableCardsAlsoExcludeAnImpossibleBomb() {
        List<Integer> hand = IntStream.rangeClosed(4, 15).boxed().collect(Collectors.toCollection(ArrayList::new));
        hand.addAll(List.of(16, 17));
        DoudizhuEngine game = response(1, false, List.of(3), hand, List.of(4, 5, 7, 8));
        pass(game, 6);
    }

    @Test void teammateRocketAlwaysKeepsControl() {
        DoudizhuEngine game = response(1, false, List.of(16, 17),
                List.of(8, 8, 8, 8, 12), List.of(7, 7, 7, 7));
        pass(game, 6);
    }

    @Test void excludingBombsDoesNotExcludeAnOrdinarySameSizeFinish() {
        List<Integer> hand = IntStream.rangeClosed(5, 17).boxed().collect(Collectors.toList());
        DoudizhuEngine game = response(1, false, List.of(3, 3, 3, 4),
                hand, List.of(9, 9, 9, 12));
        play(game, 6, List.of(16, 17));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void landlordWhoAlreadyPassedDoesNotTriggerBombDefenceInAnySeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = response(landlord, true, List.of(6),
                        List.of(9, 9, 9, 9, 12, 16, 17), List.of(7, 7, 7, 7));
                pass(game, difficulty);
            }
        }
    }

    @Test void simpleDifficultyKeepsItsOrdinarySingleResponse() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(9, 16, 17), List.of(7, 7, 7, 7));
        play(game, 2, List.of(9));
    }

    @Test void ordinarySingleCannotStopAFourCardBombWhenNoCounterBombExists() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(9, 12, 14), List.of(7, 7, 7, 7));
        pass(game, 6);
    }

    @Test void noLegalCounterBombStillPassesAgainstATeammateBomb() {
        DoudizhuEngine game = response(1, false, List.of(10, 10, 10, 10),
                List.of(7, 7, 7, 7, 12), List.of(13, 13, 13, 13));
        pass(game, 6);
    }

    @Test void ordinarySameSizeDefenceRemainsAvailableWithoutACounterBomb() {
        DoudizhuEngine game = response(1, false, List.of(3, 3, 3, 4),
                List.of(5, 5, 5, 7, 9), List.of(14, 14, 14, 14));
        play(game, 6, List.of(5, 5, 5, 7));
    }

    @Test void landlordRocketIsAnExplicitUnstoppableBoundaryRatherThanADuplicateJokerFixture() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(9, 9, 9, 9, 12), List.of(16, 17));
        pass(game, 6);
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), game.getCurrentTurn()));
        assertTrue(game.playByIndices(1, all(2)));
        assertTrue(game.isOver());
        assertEquals(List.of(1), game.getWinningSides());
    }

    @Test void immediateWholeHandVictoryStillPrecedesAllCooperationAndDefence() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (List<Integer> hand : List.of(List.of(16, 17), List.of(9, 9, 9, 9))) {
                DoudizhuEngine game = response(landlord, false, List.of(6), hand, List.of(7, 7, 7, 7));
                play(game, 6, hand);
                assertTrue(game.isOver());
                assertFalse(game.getWinningSides().contains(landlord));
                assertEquals(2, game.getWinningSides().size());
            }
        }
    }

    @Test void hintSharesBombDefenceWithoutMutatingStateOrLeakingToOtherViews() {
        DoudizhuEngine game = response(1, false, List.of(6),
                List.of(9, 16, 17), List.of(7, 7, 7, 7));
        int side = game.getCurrentTurn(), sequence = game.getMoveSeq(), multiplier = game.getMultiplier();
        List<List<Integer>> hands = List.of(game.getHand(1), game.getHand(2), game.getHand(3));
        String observer = game.getViewState(0).toString();
        String history = Arrays.deepToString(game.getMoveHistory().toArray());
        Map<?, ?> view = (Map<?, ?>) game.getViewState(side);
        List<Integer> hint = ((List<?>) view.get("hintIndices")).stream().map(x -> (Integer) x)
                .collect(Collectors.toList());
        assertEquals(List.of(16, 17), cards(game, hint));
        assertEquals(false, view.get("hintPass"));
        assertTrue(DoudizhuAI.pendingIndices().isEmpty());
        assertEquals(hands, List.of(game.getHand(1), game.getHand(2), game.getHand(3)));
        assertEquals(observer, game.getViewState(0).toString());
        assertEquals(history, Arrays.deepToString(game.getMoveHistory().toArray()));
        assertEquals(sequence, game.getMoveSeq());
        assertEquals(multiplier, game.getMultiplier());
        assertEquals(side, game.getCurrentTurn());
        for (int viewer = 0; viewer <= 3; viewer++) {
            if (viewer == side) continue;
            Map<?, ?> other = (Map<?, ?>) game.getViewState(viewer);
            assertEquals(List.of(), other.get("hintIndices"));
            assertEquals(false, other.get("hintPass"));
        }
    }

    @Test void aPreviouslyPlayedTwoExcludesTheOnlyBombAboveAnAceBombInEverySeat() {
        for (int landlord = 1; landlord <= 3; landlord++) {
            for (int difficulty : new int[] {4, 6}) {
                DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), landlord,
                        List.of(15), List.of(14, 14, 14, 14), List.of(9, 16, 17), List.of(7, 7, 7, 7));
                assertEquals(3, game.remainingByRank().get("2"));
                pass(game, difficulty);
            }
        }
    }

    @Test void anAceFromAnEarlierTrickAndALaterTwoTogetherExcludeAllHigherBombs() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(14, 15), List.of(13, 13, 13, 13), List.of(9, 16, 17), List.of(7, 7, 7, 7));
        assertEquals(3, game.remainingByRank().get("A"));
        assertEquals(3, game.remainingByRank().get("2"));
        pass(game, 6);
    }

    @Test void publicHistoryAndOwnCardsCanJointlyExcludeHigherBombs() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(15), List.of(13, 13, 13, 13), List.of(9, 14, 16, 17), List.of(7, 7, 7, 7));
        pass(game, 4);
    }

    @Test void aPreviouslyPlayedTwoDoesNotExcludeAnUnseenAceBomb() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(15), List.of(13, 13, 13, 13), List.of(9, 16, 17), List.of(14, 14, 14, 14));
        play(game, 6, List.of(16, 17));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void aLowCardFromHistoryCanExcludeTheLastCrossTypeBombRisk() {
        List<Integer> hand = new ArrayList<>(List.of(4, 4, 4, 4));
        hand.addAll(IntStream.rangeClosed(5, 16).boxed().collect(Collectors.toList()));
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(3), List.of(17), hand, List.of(5, 6, 7, 8));
        pass(game, 6);
    }

    @Test void biddingThreeAndPassMetadataDoNotExcludeAnUnseenThreeBomb() {
        DoudizhuEngine game = new DoudizhuEngine(new Random(157));
        assertTrue(game.applyMove(MoveCommand.action(3), 1));
        List<Integer> hand = new ArrayList<>(List.of(4, 4, 4, 4));
        hand.addAll(IntStream.rangeClosed(5, 16).boxed().collect(Collectors.toList()));
        historyResponse(game, 1, List.of(14, 15), List.of(17), hand, List.of(3, 3, 3, 3));
        assertEquals(4, game.remainingByRank().get("3"));
        play(game, 6, List.of(4, 4, 4, 4));
        assertFalse(game.canPlay(1, all(4)));
    }

    @Test void aTeammatesOlderPlayAlsoExcludesAnImpossibleHigherBomb() {
        DoudizhuEngine game = new DoudizhuEngine(new Random(157));
        game.setBiddingForTest(1, 2, 1);
        game.setHandForTest(1, List.of(7, 7, 7, 7, 13));
        game.setHandForTest(2, List.of(3, 4, 14, 14, 14, 14, 15));
        game.setHandForTest(3, List.of(9, 16, 17));
        assertTrue(game.playByIndices(1, List.of(4)));
        assertTrue(game.playByIndices(2, List.of(6)));
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), 3));
        assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), 1));
        assertTrue(game.playByIndices(2, List.of(2, 3, 4, 5)));
        pass(game, 6);
    }

    @Test void ownWholeHandVictoryStillPrecedesHistoryBasedPassing() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(15), List.of(14, 14, 14, 14), List.of(16, 17), List.of(7, 7, 7, 7));
        play(game, 6, List.of(16, 17));
        assertTrue(game.isOver());
        assertEquals(List.of(2, 3), game.getWinningSides());
    }

    @Test void historyBasedPassHintDoesNotMutateAnyGameState() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(14, 15), List.of(13, 13, 13, 13), List.of(9, 16, 17), List.of(7, 7, 7, 7));
        String history = Arrays.deepToString(game.getMoveHistory().toArray());
        String observer = game.getViewState(0).toString();
        List<List<Integer>> hands = List.of(game.getHand(1), game.getHand(2), game.getHand(3));
        int sequence = game.getMoveSeq(), multiplier = game.getMultiplier();
        Map<?, ?> view = (Map<?, ?>) game.getViewState(3);
        assertEquals(true, view.get("hintPass"));
        assertEquals(List.of(), view.get("hintIndices"));
        assertTrue(DoudizhuAI.pendingIndices().isEmpty());
        assertEquals(history, Arrays.deepToString(game.getMoveHistory().toArray()));
        assertEquals(observer, game.getViewState(0).toString());
        assertEquals(hands, List.of(game.getHand(1), game.getHand(2), game.getHand(3)));
        assertEquals(sequence, game.getMoveSeq());
        assertEquals(multiplier, game.getMultiplier());
        assertEquals(3, game.getCurrentTurn());
    }

    @Test void historyBasedDecisionIsIdenticalForDifferentHiddenHandsWithoutReadingThem() {
        for (int hiddenRank : new int[] {7, 8}) {
            DoudizhuEngine game = historyResponse(new OwnHandOnlyEngine(3), 1,
                    List.of(15), List.of(14, 14, 14, 14), List.of(9, 16, 17),
                    List.of(hiddenRank, hiddenRank, hiddenRank, hiddenRank));
            pass(game, 6);
        }
    }

    @Test void simpleDifficultyStillUsesItsOrdinaryBombResponseWithPublicHistory() {
        DoudizhuEngine game = historyResponse(new DoudizhuEngine(new Random(157)), 1,
                List.of(15), List.of(14, 14, 14, 14), List.of(9, 16, 17), List.of(7, 7, 7, 7));
        play(game, 2, List.of(16, 17));
    }

    private static DoudizhuEngine historyResponse(DoudizhuEngine game, int landlord,
            List<Integer> priorRanks, List<Integer> table, List<Integer> hand, List<Integer> landlordRest) {
        int teammate = landlord % 3 + 1, responder = teammate % 3 + 1;
        List<Integer> landlordHand = new ArrayList<>(landlordRest);
        landlordHand.addAll(priorRanks);
        landlordHand.sort(Integer::compareTo);
        int[] known = new int[18];
        for (List<Integer> cards : List.of(landlordHand, table, hand)) {
            for (int rank : cards) {
                assertTrue(rank >= 3 && rank <= 17);
                assertTrue(++known[rank] <= (rank < 16 ? 4 : 1), "历史与当前牌必须来自同一副牌");
            }
        }
        List<Integer> teammateHand = new ArrayList<>(table);
        for (int rank = 3; rank <= 15 && teammateHand.size() < table.size() + 2; rank++) {
            if (known[rank] < 4) { teammateHand.add(rank); known[rank]++; }
        }
        assertEquals(table.size() + 2, teammateHand.size());
        teammateHand.sort(Integer::compareTo);
        game.setBiddingForTest(landlord, 2, landlord);
        game.setHandForTest(landlord, landlordHand);
        game.setHandForTest(teammate, teammateHand);
        game.setHandForTest(responder, hand);
        for (int index = 0; index < priorRanks.size(); index++) {
            int rank = priorRanks.get(index);
            assertTrue(game.playByIndices(landlord, List.of(landlordHand.indexOf(rank))));
            landlordHand.remove(Integer.valueOf(rank));
            if (index + 1 < priorRanks.size()) {
                assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), teammate));
                assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), responder));
            }
        }
        List<Integer> indices = new ArrayList<>();
        for (int rank : table) {
            for (int index = 0; index < teammateHand.size(); index++) {
                if (teammateHand.get(index) == rank && !indices.contains(index)) { indices.add(index); break; }
            }
        }
        assertTrue(game.playByIndices(teammate, indices));
        assertEquals(responder, game.getCurrentTurn());
        assertEquals(4, game.getHandCount(landlord));
        return game;
    }

    private static List<Integer> choose(DoudizhuEngine game, int difficulty) {
        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, game.getCurrentTurn(), difficulty);
        List<Integer> indices = DoudizhuAI.pendingIndices();
        assertNotNull(command);
        assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction());
        assertTrue(game.canPlay(game.getCurrentTurn(), indices));
        return indices;
    }

    private static void play(DoudizhuEngine game, int difficulty, List<Integer> expected) {
        int side = game.getCurrentTurn();
        List<Integer> indices = choose(game, difficulty);
        assertEquals(expected, cards(game, indices));
        assertTrue(game.playByIndices(side, indices));
    }

    private static void pass(DoudizhuEngine game, int difficulty) {
        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, game.getCurrentTurn(), difficulty);
        assertNotNull(command);
        assertEquals(DoudizhuEngine.PASS_ACTION, command.getAction());
        assertTrue(DoudizhuAI.pendingIndices().isEmpty());
    }

    private static List<Integer> cards(DoudizhuEngine game, List<Integer> indices) {
        List<Integer> hand = game.getHand(game.getCurrentTurn());
        return indices.stream().map(hand::get).collect(Collectors.toList());
    }

    private static List<Integer> all(int count) {
        return IntStream.range(0, count).boxed().collect(Collectors.toList());
    }

    private static DoudizhuEngine response(int landlord, boolean passed, List<Integer> table,
                                          List<Integer> hand, List<Integer> landlordHand) {
        return response(new DoudizhuEngine(new Random(156)), landlord, passed, table, hand, landlordHand);
    }

    private static DoudizhuEngine response(DoudizhuEngine game, int landlord, boolean passed,
                                          List<Integer> table, List<Integer> hand, List<Integer> landlordHand) {
        int leader = (landlord + (passed ? 1 : 0)) % 3 + 1;
        int responder = passed ? landlord % 3 + 1 : (landlord + 1) % 3 + 1;
        List<Integer> leadHand = new ArrayList<>(table);
        int[] known = new int[18];
        for (List<Integer> cards : List.of(table, hand, landlordHand)) {
            for (int rank : cards) {
                assertTrue(rank >= 3 && rank <= 17);
                assertTrue(++known[rank] <= (rank < 16 ? 4 : 1), "固定牌局不得超出一副牌");
            }
        }
        // Keep two legal cards after the lead without duplicating any known four-of-a-kind or joker.
        for (int rank = 3; rank <= 15 && leadHand.size() < table.size() + 2; rank++) {
            if (known[rank] < 4) { leadHand.add(rank); known[rank]++; }
        }
        assertEquals(table.size() + 2, leadHand.size());
        game.setBiddingForTest(leader, 2, landlord);
        game.setHandForTest(leader, leadHand);
        game.setHandForTest(responder, hand);
        game.setHandForTest(landlord, landlordHand);
        leadHand.sort(Integer::compareTo);
        List<Integer> indices = new ArrayList<>();
        for (int rank : table) {
            for (int i = 0; i < leadHand.size(); i++) {
                if (leadHand.get(i) == rank && !indices.contains(i)) { indices.add(i); break; }
            }
        }
        assertTrue(game.playByIndices(leader, indices));
        if (passed) assertTrue(game.applyMove(MoveCommand.action(DoudizhuEngine.PASS_ACTION), landlord));
        assertEquals(responder, game.getCurrentTurn());
        return game;
    }

    private static final class OwnHandOnlyEngine extends DoudizhuEngine {
        private final int owner;
        OwnHandOnlyEngine(int owner) { super(new Random(156)); this.owner = owner; }
        @Override public List<Integer> getHand(int side) {
            assertEquals(owner, side, "电脑不得读取其他座位私牌");
            return super.getHand(side);
        }
    }
}
