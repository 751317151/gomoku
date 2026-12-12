package com.gomoku.game;

import com.gomoku.model.Player;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 21 点回归：发牌、要牌/停牌流程、爆牌、平局判定与战绩落库。
 *
 * 这里重点钉住「平局不能被记成负」——黑杰克对庄家点数相同的座位应记为 DRAW，
 * 否则战绩和任务进度都会虚高失真。
 */
class BlackjackEngineTest {

    @Test
    void dealGivesEverySeatTwoCardsAndDealerTwo() {
        BlackjackEngine engine = new BlackjackEngine(new Random(11));
        engine.configurePlayers(4);
        engine.reset();

        Map<String, Object> view = asView(engine.getViewState(1));
        List<Map<String, Object>> players = asList(view.get("players"));
        assertEquals(4, players.size());
        for (Map<String, Object> p : players) {
            assertEquals(2, asList(p.get("cards")).size());
        }
        List<Map<String, Object>> dealer = asList(view.get("dealer"));
        assertEquals(2, dealer.size());
        assertEquals(Boolean.TRUE, dealer.get(1).get("hidden"), "未终局时庄家第二张牌必须隐藏");
    }

    @Test
    void replaySnapshotSeparatesInitialDealFromPlayerActionsAndDealerDraws() {
        BlackjackEngine engine = fixed(2, 2, 3, 4, 5, 10, 6, 7, 8);
        GameRecord.BlackjackReplaySnapshot start = engine.getBlackjackReplaySnapshot();
        assertEquals(List.of(List.of(card(0, 2), card(0, 3)), List.of(card(0, 4), card(0, 5))),
                start.getPlayerHands());
        assertEquals(List.of(card(0, 10), card(0, 6)), start.getDealerInitial());
        assertEquals(start.getDealerInitial(), start.getDealerFinal(), "未结束时快照不应伪造庄家补牌");

        assertTrue(engine.applyMove(MoveCommand.action(BlackjackEngine.ACTION_HIT), 1));
        assertTrue(engine.endTurn(1));
        assertTrue(engine.endTurn(2));
        assertTrue(engine.isOver());
        GameRecord.BlackjackReplaySnapshot terminal = engine.getBlackjackReplaySnapshot();
        assertEquals(start.getPlayerHands(), terminal.getPlayerHands(), "玩家起手牌应保持独立于要牌历史");
        assertEquals(start.getDealerInitial(), terminal.getDealerInitial());
        assertEquals(List.of(card(0, 10), card(0, 6), card(0, 8)), terminal.getDealerFinal());
        assertEquals(3, engine.getMoveCount(), "发牌和庄家补牌不能进入玩家行动棋谱");
        assertEquals(3, engine.getViewState(0) instanceof Map ? ((List<?>) ((Map<?, ?>) engine.getViewState(0)).get("dealer")).size() : 0);
    }

    @Test
    void hittingCanBustAndStandsAdvanceTheTurn() {
        BlackjackEngine engine = new BlackjackEngine(new Random(5));
        engine.configurePlayers(2);
        engine.reset();

        int first = engine.getCurrentTurn();
        assertTrue(engine.applyMove(MoveCommand.action(BlackjackEngine.ACTION_HIT), first));
        assertTrue(engine.getMoveCount() >= 1);
        // 要牌后可能正好 21 点而自动停牌；只有仍在行动时才需要手动停牌
        if (engine.isAwaitingAction(first)) {
            assertTrue(engine.endTurn(first), "停牌应结束该座位回合");
        }
        assertEquals(2, engine.getCurrentTurn(), "应轮到第二个座位");

        assertTrue(engine.endTurn(2));
        assertTrue(engine.isOver());
        assertTrue(engine.getDealerTotal() >= BlackjackEngine.DEALER_STAND);
    }

