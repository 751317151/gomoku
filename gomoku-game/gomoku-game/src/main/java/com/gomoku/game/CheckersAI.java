package com.gomoku.game;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/** 西洋跳棋 AI：按难度做浅层或 alpha-beta 搜索，并在搜索副本中完整执行强制连吃。 */
public final class CheckersAI implements GameAI {
    static final CheckersAI INSTANCE = new CheckersAI();
    private static final int WIN_SCORE = 1_000_000;
    private static final int MAN_SCORE = 100;
    private static final int KING_SCORE = 180;
    /** 棋盘最多 24 枚棋子；每个吃子段至少移除一枚，足以穷尽捕获交换。 */
    private static final int MAX_CAPTURE_EXTENSION = 24;

    private CheckersAI() {}

    @Override
    public int[] getBestMove(BoardGameEngine engine, int side, int difficulty) {
        if (!(engine instanceof CheckersBoard)) return null;
        CheckersBoard checkers = (CheckersBoard) engine;
        List<int[]> moves = checkers.getLegalMovesFor(side);
        if (moves.isEmpty()) return null;

        int depth = searchDepth(difficulty);
        int bestScore = Integer.MIN_VALUE;
        int[] best = null;
        int alpha = -WIN_SCORE * 2;
        int beta = WIN_SCORE * 2;
        for (int[] move : orderMoves(checkers, moves, side, side, true)) {
            CheckersBoard child = checkers.copyForSearch();
            if (!child.placeStone(move[0], move[1], move[2], move[3], side)) continue;

            int nextDepth = depth - (child.getCurrentTurn() == side && !child.isOver() ? 0 : 1);
            int score = search(child, child.getCurrentTurn(), side, nextDepth, alpha, beta);
            if (difficulty <= 2) score += ThreadLocalRandom.current().nextInt(0, 121);

            if (score > bestScore || (score == bestScore && ThreadLocalRandom.current().nextBoolean())) {
                bestScore = score;
                best = move;
            }
            alpha = Math.max(alpha, bestScore);
        }
        return best == null ? null : new int[]{best[0], best[1], best[2], best[3]};
    }

    private static int searchDepth(int difficulty) {
        if (difficulty <= 2) return 1;
        if (difficulty <= 4) return 3;
        return 5;
    }

    private int search(CheckersBoard board, int sideToMove, int perspective, int remainingDepth,
                       int alpha, int beta) {
        return search(board, sideToMove, perspective, remainingDepth, alpha, beta, MAX_CAPTURE_EXTENSION);
    }

    private int search(CheckersBoard board, int sideToMove, int perspective, int remainingDepth,
                       int alpha, int beta, int captureExtensionsLeft) {
        if (board.isOver()) return terminalScore(board, perspective, remainingDepth);

        List<int[]> moves = board.getLegalMovesFor(sideToMove);
        if (moves.isEmpty()) return sideToMove == perspective ? -WIN_SCORE : WIN_SCORE;

        // 强制吃子不能视为安静的搜索边界；先搜索完有限的捕获交换。
        boolean forcedCapture = moves.get(0)[4] > 0;
        if (remainingDepth <= 0 && (!forcedCapture || captureExtensionsLeft <= 0)) {
            return evaluate(board, perspective);
        }

        boolean maximizing = sideToMove == perspective;
        int best = maximizing ? -WIN_SCORE * 2 : WIN_SCORE * 2;
        for (int[] move : orderMoves(board, moves, sideToMove, perspective, maximizing)) {
            CheckersBoard child = board.copyForSearch();
            if (!child.placeStone(move[0], move[1], move[2], move[3], sideToMove)) continue;

            // A multi-capture is one turn: search every forced segment before handing control over.
            boolean turnContinues = child.getCurrentTurn() == sideToMove && !child.isOver();
            int nextDepth = remainingDepth <= 0 ? 0 : remainingDepth - (turnContinues ? 0 : 1);
            int nextCaptureExtensions = remainingDepth <= 0
                    ? captureExtensionsLeft - 1 : MAX_CAPTURE_EXTENSION;
            int score = search(child, child.getCurrentTurn(), perspective, nextDepth, alpha, beta,
                    nextCaptureExtensions);
            if (maximizing) {
                best = Math.max(best, score);
                alpha = Math.max(alpha, best);
            } else {
                best = Math.min(best, score);
                beta = Math.min(beta, best);
            }
            if (beta <= alpha) break;
        }
        return best;
    }

