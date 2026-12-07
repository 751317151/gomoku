package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class DoudizhuAITest {

    @Test void normalAndHardDifficultyKeepPairsTriplesAndBombsWhenNearbySingletonCanBeat() {
        for (List<Integer> hand : List.of(List.of(7, 7, 8), List.of(7, 7, 7, 8), List.of(7, 7, 7, 7, 8))) {
            DoudizhuEngine game = singleOnTableGame(hand);

            Map<?, ?> view = (Map<?, ?>) game.getViewState(2);
            List<?> hint = (List<?>) view.get("hintIndices");

            assertEquals(List.of(8), cardsAt(game.getHand(2), hint),
                    "点数接近时提示应使用独张，保留已有对子、三张组或炸弹");
            for (int difficulty : new int[] {4, 6}) {
                MoveCommand command = DoudizhuAI.INSTANCE.decide(game, 2, difficulty);
                List<Integer> chosenIndices = DoudizhuAI.pendingIndices();
                assertNotNull(command);
                assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction());
                assertEquals(List.of(8), cardsAt(game.getHand(2), chosenIndices),
                        "中等和困难档应使用保留成组牌的评分");
            }
        }
    }

    @Test void lowerDifficultyKeepsItsCurrentLowestCardChoice() {
        DoudizhuEngine game = singleOnTableGame(List.of(7, 7, 8));

        MoveCommand command = DoudizhuAI.INSTANCE.decide(game, 2, 2);
        List<Integer> chosenIndices = DoudizhuAI.pendingIndices();

        assertNotNull(command);
        assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction());
        assertEquals(List.of(7), cardsAt(game.getHand(2), chosenIndices),
                "简单档应保留原先选择最小单牌的启发式");
    }

    @Test void answersWithBarePlane() {
        assertResponds(List.of(3, 3, 3, 4, 4, 4),
                List.of(4, 4, 4, 5, 5, 5, 7, 8), DoudizhuRules.Kind.PLANE);
    }

    @Test void answersWithPlaneAndSingleWings() {
        assertResponds(List.of(3, 3, 3, 4, 4, 4, 6, 7),
                List.of(4, 4, 4, 5, 5, 5, 7, 8, 9), DoudizhuRules.Kind.PLANE_WITH_SINGLE);
    }

    @Test void answersWithPlaneAndPairWings() {
        assertResponds(List.of(3, 3, 3, 4, 4, 4, 6, 6, 7, 7),
                List.of(4, 4, 4, 5, 5, 5, 8, 8, 9, 9, 10), DoudizhuRules.Kind.PLANE_WITH_PAIR);
    }

    @Test void answersTripleWithPairUsingTwosAsThePairKicker() {
        assertResponds(List.of(3, 3, 3, 6, 6),
                List.of(4, 4, 4, 15, 15, 17), DoudizhuRules.Kind.TRIPLE_WITH_PAIR);
    }

    @Test void allowsTwosAndJokersAsSingleKickers() {
        assertResponds(List.of(3, 3, 3, 6),
                List.of(4, 4, 4, 15, 17), DoudizhuRules.Kind.TRIPLE_WITH_SINGLE);
    }

    @Test void answersWithFourAndTwoSingleWings() {
        assertResponds(List.of(3, 3, 3, 3, 6, 7),
                List.of(4, 4, 4, 4, 9, 10, 11), DoudizhuRules.Kind.FOUR_WITH_TWO_SINGLES);
    }

    @Test void answersWithFourAndTwoPairWings() {
        assertResponds(List.of(3, 3, 3, 3, 6, 6, 7, 7),
                List.of(4, 4, 4, 4, 9, 9, 10, 10, 11), DoudizhuRules.Kind.FOUR_WITH_TWO_PAIRS);
    }

    @Test void findsLongerStraightThanTheMinimumLength() {
        assertResponds(List.of(3, 4, 5, 6, 7, 8),
                List.of(4, 5, 6, 7, 8, 9, 10), DoudizhuRules.Kind.STRAIGHT);
    }

    @Test void findsLongerConsecutivePairRunThanTheMinimumLength() {
        assertResponds(List.of(3, 3, 4, 4, 5, 5, 6, 6),
                List.of(4, 4, 5, 5, 6, 6, 7, 7, 8), DoudizhuRules.Kind.STRAIGHT_PAIR);
    }

    @Test void avoidsUsingTheFourthBombCardAsTheOnlyTripleKicker() {
        assertResponds(List.of(3, 3, 3, 6),
                List.of(4, 4, 4, 4, 7, 8), DoudizhuRules.Kind.TRIPLE_WITH_SINGLE);
    }

    private static void assertResponds(List<Integer> tableCards, List<Integer> responderHand, DoudizhuRules.Kind expectedKind) {
        DoudizhuEngine game = new DoudizhuEngine(new Random(17));
        game.configurePlayers(3);
        game.reset();
        game.setBiddingForTest(1, 2, 1);

        List<Integer> landlordHand = new ArrayList<>(tableCards);
        landlordHand.add(17);
        game.setHandForTest(1, landlordHand);
        game.setHandForTest(2, responderHand);
        assertTrue(game.playByIndices(1, indicesFor(game.getHand(1), tableCards)), "地主应能领出测试牌型");
        assertEquals(2, game.getCurrentTurn());

        Map<?, ?> view = (Map<?, ?>) game.getViewState(2);
        List<?> suggested = (List<?>) view.get("hintIndices");
        assertNotNull(suggested);
        assertFalse(suggested.isEmpty(), "当前玩家应获得合法压牌提示，不应被要求直接过牌");
        List<Integer> indices = new ArrayList<>();
        for (Object index : suggested) indices.add((Integer) index);
        assertTrue(game.canPlay(2, indices), "AI 建议必须是当前局面下的合法牌");
        List<Integer> chosenCards = new ArrayList<>();
        for (int index : indices) chosenCards.add(game.getHand(2).get(index));
        DoudizhuRules.Combo combo = DoudizhuRules.parse(chosenCards);
        assertNotNull(combo);
        assertEquals(expectedKind, combo.kind);
        assertTrue(DoudizhuRules.beats(combo, game.getLastCombo()));
    }

    private static DoudizhuEngine singleOnTableGame(List<Integer> responderHand) {
        DoudizhuEngine game = new DoudizhuEngine(new Random(23));
        game.configurePlayers(3);
        game.reset();
        game.setBiddingForTest(1, 2, 1);
        game.setHandForTest(1, List.of(4, 17));
        game.setHandForTest(2, responderHand);
        assertTrue(game.playByIndices(1, List.of(0)), "地主应能领出测试单张");
        assertEquals(2, game.getCurrentTurn());
        return game;
    }

    private static List<Integer> cardsAt(List<Integer> hand, List<?> rawIndices) {
        List<Integer> cards = new ArrayList<>();
        for (Object rawIndex : rawIndices) cards.add(hand.get((Integer) rawIndex));
        return cards;
    }

    private static List<Integer> indicesFor(List<Integer> hand, List<Integer> cards) {
        boolean[] used = new boolean[hand.size()];
        List<Integer> result = new ArrayList<>();
        for (int card : cards) {
            boolean found = false;
            for (int i = 0; i < hand.size(); i++) {
                if (!used[i] && hand.get(i) == card) {
                    used[i] = true;
                    result.add(i);
                    found = true;
                    break;
                }
            }
            assertTrue(found, "测试庄家手牌应包含桌面牌 " + card);
        }
        return result;
    }
}
