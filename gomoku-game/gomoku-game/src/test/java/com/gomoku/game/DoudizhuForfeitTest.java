package com.gomoku.game;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/** Forfeits reached through real deals and bids, without injected hands or histories. */
class DoudizhuForfeitTest {
    static Stream<Arguments> biddingExits() {
        return Stream.of("initial", "one-bid", "two-bids", "one-redeal", "three-redeals")
                .flatMap(phase -> IntStream.rangeClosed(1, 3).mapToObj(side -> Arguments.of(phase, side)));
    }

    @ParameterizedTest(name = "{0}, exiting seat {1}")
    @MethodSource("biddingExits")
    void biddingExitLosesOnlyTheExitingSeatWithoutInventingTeamsOrRevealingBottom(String phase, int quitter) {
        DoudizhuEngine game = dealt(phase.hashCode() * 31L + quitter);
        prepareBidding(game, phase);
        int sequence = game.getMoveSeq();
        List<int[]> history = game.getMoveHistory();
        assertTrue(game.isBidding());
        assertEquals(0, game.getLandlord());

        assertTrue(game.forfeit(quitter));

        assertTrue(game.isOver());
        List<Integer> expected = IntStream.rangeClosed(1, 3).filter(side -> side != quitter)
                .boxed().collect(java.util.stream.Collectors.toList());
        assertEquals(expected, game.getWinningSides(), "The exiting seat must never receive a win");
        assertEquals(List.of(), game.getDrawingSides());
        assertFalse(game.isActive(quitter));
        assertEquals(0, game.getHandCount(quitter));
        assertEquals(sequence, game.getMoveSeq(), "A forfeit is not a bid or card play");
        assertHistoryEquals(history, game.getMoveHistory());
        String summary = game.getScoreSummary();
        assertTrue(summary.contains("叫分阶段退出"));
        assertTrue(summary.contains("其余两名玩家共同获胜"));
        for (String forbidden : List.of("地主", "农民", "底牌")) assertFalse(summary.contains(forbidden));
        assertPrivateBiddingViews(game, quitter);

        List<Integer> winningSides = new ArrayList<>(game.getWinningSides());
        winningSides.clear();
        assertEquals(expected, game.getWinningSides(), "Callers cannot mutate the result");
        for (int side = -1; side <= 4; side++) assertFalse(game.forfeit(side));
        assertFalse(game.applyMove(MoveCommand.action(3), game.getCurrentTurn()));
        assertFalse(game.applyMove(MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), game.getCurrentTurn()));
        assertFalse(game.playByIndices(game.getCurrentTurn(), List.of(0)));
        assertEquals(expected, game.getWinningSides());
        assertEquals(summary, game.getScoreSummary());
        assertEquals(sequence, game.getMoveSeq());
        assertHistoryEquals(history, game.getMoveHistory());
    }

    static Stream<Arguments> assignedExits() {
        return IntStream.rangeClosed(1, 3).boxed().flatMap(landlord ->
                IntStream.rangeClosed(1, 3).mapToObj(quitter -> Arguments.of(landlord, quitter)));
    }

    @ParameterizedTest(name = "landlord {0}, exiting seat {1}")
    @MethodSource("assignedExits")
    void assignedTeamsKeepTheirExistingForfeitRules(int landlord, int quitter) {
        DoudizhuEngine game = dealt(landlord * 100L + quitter);
        for (int side = 1; side < landlord; side++) bid(game, DoudizhuEngine.NO_BID_ACTION);
        bid(game, 3);
        assertFalse(game.isBidding());
        assertEquals(landlord, game.getLandlord());
        assertEquals(20, game.getHandCount(landlord));

        assertTrue(game.forfeit(quitter));

        List<Integer> expected = quitter == landlord
                ? IntStream.rangeClosed(1, 3).filter(side -> side != landlord).boxed()
                        .collect(java.util.stream.Collectors.toList()) : List.of(landlord);
        assertEquals(expected, game.getWinningSides());
        assertFalse(game.isActive(quitter));
        for (int side : expected) assertTrue(game.isActive(side));
        assertFalse(game.getScoreSummary().contains("叫分阶段"));
        assertTrue(game.getScoreSummary().contains(quitter == landlord ? "地主退出" : "地主获胜"));
        assertEquals(3, ((List<?>) view(game, 0).get("bottom")).size());
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 0, 4, Integer.MAX_VALUE})
    void invalidSeatCannotForfeitOrClaimParticipation(int side) {
        DoudizhuEngine game = dealt(91);
        assertFalse(game.isActive(side));
        assertFalse(game.forfeit(side));
        assertFalse(game.isOver());
        assertNull(game.getWinner());
        assertNull(game.getScoreSummary());
        assertEquals(List.of(), game.getWinningSides());
        assertEquals(0, game.getMoveCount());
        for (int legal = 1; legal <= 3; legal++) assertEquals(17, game.getHandCount(legal));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3})
    void resetClearsBiddingForfeitAndStartsAFreshDeal(int quitter) {
        DoudizhuEngine game = dealt(quitter);
        prepareBidding(game, "three-redeals");
        assertTrue(game.forfeit(quitter));
        game.reset();
        assertFalse(game.isOver());
        assertTrue(game.isBidding());
        assertNull(game.getWinner());
        assertNull(game.getScoreSummary());
        assertEquals(List.of(), game.getWinningSides());
        assertEquals(0, game.getLandlord());
        assertEquals(0, game.getHighestBid());
        assertEquals(1, game.getMultiplier());
        assertEquals(1, game.getCurrentTurn());
        assertEquals(0, game.getMoveSeq());
        assertEquals(0, game.getMoveCount());
        for (int side = 1; side <= 3; side++) {
            assertTrue(game.isActive(side));
            assertEquals(17, game.getHandCount(side));
        }
        bid(game, 3);
        assertEquals(1, game.getLandlord());
        assertFalse(game.isOver());
    }

    @Test
    void actionLimitDrawCannotBeReclassifiedByALateForfeit() {
        DoudizhuEngine game = dealt(500);
        for (int action = 0; action < 500; action++) bid(game, DoudizhuEngine.NO_BID_ACTION);
        for (int side = 1; side <= 3; side++) assertFalse(game.forfeit(side));
        assertTrue(game.isOver());
        assertNull(game.getWinner());
        assertEquals(List.of(), game.getWinningSides());
        assertEquals("行动上限平局 · 倍数 ×1", game.getScoreSummary());
    }

    private static DoudizhuEngine dealt(long seed) {
        DoudizhuEngine game = new DoudizhuEngine(new Random(seed));
        for (int side = 1; side <= 3; side++) game.setPlayerName(side, "退出测试玩家" + side);
        return game;
    }

    static void prepareBidding(DoudizhuEngine game, String phase) {
        int noBids = "one-redeal".equals(phase) ? 3 : "three-redeals".equals(phase) ? 9 : 0;
        for (int i = 0; i < noBids; i++) bid(game, DoudizhuEngine.NO_BID_ACTION);
        if ("one-bid".equals(phase) || "two-bids".equals(phase)) bid(game, 1);
        if ("two-bids".equals(phase)) bid(game, 2);
    }

    private static void bid(DoudizhuEngine game, int action) {
        assertTrue(game.applyMove(MoveCommand.action(action), game.getCurrentTurn()));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> view(DoudizhuEngine game, int side) {
        return (Map<String, Object>) game.getViewState(side);
    }

    @SuppressWarnings("unchecked")
    private static void assertPrivateBiddingViews(DoudizhuEngine game, int quitter) {
        for (int viewer = 0; viewer <= 3; viewer++) {
            Map<String, Object> view = view(game, viewer);
            assertEquals(true, view.get("over"));
            assertEquals(true, view.get("bidding"));
            assertEquals(0, view.get("landlord"));
            assertEquals(List.of(), view.get("bottom"));
            assertEquals(List.of(), view.get("hintIndices"));
            assertEquals(false, view.get("hintPass"));
            List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
            for (int side = 1; side <= 3; side++) {
                Map<String, Object> player = players.get(side - 1);
                assertEquals(side == viewer, player.containsKey("hand"));
                assertEquals(side == quitter ? 0 : 17, player.get("handCount"));
                assertEquals(false, player.get("landlord"));
            }
            List<String> logs = (List<String>) view.get("log");
            for (String entry : logs.subList(logs.size() - 2, logs.size())) assertFalse(entry.contains("底牌"));
        }
    }

    private static void assertHistoryEquals(List<int[]> expected, List<int[]> actual) {
        assertEquals(expected.size(), actual.size());
        for (int i = 0; i < expected.size(); i++) assertArrayEquals(expected.get(i), actual.get(i));
    }
}