    @Test
    void winnersAndPushesNeverOverlap() {
        for (int seed = 0; seed < 200; seed++) {
            BlackjackEngine engine = new BlackjackEngine(new Random(seed));
            engine.configurePlayers(4);
            engine.reset();
            int guard = 0;
            while (!engine.isOver() && guard++ < 200) {
                int turn = engine.getCurrentTurn();
                if (turn < 1) break;
                if (engine.getTotal(turn) < 17) engine.applyMove(MoveCommand.action(BlackjackEngine.ACTION_HIT), turn);
                else engine.endTurn(turn);
            }
            assertTrue(engine.isOver(), "seed " + seed + " 应在有限步内结束");
            List<Integer> wins = engine.getWinningSides();
            List<Integer> pushes = engine.getDrawingSides();
            for (int side : pushes) assertFalse(wins.contains(side), "平局座位不应同时算胜");
            for (int side = 1; side <= 4; side++) {
                if (engine.isBusted(side)) {
                    assertFalse(wins.contains(side), "爆牌不应算胜");
                    assertFalse(pushes.contains(side), "爆牌不应算平");
                }
            }
        }
    }

    @Test
    void aceCountsAsElevenOrOne() {
        assertEquals(21, BlackjackEngine.total(List.of(card(0, 1), card(1, 13))));
        assertEquals(21, BlackjackEngine.total(List.of(card(0, 1), card(1, 1), card(2, 9))));
        assertEquals(21, BlackjackEngine.total(List.of(card(0, 1), card(1, 13), card(2, 13))));
        assertEquals(19, BlackjackEngine.total(List.of(card(0, 1), card(1, 9), card(2, 9))));
        assertEquals(0, BlackjackEngine.total(List.of()));
    }

    @Test
    void roomFinishesBlackjackWithoutRankedElo() {
        GameRoom room = new GameRoom("ROOM-BJ", GameType.BLACKJACK, true, 2);
        room.setEloService(new EloService(
                java.nio.file.Paths.get("target", "bj-elo-" + System.nanoTime() + ".properties"), null));
        GameRecordService records = new GameRecordService(
                java.nio.file.Paths.get("target", "bj-records-" + System.nanoTime()));
        room.setRecordService(records);
        try {
            Player a = new Player("bj-a", "玩家甲", null);
            Player b = new Player("bj-b", "玩家乙", null);
            int eloBefore = a.getElo();
            room.addPlayer(a);
            room.addPlayer(b);

            int guard = 0;
            while (room.getState() == GameRoom.State.PLAYING && guard++ < 200) {
                int turn = room.getEngine().getCurrentTurn();
                Player actor = turn == a.getStone() ? a : turn == b.getStone() ? b : null;
                if (actor == null) break;
                assertTrue(room.handleEndTurn(actor));
            }

            assertEquals(GameRoom.State.FINISHED, room.getState());
            records.flushForTest();
            GameRecord record = records.getRecentGames(1).get(0);
            assertEquals("BLACKJACK", record.getGameType());
            assertFalse(record.isRanked(), "21 点属于运气玩法，不进入双人 ELO");
            assertEquals(eloBefore, a.getElo(), "ELO 不应因休闲局改变");
        } finally {
            room.notifyShutdown();
            records.shutdown();
        }
    }

    @Test
    void roomStartsWithEngineSeatWhenFirstSeatBeginsWithNaturalBlackjack() {
        GameRoom room = new GameRoom("ROOM-BJ-NATURAL", GameType.BLACKJACK, true, 2);
        // 发牌顺序：甲黑杰克、乙普通牌、庄家普通牌。首位在 reset() 时
        // 已自动停牌，引擎当前行动者是 2 号座位。
        ((BlackjackEngine) room.getEngine()).setDeckForTest(List.of(
                card(0, 1), card(0, 10),
                card(1, 2), card(1, 3),
                card(2, 4), card(2, 5)));

        Player first = new Player("bj-natural-a", "甲", null);
        Player second = new Player("bj-natural-b", "乙", null);
        room.addPlayer(first);
        room.addPlayer(second);

        assertEquals(2, room.getEngine().getCurrentTurn(),
                "1 号首手黑杰克后，引擎应直接轮到 2 号");
        assertFalse(room.handleEndTurn(first), "已自动停牌的 1 号不应被房间当成当前行动者");
        assertTrue(room.handleEndTurn(second), "房间行动者必须与引擎当前座位一致");
        assertEquals(GameRoom.State.FINISHED, room.getState());
        room.notifyShutdown();
    }

