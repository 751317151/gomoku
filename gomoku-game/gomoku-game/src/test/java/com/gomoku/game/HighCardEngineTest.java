package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class HighCardEngineTest {
    @Test void aceAndNormalSubmissionAreIndistinguishableToPeersAndSpectatorsUntilReveal() {
        HighCardEngine normal = game(4), ace = game(4);
        assertTrue(normal.applyMove(MoveCommand.action(7), 1));
        assertTrue(ace.applyMove(MoveCommand.withTarget(100, 1, 7), 1));
        for (int viewer : List.of(0, 2, 3, 4, -1, 99)) {
            assertEquals(normal.getViewState(viewer), ace.getViewState(viewer));
            Map<String, Object> player = players(ace, viewer).get(0);
            assertEquals(true, player.get("aceAvailable"));
            assertFalse(player.containsKey("hand")); assertFalse(player.containsKey("choice"));
            assertFalse(player.containsKey("aceChoice")); assertTrue(results(ace).isEmpty());
        }
        assertEquals(false, players(ace, 1).get(0).get("aceAvailable"));
        assertEquals(true, players(ace, 1).get(0).get("aceChoice"));
        assertEquals(7, players(ace, 1).get(0).get("choice"));
        for (int side = 2; side <= 4; side++) assertTrue(ace.applyMove(MoveCommand.action(10), side));
        assertEquals(1, results(ace).size());
        assertEquals(false, players(ace, 0).get(0).get("aceAvailable"));
        assertEquals(14, players(ace, 0).get(0).get("lastEffectiveChoice"));
        assertEquals(1, players(ace, 0).get(0).get("score"));
    }

    @Test void alreadySubmittedPeersStillCannotSeeAnotherSeatsAce() {
        HighCardEngine normal = game(3), ace = game(3);
        for (HighCardEngine engine : List.of(normal, ace)) assertTrue(engine.applyMove(MoveCommand.action(2), 2));
        assertTrue(normal.applyMove(MoveCommand.action(6), 1));
        assertTrue(ace.applyMove(MoveCommand.withTarget(100, 1, 6), 1));
        assertEquals(normal.getViewState(2), ace.getViewState(2));
    }

    @Test void departedUnrevealedCardAndAceNeverEnterPublicRoundResults() {
        HighCardEngine engine = game(4);
        assertTrue(engine.applyMove(MoveCommand.withTarget(100, 1, 8), 1));
        assertTrue(engine.forfeit(1));
        assertFalse(engine.isActive(1)); assertFalse(engine.isActive(0)); assertFalse(engine.isActive(99));
        assertTrue(engine.isActive(2));
        for (int side = 2; side <= 4; side++) assertTrue(engine.applyMove(MoveCommand.action(3), side));
        Map<String, Object> departed = players(engine, 0).get(0);
        assertEquals(-1, departed.get("lastChoice")); assertEquals(-1, departed.get("lastEffectiveChoice"));
        assertEquals(false, departed.get("lastAce")); assertEquals(true, departed.get("aceAvailable"));
        Map<?, ?> result = resultSeats(results(engine).get(0)).get(0);
        assertEquals(-1, result.get("card")); assertEquals(-1, result.get("effectiveCard"));
        assertEquals(false, result.get("ace")); assertEquals(0, result.get("points"));
        assertEquals(false, result.get("active"));
        for (int side = 2; side <= 4; side++) assertEquals(1, players(engine, 0).get(side - 1).get("score"));
    }

    @Test void finalRoundRecordAccountsForTiesAndDoublePointsAndIsStable() {
        HighCardEngine engine = game(2);
        for (int round = 1; round <= 5; round++) {
            MoveCommand move = round == 5 ? MoveCommand.withTarget(100, 1, 10) : MoveCommand.action(round);
            assertTrue(engine.applyMove(move, 1)); assertTrue(engine.applyMove(move, 2));
            assertEquals(round, results(engine).size());
        }
        assertEquals(List.of(1, 2), engine.getWinningSides()); assertNull(engine.getWinner());
        Map<String, Object> last = results(engine).get(4);
        assertEquals(5, last.get("round")); assertEquals(2, last.get("points"));
        for (Map<String, Object> p : resultSeats(last)) {
            assertEquals(10, p.get("card")); assertEquals(20, p.get("effectiveCard"));
            assertEquals(true, p.get("ace")); assertEquals(2, p.get("points"));
        }
        assertEquals(6, players(engine, 0).get(0).get("score"));
        assertEquals(1, resultSeats(results(engine).get(0)).get(0).get("card"));
        assertFalse(engine.applyMove(MoveCommand.action(6), 1));
    }

    @Test void returnedHistoryAndPublicSnapshotsAreDefensiveCopiesAndResetClearsThem() {
        HighCardEngine engine = game(2);
        assertTrue(engine.applyMove(MoveCommand.action(9), 1)); assertTrue(engine.applyMove(MoveCommand.action(2), 2));
        resultSeats(results(engine).get(0)).get(0).put("card", 999);
        results(engine).clear(); engine.getMoveHistory().get(0)[1] = 999;
        assertEquals(9, resultSeats(results(engine).get(0)).get(0).get("card"));
        assertEquals(9, engine.getMoveHistory().get(0)[1]);
        engine.reset(); assertTrue(results(engine).isEmpty()); assertTrue(engine.getMoveHistory().isEmpty());
        assertEquals(true, players(engine, 0).get(0).get("aceAvailable"));
        assertFalse(players(engine, 0).get(0).containsKey("lastChoice"));
    }

    @Test void finalDepartureDoesNotManufactureAPartialReveal() {
        HighCardEngine engine = game(2);
        assertTrue(engine.applyMove(MoveCommand.withTarget(100, 1, 9), 1));
        assertTrue(engine.forfeit(1)); assertTrue(engine.isOver()); assertTrue(results(engine).isEmpty());
        assertEquals(List.of(2), engine.getWinningSides());
        assertEquals(true, players(engine, 0).get(0).get("aceAvailable"));
    }

    @Test void invalidAndDuplicateChoicesDoNotConsumeAdditionalCardsOrAce() {
        HighCardEngine engine = game(2);
        assertFalse(engine.applyMove(MoveCommand.withTarget(100, 2, 7), 1));
        assertFalse(engine.applyMove(MoveCommand.action(100), 1));
        assertTrue(engine.applyMove(MoveCommand.action(7), 1));
        assertFalse(engine.applyMove(MoveCommand.withTarget(100, 1, 8), 1));
        assertEquals(1, engine.getMoveSeq()); assertEquals(9, players(engine, 1).get(0).get("cardsLeft"));
        assertEquals(true, players(engine, 1).get(0).get("aceAvailable"));
    }

    private static HighCardEngine game(int seats) { HighCardEngine e = new HighCardEngine(); e.configurePlayers(seats); e.reset(); return e; }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> players(HighCardEngine e, int viewer) { return (List<Map<String, Object>>) ((Map<?, ?>) e.getViewState(viewer)).get("players"); }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> results(HighCardEngine e) { return (List<Map<String, Object>>) ((Map<?, ?>) e.getViewState(0)).get("roundResults"); }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> resultSeats(Map<String, Object> r) { return (List<Map<String, Object>>) r.get("players"); }

    @Test
    void finalRoundAwardsDoublePoints() {
        HighCardEngine engine = new HighCardEngine();
        engine.configurePlayers(2);
        engine.reset();
        for (int round = 1; round <= 5; round++) {
            int first = 11 - round;
            int second = round;
            assertTrue(engine.applyMove(MoveCommand.action(first), 1));
            assertTrue(engine.applyMove(MoveCommand.action(second), 2));
        }
        assertTrue(engine.isOver());
        assertEquals(List.of(1), engine.getWinningSides());
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(1);
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        assertEquals(6, players.get(0).get("score"));
    }

    @Test
    void viewExposesCurrentRoundValue() {
        HighCardEngine engine = new HighCardEngine();
        engine.configurePlayers(2);
        engine.reset();
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(1);
        assertEquals(1, view.get("roundPoints"));
        for (int i = 0; i < 4; i++) {
            assertTrue(engine.applyMove(MoveCommand.action(10 - i), 1));
            assertTrue(engine.applyMove(MoveCommand.action(1 + i), 2));
        }
        view = (Map<String, Object>) engine.getViewState(1);
        assertEquals(2, view.get("roundPoints"));
    }

    @Test
    void aceDoublesOneCardAndCanOnlyBeUsedOnce() {
        HighCardEngine engine = new HighCardEngine();
        engine.configurePlayers(2); engine.reset();
        assertTrue(engine.applyMove(MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, 3), 1));
        assertTrue(engine.applyMove(MoveCommand.action(10), 2));
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(1);
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        assertEquals(false, players.get(0).get("aceAvailable"));
        assertTrue(engine.applyMove(MoveCommand.action(2), 1));
        assertTrue(engine.applyMove(MoveCommand.action(1), 2));
        assertFalse(engine.applyMove(MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, 2), 1));
    }

    @Test
    void invalidAceTargetDoesNotConsumeAce() {
        HighCardEngine engine = new HighCardEngine();
        engine.configurePlayers(2); engine.reset();
        assertFalse(engine.applyMove(MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, 99), 1));
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(1);
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        assertEquals(true, players.get(0).get("aceAvailable"));
    }

    @Test
    void publicReplaySnapshotOnlyContainsCompletedRoundReveals() {
        HighCardEngine engine = game(2);
        assertTrue(engine.applyMove(MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, 9), 1));
        GameRecord.HighCardReplaySnapshot pending = engine.getHighCardReplaySnapshot();
        assertEquals(2, pending.getInitialHandCounts().size());
        assertTrue(pending.getRounds().isEmpty(), "未完成整轮不能公开暗选牌");
        assertTrue(engine.applyMove(MoveCommand.action(4), 2));
        GameRecord.HighCardReplaySnapshot revealed = engine.getHighCardReplaySnapshot();
        assertEquals(1, revealed.getRounds().size());
        GameRecord.HighCardSeat first = revealed.getRounds().get(0).getPlayers().get(0);
        assertEquals(9, first.getCard());
        assertEquals(18, first.getEffectiveCard());
        assertTrue(first.isAce());
        revealed.getRounds().get(0).getPlayers().get(0).setCard(99);
        assertEquals(9, engine.getHighCardReplaySnapshot().getRounds().get(0).getPlayers().get(0).getCard());
    }
}
