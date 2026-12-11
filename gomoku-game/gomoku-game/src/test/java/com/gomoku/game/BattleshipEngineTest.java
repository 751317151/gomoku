package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class BattleshipEngineTest {
    private static final int[][] SIDE_ONE = {{0,0,1},{2,0,1},{4,0,1},{6,0,1},{8,0,1}};
    private static final int[][] SIDE_TWO = {{0,0,2},{0,2,2},{0,4,2},{0,6,2},{0,8,2}};

    @Test void deploysInPrivateSynchronizedRoundsWithoutLeakingEitherFleet() {
        BattleshipEngine game = new BattleshipEngine(new Random(3));
        assertEquals(GameType.BATTLESHIP, game.type());
        assertEquals(45, game.getStepTimeSeconds());
        assertThrows(IllegalArgumentException.class, () -> game.configurePlayers(3));

        for (int ship = 0; ship < BattleshipEngine.FLEET_LENGTHS.length; ship++) {
            assertTrue(game.isAwaitingAction(1));
            assertTrue(game.isAwaitingAction(2));
            assertFalse(game.getLegalPlacements(1).isEmpty());
            assertTrue(game.applyMove(placement(ship, SIDE_ONE[ship]), 1));
            assertFalse(game.isAwaitingAction(1));
            assertTrue(game.isAwaitingAction(2));

            Map<?, ?> sideOneView = view(game, 1);
            Map<?, ?> sideTwoView = view(game, 2);
            assertTrue(sideOneView.containsKey("ownGrid"));
            assertFalse(sideOneView.containsKey("enemyFleet"));
            assertTrue(sideTwoView.containsKey("ownGrid"));
            assertFalse(sideTwoView.containsKey("enemyFleet"));
            Map<?, ?> spectatorView = view(game, 0);
            assertFalse(spectatorView.containsKey("ownGrid"));
            assertFalse(spectatorView.containsKey("revealedFleets"));
            assertFalse(spectatorView.containsKey("legalPlacements"));

            assertTrue(game.applyMove(placement(ship, SIDE_TWO[ship]), 2));
        }
        assertFalse(game.simultaneousTurn());
        assertTrue(game.isAwaitingAction(game.getCurrentTurn()));
        assertEquals(10, ((int[][]) view(game, 1).get("ownGrid")).length);
        Map<?, ?> shots = (Map<?, ?>) view(game, 1).get("shots");
        assertEquals(10, ((int[][]) shots.get("1")).length);
    }

    @Test void rejectsOverlappingOutOfBoundsWrongShipAndRepeatedShotsAtomically() {
        BattleshipEngine game = new BattleshipEngine(new Random(7));
        assertFalse(game.applyMove(MoveCommand.withTargetAt(100, 8, 8, 1, 0), 1));
        assertFalse(game.applyMove(MoveCommand.withTargetAt(100, 0, 0, 1, 1), 1));
        assertTrue(game.applyMove(placement(0, SIDE_ONE[0]), 1));
        assertFalse(game.applyMove(placement(1, new int[]{0, 4, 1}), 1));
        assertTrue(game.applyMove(placement(0, SIDE_TWO[0]), 2));
        for (int ship = 1; ship < 5; ship++) {
            assertTrue(game.applyMove(placement(ship, SIDE_ONE[ship]), 1));
            assertTrue(game.applyMove(placement(ship, SIDE_TWO[ship]), 2));
        }
        int actor = game.getCurrentTurn();
        assertTrue(game.applyMove(MoveCommand.actionAt(0, 9, 9), actor));
        assertTrue(game.applyMove(MoveCommand.actionAt(0, 9, 8), 3 - actor));
        assertFalse(game.applyMove(MoveCommand.actionAt(0, 9, 9), actor));
        assertEquals(12, game.getMoveCount());
    }

    @Test void sinksTheLastFleetAndRevealsShipsOnlyAfterTheGameEnds() {
        BattleshipEngine game = new BattleshipEngine(new Random(2));
        for (int ship = 0; ship < 5; ship++) {
            assertTrue(game.applyMove(placement(ship, SIDE_ONE[ship]), 1));
            assertTrue(game.applyMove(placement(ship, SIDE_TWO[ship]), 2));
        }
        int attacker = game.getCurrentTurn();
        int defender = 3 - attacker;
        int[][] targetFleet = attacker == 1 ? SIDE_TWO : SIDE_ONE;
        List<int[]> hits = new ArrayList<>();
        for (int ship = 0; ship < 5; ship++) {
            int row = targetFleet[ship][0], col = targetFleet[ship][1], orientation = targetFleet[ship][2];
            for (int n = 0; n < BattleshipEngine.FLEET_LENGTHS[ship]; n++)
                hits.add(new int[]{row + (orientation == 2 ? n : 0), col + (orientation == 1 ? n : 0)});
        }
        List<int[]> safeMisses = new ArrayList<>();
        for (int col = 9; col >= 0; col--) safeMisses.add(new int[]{9, col});
        for (int col : new int[]{9,7,5,3,1}) safeMisses.add(new int[]{8, col});
        for (int col : new int[]{9,7,5,3,1}) safeMisses.add(new int[]{7, col});
        int nextMiss = 0;
        for (int i = 0; i < hits.size(); i++) {
            assertTrue(game.applyMove(MoveCommand.actionAt(0, hits.get(i)[0], hits.get(i)[1]), attacker));
            if (i + 1 < hits.size()) {
                int[] miss = safeMisses.get(nextMiss++);
                assertTrue(game.applyMove(MoveCommand.actionAt(0, miss[0], miss[1]), defender));
            }
        }
        assertTrue(game.isOver());
        assertEquals(attacker, game.getWinner());
        assertTrue(game.getScoreSummary().contains("击沉敌方舰队"));
        assertTrue(view(game, attacker).containsKey("enemyFleet"));
        assertTrue(view(game, 0).containsKey("revealedFleets"));
        assertEquals(hits.size() * 2 - 1, game.getMoveCount() - 10);
    }

    @Test void forfeitSummaryDescribesDepartureInsteadOfClaimingTheFleetWasSunk() {
        for (int side = 1; side <= 2; side++) {
            BattleshipEngine game = new BattleshipEngine(new Random(7));
            game.setPlayerName(1, "海战甲"); game.setPlayerName(2, "海战乙");
            assertNull(game.getScoreSummary());
            assertTrue(game.forfeit(side));
            String loser = side == 1 ? "海战甲" : "海战乙";
            String winner = side == 1 ? "海战乙" : "海战甲";
            assertEquals(loser + " 退出对局，" + winner + " 获胜", game.getScoreSummary());
            assertFalse(game.forfeit(side));
            assertEquals(1, game.getMoveCount());
            game.reset();
            assertNull(game.getScoreSummary());
            assertFalse(game.isOver());
        }
    }

    @Test void publicSunkShipStateIsAccurateForNonFinalShipsAndAllViewers() {
        BattleshipEngine game = deployed(new Random(31));
        int attacker = game.getCurrentTurn(), defender = 3 - attacker;
        int[][] defenderFleet = defender == 1 ? SIDE_ONE : SIDE_TWO;
        assertSunkState(game, defender, new boolean[5]);

        // Damage alone must not mark a ship as sunk or reveal the hidden fleet.
        int[] carrier = defenderFleet[0];
        assertTrue(game.applyMove(MoveCommand.actionAt(0, carrier[0], carrier[1]), attacker));
        assertSunkState(game, defender, new boolean[5]);
        assertNull(view(game, attacker).get("enemyFleet"));
        int[] initialMiss = safeMiss(8);
        assertTrue(game.applyMove(MoveCommand.actionAt(0, initialMiss[0], initialMiss[1]), defender));
        fireRemainingSegments(game, attacker, defender, 0, defenderFleet);
        boolean[] afterCarrier = new boolean[5]; afterCarrier[0] = true;
        assertSunkState(game, defender, afterCarrier);
        assertArrayEquals(new int[]{4, 3, 3, 2}, game.getRemainingFleetLengths(defender));
        assertEquals(BattleshipEngine.FLEET_NAMES[0], stringField(view(game, attacker).get("lastAction"), "sunk"));
        int[] resumeAfterCarrier = safeMiss(3);
        assertTrue(game.applyMove(MoveCommand.actionAt(0, resumeAfterCarrier[0], resumeAfterCarrier[1]), defender));

        // The submarine is not the final entry and shares its length with the cruiser.
        fireShip(game, attacker, defender, 3, defenderFleet);
        boolean[] afterSubmarine = afterCarrier.clone(); afterSubmarine[3] = true;
        assertSunkState(game, defender, afterSubmarine);
        assertArrayEquals(new int[]{4, 3, 2}, game.getRemainingFleetLengths(defender));
        assertEquals(BattleshipEngine.FLEET_NAMES[3], stringField(view(game, attacker).get("lastAction"), "sunk"));

        // View arrays are snapshots; mutating one response cannot change later responses.
        sunkShips(view(game, attacker), defender)[1] = true;
        assertArrayEquals(afterSubmarine, sunkShips(view(game, attacker), defender));
        assertArrayEquals(afterSubmarine, sunkShips(view(game, 3 - defender), defender));
        game.reset();
        assertSunkState(game, defender, new boolean[5]);
        assertArrayEquals(BattleshipEngine.FLEET_LENGTHS, game.getRemainingFleetLengths(defender));
    }

    private static BattleshipEngine deployed(Random random) {
        BattleshipEngine game = new BattleshipEngine(random);
        for (int ship = 0; ship < 5; ship++) {
            assertTrue(game.applyMove(placement(ship, SIDE_ONE[ship]), 1));
            assertTrue(game.applyMove(placement(ship, SIDE_TWO[ship]), 2));
        }
        return game;
    }

    private static void fireRemainingSegments(BattleshipEngine game, int attacker, int defender, int ship, int[][] fleet) {
        int[] position = fleet[ship];
        for (int offset = 1; offset < BattleshipEngine.FLEET_LENGTHS[ship]; offset++) {
            int row = position[0] + (position[2] == BattleshipEngine.VERTICAL ? offset : 0);
            int col = position[1] + (position[2] == BattleshipEngine.HORIZONTAL ? offset : 0);
            assertTrue(game.applyMove(MoveCommand.actionAt(0, row, col), attacker));
            if (offset + 1 < BattleshipEngine.FLEET_LENGTHS[ship]) {
                int[] miss = safeMiss(offset - 1);
                assertTrue(game.applyMove(MoveCommand.actionAt(0, miss[0], miss[1]), defender));
            }
        }
    }

    private static void fireShip(BattleshipEngine game, int attacker, int defender, int ship, int[][] fleet) {
        int[] position = fleet[ship];
        for (int offset = 0; offset < BattleshipEngine.FLEET_LENGTHS[ship]; offset++) {
            int row = position[0] + (position[2] == BattleshipEngine.VERTICAL ? offset : 0);
            int col = position[1] + (position[2] == BattleshipEngine.HORIZONTAL ? offset : 0);
            assertTrue(game.applyMove(MoveCommand.actionAt(0, row, col), attacker));
            if (offset + 1 < BattleshipEngine.FLEET_LENGTHS[ship]) {
                int[] miss = safeMiss(offset + 4);
                assertTrue(game.applyMove(MoveCommand.actionAt(0, miss[0], miss[1]), defender));
            }
        }
    }

    private static int[] safeMiss(int index) { return new int[]{9, 9 - index}; }

    @SuppressWarnings("unchecked")
    private static boolean[] sunkShips(Map<String, Object> view, int side) {
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        return (boolean[]) players.stream().filter(player -> ((Number) player.get("side")).intValue() == side)
                .findFirst().orElseThrow().get("sunkShips");
    }

    private static void assertSunkState(BattleshipEngine game, int defender, boolean[] expected) {
        for (int viewer : new int[]{0, 1, 2}) {
            Map<String, Object> state = view(game, viewer);
            assertArrayEquals(expected, sunkShips(state, defender), "defender status for viewer " + viewer);
            assertArrayEquals(new boolean[5], sunkShips(state, 3 - defender), "other fleet stays afloat");
        }
    }

    @Test void aiUsesOnlyLegalPlacementsAndUnsearchedCoordinates() {
        BattleshipEngine game = new BattleshipEngine(new Random(11));
        GameAI ai = BattleshipAI.INSTANCE;
        for (int ship = 0; ship < 5; ship++) {
            MoveCommand one = ai.decide(game, 1, 4);
            MoveCommand two = ai.decide(game, 2, 4);
            assertNotNull(one); assertNotNull(two);
            assertTrue(game.applyMove(one, 1)); assertTrue(game.applyMove(two, 2));
        }
        int side = game.getCurrentTurn();
        MoveCommand shot = ai.decide(game, side, 4);
        assertNotNull(shot);
        assertTrue(game.applyMove(shot, side));
        assertNull(ai.decide(game, side, 4));
        MoveCommand response = ai.decide(game, 3 - side, 4);
        assertNotNull(response);
        assertTrue(game.applyMove(response, 3 - side));
    }

    private static MoveCommand placement(int ship, int[] position) {
        return MoveCommand.withTargetAt(100, position[0], position[1], position[2], ship);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> view(BattleshipEngine game, int side) {
        return (Map<String, Object>) game.getViewState(side);
    }

    private static String stringField(Object value, String field) {
        return String.valueOf(((Map<?, ?>) value).get(field));
    }
}
