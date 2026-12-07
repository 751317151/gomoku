package com.gomoku.game;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.ThreadLocalRandom;

/** 只依据本席射击记录与公开剩余舰长选点，不读取敌舰坐标。 */
public final class BattleshipAI implements GameAI {
    static final BattleshipAI INSTANCE = new BattleshipAI();
    private static final double SCORE_EPSILON = 1e-9;
    private BattleshipAI() {}

    @Override public MoveCommand decide(GameEngine engine, int side, int difficulty) {
        if (!(engine instanceof BattleshipEngine)) return null;
        BattleshipEngine game = (BattleshipEngine) engine;
        if (!game.isAwaitingAction(side)) return null;
        if (game.simultaneousTurn()) {
            List<int[]> placements = game.getLegalPlacements(side);
            if (placements.isEmpty()) return null;
            int[] choice = placements.get(ThreadLocalRandom.current().nextInt(placements.size()));
            return MoveCommand.withTargetAt(BattleshipEngine.PLACE_ACTION, choice[0], choice[1],
                    choice[2], game.getNextShipIndex());
        }

        return selectFireTarget(game.getShotsSnapshot(side), game.getRemainingFleetLengths(3 - side),
                difficulty, ThreadLocalRandom.current());
    }

    static MoveCommand selectFireTarget(int[][] shots, int[] remainingLengths, int difficulty, Random random) {
        if (!isShotGrid(shots) || random == null) return null;
        List<int[]> unsearched = unsearchedCells(shots);
        if (unsearched.isEmpty()) return null;

        if (difficulty <= 2) return fire(randomPick(unsearched, random));
        if (difficulty <= 4) return mediumTarget(shots, unsearched, random);

        double[][] scores = placementScores(shots, remainingLengths);
        double highest = 0;
        List<int[]> best = new ArrayList<>();
        for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
            if (shots[row][col] != 0 || scores[row][col] <= 0) continue;
            if (scores[row][col] > highest + SCORE_EPSILON) {
                highest = scores[row][col];
                best.clear();
                best.add(new int[]{row, col});
            } else if (Math.abs(scores[row][col] - highest) <= SCORE_EPSILON) {
                best.add(new int[]{row, col});
            }
        }
        return fire(randomPick(best.isEmpty() ? mediumCandidates(shots, unsearched) : best, random));
    }

    private static MoveCommand mediumTarget(int[][] shots, List<int[]> unsearched, Random random) {
        List<int[]> adjacent = adjacentToHits(shots);
        return fire(randomPick(adjacent.isEmpty() ? mediumCandidates(shots, unsearched) : adjacent, random));
    }

    private static List<int[]> mediumCandidates(int[][] shots, List<int[]> unsearched) {
        List<int[]> checkerboard = new ArrayList<>();
        for (int[] cell : unsearched) if ((cell[0] + cell[1]) % 2 == 0) checkerboard.add(cell);
        return checkerboard.isEmpty() ? unsearched : checkerboard;
    }

    private static List<int[]> adjacentToHits(int[][] shots) {
        List<int[]> result = new ArrayList<>();
        boolean[][] added = new boolean[BattleshipEngine.SIZE][BattleshipEngine.SIZE];
        for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
            if (shots[row][col] != 2) continue;
            addUnsearched(shots, added, result, row - 1, col);
            addUnsearched(shots, added, result, row + 1, col);
            addUnsearched(shots, added, result, row, col - 1);
            addUnsearched(shots, added, result, row, col + 1);
        }
        return result;
    }

    private static void addUnsearched(int[][] shots, boolean[][] added, List<int[]> result, int row, int col) {
        if (row < 0 || row >= BattleshipEngine.SIZE || col < 0 || col >= BattleshipEngine.SIZE
                || shots[row][col] != 0 || added[row][col]) return;
        added[row][col] = true;
        result.add(new int[]{row, col});
    }

    private static List<int[]> unsearchedCells(int[][] shots) {
        List<int[]> result = new ArrayList<>();
        for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
            if (shots[row][col] == 0) result.add(new int[]{row, col});
        }
        return result;
    }

    /** Placement likelihood over legal remaining ship lengths and public misses/hits. */
    private static double[][] placementScores(int[][] shots, int[] remainingLengths) {
        double[][] scores = new double[BattleshipEngine.SIZE][BattleshipEngine.SIZE];
        if (remainingLengths == null) return scores;
        for (int length : remainingLengths) {
            if (length < 2 || length > BattleshipEngine.SIZE) continue;
            double totalWeight = 0;
            for (int orientation : new int[]{BattleshipEngine.HORIZONTAL, BattleshipEngine.VERTICAL}) {
                for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
                    totalWeight += placementWeight(shots, row, col, orientation, length);
                }
            }
            if (totalWeight == 0) continue;
            for (int orientation : new int[]{BattleshipEngine.HORIZONTAL, BattleshipEngine.VERTICAL}) {
                for (int row = 0; row < BattleshipEngine.SIZE; row++) for (int col = 0; col < BattleshipEngine.SIZE; col++) {
                    double weight = placementWeight(shots, row, col, orientation, length);
                    if (weight == 0) continue;
                    double share = weight / totalWeight;
                    for (int offset = 0; offset < length; offset++) {
                        int r = row + (orientation == BattleshipEngine.VERTICAL ? offset : 0);
                        int c = col + (orientation == BattleshipEngine.HORIZONTAL ? offset : 0);
                        if (shots[r][c] == 0) scores[r][c] += share;
                    }
                }
            }
        }
        return scores;
    }

    private static double placementWeight(int[][] shots, int row, int col, int orientation, int length) {
        if ((orientation == BattleshipEngine.HORIZONTAL && col + length > BattleshipEngine.SIZE)
                || (orientation == BattleshipEngine.VERTICAL && row + length > BattleshipEngine.SIZE)) return 0;
        int hits = 0;
        for (int offset = 0; offset < length; offset++) {
            int r = row + (orientation == BattleshipEngine.VERTICAL ? offset : 0);
            int c = col + (orientation == BattleshipEngine.HORIZONTAL ? offset : 0);
            if (shots[r][c] == 1) return 0;
            if (shots[r][c] == 2) hits++;
            else if (shots[r][c] != 0) return 0;
        }
        return 1 + 3.0 * hits;
    }

    private static boolean isShotGrid(int[][] shots) {
        if (shots == null || shots.length != BattleshipEngine.SIZE) return false;
        for (int[] row : shots) if (row == null || row.length != BattleshipEngine.SIZE) return false;
        return true;
    }

    private static int[] randomPick(List<int[]> cells, Random random) {
        return cells.isEmpty() ? null : cells.get(random.nextInt(cells.size()));
    }

    private static MoveCommand fire(int[] target) {
        return target == null ? null : MoveCommand.actionAt(BattleshipEngine.FIRE_ACTION, target[0], target[1]);
    }
}