    @Test void dealerNaturalBeatsThreeCardTwentyOneButPushesPlayerNatural() {
        BlackjackEngine e = fixed(2, 5, 6, 1, 10, 1, 10, 10);
        assertTrue(e.applyMove(MoveCommand.action(0), 1));
        assertTrue(e.isOver());
        assertEquals(21, e.getTotal(1));
        assertTrue(e.getWinningSides().isEmpty());
        assertEquals(List.of(2), e.getDrawingSides());
        assertEquals(-1, players(e).get(0).get("result"));
        assertEquals(0, players(e).get(1).get("result"));
    }

    @Test void playerNaturalBeatsDealerThreeCardTwentyOne() {
        BlackjackEngine e = fixed(2, 1, 10, 10, 9, 5, 6, 10);
        assertTrue(e.endTurn(2));
        assertEquals(21, e.getDealerTotal());
        assertEquals(List.of(1), e.getWinningSides());
        assertTrue(e.getDrawingSides().isEmpty());
    }

    @Test void ordinaryTwentyOnePushesDealerOrdinaryTwentyOne() {
        BlackjackEngine e = fixed(2, 5, 6, 10, 9, 5, 6, 10, 10);
        assertTrue(e.applyMove(MoveCommand.action(0), 1));
        assertTrue(e.endTurn(2));
        assertEquals(List.of(1), e.getDrawingSides());
        assertTrue(e.getWinningSides().isEmpty());
    }

    @Test void stoodAndNaturalPlayersCanLeaveWithoutEndingOtherTurns() {
        BlackjackEngine e = fixed(4, 10, 7, 1, 10, 10, 8, 9, 9, 10, 8);
        assertTrue(e.endTurn(1));
        assertTrue(e.forfeit(1));
        assertTrue(e.forfeit(2));
        assertFalse(e.forfeit(2));
        assertFalse(e.isOver());
        assertEquals(3, e.getCurrentTurn());
        assertFalse(e.isBusted(1), "离场不是爆牌");
        assertEquals(true, players(e).get(0).get("left"));
        assertTrue(e.endTurn(3)); assertTrue(e.endTurn(4));
        assertEquals(-1, players(e).get(0).get("result"));
        assertEquals(-1, players(e).get(1).get("result"));
        assertEquals(List.of(3, 4), e.getDrawingSides());
    }

    @Test void bustIsInactiveAndCannotForfeitTwice() {
        BlackjackEngine e = fixed(2, 10, 9, 10, 8, 10, 8, 10);
        assertTrue(e.applyMove(MoveCommand.action(0), 1));
        assertTrue(e.isBusted(1)); assertFalse(e.isActive(1));
        assertFalse(e.forfeit(1)); assertEquals(1, e.getMoveSeq());
        assertEquals(2, e.getCurrentTurn()); assertFalse(e.isOver());
        assertFalse(e.forfeit(0)); assertFalse(e.forfeit(3));
    }

    @Test void softTotalBecomesHardAfterAceAdjustment() {
        BlackjackEngine e = fixed(2, 1, 6, 10, 8, 10, 8, 10);
        assertTrue(e.isSoft(1));
        assertEquals(7, players(e).get(0).get("lowTotal"));
        assertTrue(e.applyMove(MoveCommand.action(0), 1));
        assertEquals(17, e.getTotal(1)); assertFalse(e.isSoft(1));
        assertEquals(false, players(e).get(0).get("soft"));
        assertTrue(e.isAwaitingAction(1));
    }

    @Test void twoAcesCanRemainSoftAndDealerStandsOnSoftSeventeen() {
        assertTrue(BlackjackEngine.isSoft(List.of(card(0, 1), card(1, 1), card(2, 5))));
        assertFalse(BlackjackEngine.isSoft(List.of(card(0, 1), card(1, 10), card(2, 6))));
        BlackjackEngine e = fixed(2, 10, 8, 10, 8, 1, 6, 10);
        assertTrue(e.endTurn(1)); assertTrue(e.endTurn(2));
        Map<String, Object> v = asView(e.getViewState(0));
        assertEquals(17, v.get("dealerTotal")); assertEquals(true, v.get("dealerSoft"));
        assertEquals(2, asList(v.get("dealer")).size());
    }