    /**
     * Search promising moves first so alpha-beta can cut off weak branches earlier.
     * The score is only an ordering hint; the minimax result still comes from the full search.
     */
    static List<int[]> orderMoves(CheckersBoard board, List<int[]> moves, int sideToMove,
                                 int perspective, boolean maximizing) {
        int[][] cells = board.getBoardSnapshot();
        List<int[]> ordered = new ArrayList<>(moves);
        Comparator<int[]> comparator = Comparator.comparingInt(move ->
                moveOrderScore(cells, move, sideToMove, perspective));
        if (maximizing) comparator = comparator.reversed();
        ordered.sort(comparator);
        return ordered;
    }

    private static int moveOrderScore(int[][] cells, int[] move, int side, int perspective) {
        int piece = cells[move[0]][move[1]];
        if (piece == 0) return Integer.MIN_VALUE;

        int resultingPiece = piece;
        if (piece % 10 == CheckersBoard.MAN
                && ((side == 1 && move[2] == 0)
                || (side == 2 && move[2] == CheckersBoard.ROWS - 1))) {
            resultingPiece = side * 10 + CheckersBoard.KING;
        }

        int score = squareValue(resultingPiece, move[2], move[3])
                - squareValue(piece, move[0], move[1]);
        if (move[4] > 0) {
            int captured = cells[(move[0] + move[2]) / 2][(move[1] + move[3]) / 2];
            score += captured % 10 == CheckersBoard.KING ? KING_SCORE : MAN_SCORE;
            if (captured != 0 && countPieces(cells, side == 1 ? 2 : 1) == 1) {
                score += WIN_SCORE / 2;
            }
        }
        return side == perspective ? score : -score;
    }

    private static int squareValue(int piece, int row, int col) {
        int side = piece / 10;
        int type = piece % 10;
        int value = type == CheckersBoard.KING ? KING_SCORE : MAN_SCORE;
        if (type == CheckersBoard.MAN) {
            int advancement = side == 1 ? CheckersBoard.ROWS - 1 - row : row;
            value += advancement * 4;
        }
        value += Math.max(0, 6 - Math.abs(3 - row) - Math.abs(3 - col)) * 2;
        return value;
    }

    private static int countPieces(int[][] cells, int side) {
        int count = 0;
        for (int[] row : cells) {
            for (int piece : row) {
                if (piece != 0 && piece / 10 == side) count++;
            }
        }
        return count;
    }

    private int terminalScore(CheckersBoard board, int perspective, int remainingDepth) {
        Integer winner = board.getWinner();
        if (winner == null) return 0;
        int value = WIN_SCORE + Math.max(0, remainingDepth);
        return winner == perspective ? value : -value;
    }

    private int evaluate(CheckersBoard board, int perspective) {
        int score = 0;
        int[][] cells = board.getBoardSnapshot();
        for (int row = 0; row < CheckersBoard.ROWS; row++) {
            for (int col = 0; col < CheckersBoard.COLS; col++) {
                int piece = cells[row][col];
                if (piece == 0) continue;

                int side = piece / 10;
                int value = squareValue(piece, row, col);
                score += side == perspective ? value : -value;
            }
        }
        return score;
    }

    /** 连吃时判断是否还能继续吃（房间只需要 AI 返回下一段）。 */
    boolean mustContinue(CheckersBoard board, int side) {
        return !board.getLegalMovesFor(side).isEmpty();
    }
}
