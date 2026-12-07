package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class BattleshipAITest {
    private static final int[] FLEET = {5, 4, 3, 3, 2};

    @Test void easyDifficultyCanChooseAnyUnsearchedCellAndNeverRepeats() {
        int[][] shots = new int[BattleshipEngine.SIZE][BattleshipEngine.SIZE];
        MoveCommand first = choose(shots, FLEET, 2, 17);
        assertLegalUnsearched(first, shots);

        shots[first.getRow()][first.getCol()] = 1;
        MoveCommand second = choose(shots, FLEET, 2, 17);
        assertLegalUnsearched(second, shots);
        assertNotEquals(first.getRow() + "," + first.getCol(), second.getRow() + "," + second.getCol());
    }

    @Test void mediumDifficultyChasesOnlyUnsearchedNeighborsOfAHit() {
        int[][] shots = emptyGrid();
        shots[5][5] = 2;

        MoveCommand move = choose(shots, FLEET, 4, 29);

        assertLegalUnsearched(move, shots);
        assertEquals(1, Math.abs(move.getRow() - 5) + Math.abs(move.getCol() - 5));
    }

    @Test void mediumDifficultyHuntsOnShipLengthCompatibleCheckerboardAndFallsBackWhenExhausted() {
        int[][] shots = emptyGrid();
        MoveCommand hunt = choose(shots, FLEET, 4, 31);
        assertEquals(0, (hunt.getRow() + hunt.getCol()) % 2);

        for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
            if ((row + col) % 2 == 0) shots[row][col] = 1;
        }
        MoveCommand fallback = choose(shots, FLEET, 4, 37);
        assertLegalUnsearched(fallback, shots);
        assertEquals(1, (fallback.getRow() + fallback.getCol()) % 2);
    }

    @Test void mediumDifficultyFallsBackToHuntWhenEveryNeighborOfAHitWasSearched() {
        int[][] shots = emptyGrid();
        shots[5][5] = 2;
        shots[4][5] = shots[6][5] = shots[5][4] = shots[5][6] = 1;

        MoveCommand move = choose(shots, new int[]{4, 3, 3, 2}, 4, 41);

        assertLegalUnsearched(move, shots);
        assertEquals(0, (move.getRow() + move.getCol()) % 2);
    }

    @Test void hardDifficultyUsesRemainingShipLengthsAndMissesToPreferHighProbabilityWater() {
        int[][] shots = emptyGrid();
        shots[0][1] = 1;
        int[][] shotsBefore = copy(shots);

        MoveCommand move = choose(shots, FLEET, 6, 43);

        assertLegalUnsearched(move, shots);
        assertTrue(move.getRow() > 0 && move.getRow() < BattleshipEngine.SIZE - 1,
                "density scoring should prefer interior rows on an otherwise unknown board");
        assertTrue(move.getCol() > 0 && move.getCol() < BattleshipEngine.SIZE - 1,
                "density scoring should prefer interior columns on an otherwise unknown board");
        assertArrayEquals(shotsBefore, shots);
    }

    @Test void hardDifficultyNeverTargetsMissesOrAlreadySearchedSquares() {
        int[][] shots = emptyGrid();
        shots[4][4] = 2;
        for (int col = 0; col < BattleshipEngine.SIZE; col++) shots[0][col] = 1;

        MoveCommand move = choose(shots, new int[]{4, 3, 2}, 6, 47);

        assertLegalUnsearched(move, shots);
        assertNotEquals(0, move.getRow());
    }

    @Test void hardDifficultyFallsBackToHuntWhenNoPublicFleetLengthsAreAvailable() {
        MoveCommand move = choose(emptyGrid(), new int[0], 6, 49);
        assertNotNull(move);
        assertEquals(0, (move.getRow() + move.getCol()) % 2);
    }

    @Test void returnsNoFireWhenEveryCoordinateHasAlreadyBeenSearched() {
        int[][] shots = new int[BattleshipEngine.SIZE][BattleshipEngine.SIZE];
        for (int[] row : shots) Arrays.fill(row, 1);
        assertNull(choose(shots, FLEET, 6, 53));
    }

    @Test void rejectsMalformedObservationsAndMissingRandomSource() {
        assertNull(BattleshipAI.selectFireTarget(null, FLEET, 4, new Random(59)));
        assertNull(BattleshipAI.selectFireTarget(new int[9][BattleshipEngine.SIZE], FLEET, 4, new Random(61)));
        assertNull(BattleshipAI.selectFireTarget(emptyGrid(), FLEET, 4, null));
    }

    @Test void allDifficultyLevelsCompleteAnEngineOnlyMatchWithoutIllegalActions() {
        int[][] sideOne = {{0,0,1},{2,0,1},{4,0,1},{6,0,1},{8,0,1}};
        int[][] sideTwo = {{0,0,2},{0,2,2},{0,4,2},{0,6,2},{0,8,2}};
        for (int difficulty : new int[]{2, 4, 6}) {
            BattleshipEngine game = new BattleshipEngine(new Random(67 + difficulty));
            for (int ship = 0; ship < BattleshipEngine.FLEET_LENGTHS.length; ship++) {
                assertTrue(game.applyMove(MoveCommand.withTargetAt(BattleshipEngine.PLACE_ACTION,
                        sideOne[ship][0], sideOne[ship][1], sideOne[ship][2], ship), 1));
                assertTrue(game.applyMove(MoveCommand.withTargetAt(BattleshipEngine.PLACE_ACTION,
                        sideTwo[ship][0], sideTwo[ship][1], sideTwo[ship][2], ship), 2));
            }
            int actions = 0;
            while (!game.isOver() && actions < 200) {
                int side = game.getCurrentTurn();
                MoveCommand move = BattleshipAI.INSTANCE.decide(game, side, difficulty);
                assertNotNull(move, "difficulty " + difficulty + " should find an unsearched coordinate");
                assertTrue(game.applyMove(move, side), "difficulty " + difficulty + " must submit a legal action");
                actions++;
            }
            assertTrue(game.isOver(), "difficulty " + difficulty + " should finish before either 100-cell board is exhausted");
            assertNotNull(game.getWinner());
        }
    }

    @Test void mediumAndHardFindFleetsWithFewerShotsThanRandomAcrossFixedFleetSeeds() {
        long[] totalShots = new long[3];
        int samples = 40;
        for (int seed = 1; seed <= samples; seed++) {
            int[][] hiddenFleet = randomFleet(seed);
            for (int difficulty : new int[]{2, 4, 6}) {
                totalShots[difficulty / 2 - 1] += shotsToSink(hiddenFleet, difficulty, 10_000L + seed * 10L + difficulty);
            }
        }

        double easyAverage = totalShots[0] / (double) samples;
        double mediumAverage = totalShots[1] / (double) samples;
        double hardAverage = totalShots[2] / (double) samples;
        assertTrue(mediumAverage < easyAverage,
                "medium average " + mediumAverage + " should beat random average " + easyAverage);
        assertTrue(hardAverage < mediumAverage,
                "hard average " + hardAverage + " should beat medium average " + mediumAverage);
    }

    private static MoveCommand choose(int[][] shots, int[] remainingLengths, int difficulty, long seed) {
        return BattleshipAI.selectFireTarget(shots, remainingLengths, difficulty, new Random(seed));
    }

    private static void assertLegalUnsearched(MoveCommand move, int[][] shots) {
        assertNotNull(move);
        assertEquals(BattleshipEngine.FIRE_ACTION, move.getAction());
        assertTrue(move.getRow() >= 0 && move.getRow() < BattleshipEngine.SIZE);
        assertTrue(move.getCol() >= 0 && move.getCol() < BattleshipEngine.SIZE);
        assertEquals(0, shots[move.getRow()][move.getCol()]);
    }

    private static int[][] emptyGrid() { return new int[BattleshipEngine.SIZE][BattleshipEngine.SIZE]; }

    private static int[][] copy(int[][] source) {
        int[][] result = new int[source.length][];
        for (int i = 0; i < source.length; i++) result[i] = source[i].clone();
        return result;
    }

    private static int shotsToSink(int[][] fleet, int difficulty, long seed) {
        int[][] shots = emptyGrid();
        int[] hits = new int[BattleshipEngine.FLEET_LENGTHS.length];
        boolean[] sunk = new boolean[BattleshipEngine.FLEET_LENGTHS.length];
        Random random = new Random(seed);
        int shotsTaken = 0;
        while (true) {
            int[] remaining = new int[FLEET.length];
            int count = 0;
            for (int ship = 0; ship < FLEET.length; ship++) if (!sunk[ship]) remaining[count++] = FLEET[ship];
            if (count == 0) return shotsTaken;
            if (shotsTaken == BattleshipEngine.SIZE * BattleshipEngine.SIZE) {
                fail("all 17 ship cells must be found on the 10 x 10 board");
            }
            remaining = Arrays.copyOf(remaining, count);
            MoveCommand move = BattleshipAI.selectFireTarget(shots, remaining, difficulty, random);
            assertNotNull(move);
            int row = move.getRow(), col = move.getCol(), ship = fleet[row][col];
            if (ship >= 0) {
                shots[row][col] = 2;
                if (++hits[ship] == FLEET[ship]) sunk[ship] = true;
            } else {
                shots[row][col] = 1;
            }
            shotsTaken++;
        }
    }

    private static int[][] randomFleet(long seed) {
        Random random = new Random(seed);
        int[][] fleet = new int[BattleshipEngine.SIZE][BattleshipEngine.SIZE];
        for (int[] row : fleet) Arrays.fill(row, -1);
        for (int ship = 0; ship < FLEET.length; ship++) {
            boolean placed = false;
            while (!placed) {
                int orientation = random.nextBoolean() ? BattleshipEngine.HORIZONTAL : BattleshipEngine.VERTICAL;
                int row = random.nextInt(BattleshipEngine.SIZE), col = random.nextInt(BattleshipEngine.SIZE);
                if ((orientation == BattleshipEngine.HORIZONTAL && col + FLEET[ship] > BattleshipEngine.SIZE)
                        || (orientation == BattleshipEngine.VERTICAL && row + FLEET[ship] > BattleshipEngine.SIZE)) continue;
                placed = true;
                for (int offset = 0; offset < FLEET[ship]; offset++) {
                    int r = row + (orientation == BattleshipEngine.VERTICAL ? offset : 0);
                    int c = col + (orientation == BattleshipEngine.HORIZONTAL ? offset : 0);
                    if (fleet[r][c] >= 0) { placed = false; break; }
                }
                if (placed) for (int offset = 0; offset < FLEET[ship]; offset++) {
                    int r = row + (orientation == BattleshipEngine.VERTICAL ? offset : 0);
                    int c = col + (orientation == BattleshipEngine.HORIZONTAL ? offset : 0);
                    fleet[r][c] = ship;
                }
            }
        }
        return fleet;
    }
}
