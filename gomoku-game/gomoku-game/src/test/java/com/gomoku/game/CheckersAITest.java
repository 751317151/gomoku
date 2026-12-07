package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.lang.reflect.Field;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class CheckersAITest {
    @Test
    void hardSearchAvoidsCenterMoveThatAllowsAnImmediateCapture() throws Exception {
        CheckersBoard board = sparseBoard();
        set(board, 5, 4, 11);
        set(board, 3, 2, 21);
        int[][] before = board.getBoardSnapshot();

        int[] move = CheckersAI.INSTANCE.getBestMove(board, 1, 6);

        assertNotNull(move);
        assertTrue(board.isLegalMove(move[0], move[1], move[2], move[3], 1));
        assertArrayEquals(new int[]{5, 4, 4, 5}, move,
                "hard AI should choose the safe diagonal instead of the more central capturable square");
        assertArrayEquals(before, board.getBoardSnapshot(), "search must not mutate the live game");
    }

    @Test
    void aiReturnsOnlyLegalMovesAtEachDifficulty() {
        for (int difficulty : new int[]{2, 4, 6}) {
            CheckersBoard board = new CheckersBoard();
            int[] move = CheckersAI.INSTANCE.getBestMove(board, 1, difficulty);
            assertNotNull(move, "difficulty " + difficulty);
            assertEquals(4, move.length);
            assertTrue(board.isLegalMove(move[0], move[1], move[2], move[3], 1));
        }
    }

    @Test
    void aiContinuesAForcedMultiCaptureFromTheCurrentChainPiece() throws Exception {
        CheckersBoard board = sparseBoard();
        set(board, 5, 2, 11);
        set(board, 4, 3, 21);
        set(board, 2, 5, 21);
        assertTrue(board.placeStone(5, 2, 3, 4, 1));
        assertEquals(1, board.getCurrentTurn());
        assertArrayEquals(new int[]{3, 4}, board.getChainFrom());
        int[][] before = board.getBoardSnapshot();
        int moveCount = board.getMoveCount();

        int[] move = CheckersAI.INSTANCE.getBestMove(board, 1, 6);

        assertArrayEquals(new int[]{3, 4, 1, 6}, move);
        assertTrue(board.isLegalMove(move[0], move[1], move[2], move[3], 1));
        assertArrayEquals(before, board.getBoardSnapshot(), "look-ahead must not alter the live chain");
        assertEquals(moveCount, board.getMoveCount());
        assertArrayEquals(new int[]{3, 4}, board.getChainFrom());
    }

    @Test
    void searchHorizonResolvesAForcedCaptureBeforeStaticEvaluation() throws Exception {
        CheckersBoard board = sparseBoard();
        set(board, 4, 3, 11);
        set(board, 3, 2, 21);
        board.forceTurnForTest(2);

        Method search = CheckersAI.class.getDeclaredMethod(
                "search", CheckersBoard.class, int.class, int.class, int.class, int.class, int.class);
        search.setAccessible(true);
        int score = (int) search.invoke(CheckersAI.INSTANCE, board, 2, 1, 0, -2_000_000, 2_000_000);

        assertTrue(score < -100_000,
                "the horizon side has a compulsory winning capture and must not be statically evaluated");
        assertEquals(2, board.getCurrentTurn(), "horizon extension must not mutate the live board");
        assertEquals(0, board.getMoveCount());
    }

    @Test
    void moveOrderingPrioritizesCapturingAKingAndKeepsTheMinimizingPerspective() throws Exception {
        CheckersBoard board = sparseBoard();
        set(board, 5, 0, 11);
        set(board, 4, 1, 22);
        set(board, 5, 4, 11);
        set(board, 4, 5, 21);
        List<int[]> moves = board.getLegalMovesFor(1);
        assertEquals(2, moves.size());

        List<int[]> forRed = CheckersAI.orderMoves(board, moves, 1, 1, true);
        List<int[]> forBlack = CheckersAI.orderMoves(board, moves, 1, 2, false);

        assertArrayEquals(new int[]{5, 0, 3, 2, 1}, forRed.get(0));
        assertArrayEquals(new int[]{5, 0, 3, 2, 1}, forBlack.get(0));
        assertArrayEquals(new int[]{5, 0, 3, 2, 1}, moves.get(0),
                "ordering must use a copy and leave the engine's legal move list intact");
    }

    @Test
    void moveOrderingPrioritizesPromotionBeforeQuietPositionalMoves() throws Exception {
        CheckersBoard board = sparseBoard();
        set(board, 1, 0, 11);
        set(board, 5, 4, 11);
        set(board, 2, 7, 21);
        List<int[]> moves = board.getLegalMovesFor(1);

        List<int[]> ordered = CheckersAI.orderMoves(board, moves, 1, 1, true);

        assertEquals(3, moves.size());
        assertArrayEquals(new int[]{1, 0, 0, 1, 0}, ordered.get(0));
    }

    private static CheckersBoard sparseBoard() {
        CheckersBoard board = new CheckersBoard();
        board.resetTurnForTest();
        return board;
    }

    private static void set(CheckersBoard board, int row, int col, int piece) throws Exception {
        Field field = CheckersBoard.class.getDeclaredField("board");
        field.setAccessible(true);
        ((int[][]) field.get(board))[row][col] = piece;
    }
}