    @Test void legalActionsAreViewerSpecificAndHoleMetadataStaysHidden() {
        BlackjackEngine e = fixed(2, 1, 6, 10, 8, 1, 10);
        for (int side : new int[]{0, 2, 8}) {
            assertEquals(false, asView(e.getViewState(side)).get("canHit"));
            assertEquals(false, asView(e.getViewState(side)).get("canStand"));
        }
        Map<String, Object> mine = asView(e.getViewState(1));
        assertEquals(true, mine.get("canHit")); assertNull(mine.get("dealerSoft"));
        assertNull(mine.get("dealerTotal")); assertEquals(false, mine.get("dealerBlackjack"));
        assertEquals(Map.of("hidden", true, "label", "?"), asList(mine.get("dealer")).get(1));
        assertTrue(e.endTurn(1)); assertTrue(e.endTurn(2));
        assertEquals(false, asView(e.getViewState(1)).get("canHit"));
        assertEquals(true, asView(e.getViewState(0)).get("dealerBlackjack"));
    }

    @Test void historyEffectsAndViewsAreDefensiveCopiesAndResetClearsDeparture() {
        BlackjackEngine e = fixed(2, 10, 7, 10, 8, 10, 8);
        assertTrue(e.forfeit(1));
        e.getMoveHistory().get(0)[1] = 999; e.getLastMoveEffects().get(0)[1] = 999;
        players(e).get(0).put("left", false);
        assertEquals(-1, e.getMoveHistory().get(0)[1]);
        assertEquals(-1, e.getLastMoveEffects().get(0)[1]);
        assertEquals(true, players(e).get(0).get("left"));
        e.reset();
        assertEquals(0, e.getMoveSeq()); assertTrue(e.isActive(1));
        assertEquals(false, players(e).get(0).get("left"));
    }

    @Test void everySeatCountFinishesWithConsistentViewsAfterMixedActionsAndDepartures() {
        for (int count = 2; count <= 8; count++) for (int seed = 0; seed < 25; seed++) {
            BlackjackEngine e = new BlackjackEngine(new Random(seed)); e.configurePlayers(count); e.reset();
            Random choices = new Random(seed * 31L + count);
            int guard = 0;
            while (!e.isOver() && guard++ < 200) {
                int side = e.getCurrentTurn();
                assertTrue(e.isAwaitingAction(side));
                assertEquals(true, asView(e.getViewState(side)).get("canHit"));
                if (choices.nextInt(6) == 0) assertTrue(e.forfeit(side));
                else if (e.getTotal(side) < 17) assertTrue(e.applyMove(MoveCommand.action(0), side));
                else assertTrue(e.endTurn(side));
            }
            assertTrue(e.isOver());
            assertEquals(e.getMoveCount(), e.getMoveSeq());
            for (Map<String, Object> p : players(e)) {
                int side = (Integer)p.get("side"), result = (Integer)p.get("result");
                assertEquals(result > 0, e.getWinningSides().contains(side));
                assertEquals(result == 0, e.getDrawingSides().contains(side));
                if (Boolean.TRUE.equals(p.get("left")) || Boolean.TRUE.equals(p.get("busted"))) assertEquals(-1, result);
                assertEquals(false, asView(e.getViewState(side)).get("canHit"));
            }
        }
    }

    private static BlackjackEngine fixed(int count, int... ranks) {
        BlackjackEngine e = new BlackjackEngine(new Random(17)); e.configurePlayers(count);
        java.util.ArrayList<Integer> cards = new java.util.ArrayList<>();
        for (int rank : ranks) cards.add(card(0, rank));
        e.setDeckForTest(cards); return e;
    }
    private static List<Map<String, Object>> players(BlackjackEngine e) { return asList(asView(e.getViewState(0)).get("players")); }
    private static int card(int suit, int rank) { return suit * 13 + (rank - 1); }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asView(Object view) { return (Map<String, Object>) view; }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asList(Object value) { return (List<Map<String, Object>>) value; }
}
