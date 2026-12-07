package com.gomoku.game;

import com.google.gson.Gson;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/** Normal deals and public actions only: surrender must not pretend that a bomb was drawn. */
class BombCatForfeitTest {
    private static final Gson GSON = new Gson();

    static Stream<Arguments> initialSeats() {
        return IntStream.rangeClosed(2, 8).boxed().flatMap(count ->
                IntStream.rangeClosed(1, count).mapToObj(side -> Arguments.of(count, side)));
    }

    @ParameterizedTest(name = "{0} players, departing seat {1}")
    @MethodSource("initialSeats")
    void surrenderWithAnInitialDefuseDoesNotInventAnExplosionOrAMove(int count, int side) {
        BombCatEngine game = dealtGame(count, 163L + count * 10L + side);
        assertTrue(game.hasCard(side, BombCatEngine.CardType.DEFUSE));
        String before = snapshot(game, count);
        assertFalse(game.forfeit(0));
        assertFalse(game.forfeit(-1));
        assertFalse(game.forfeit(count + 1));
        assertEquals(before, snapshot(game, count), "Invalid seats cannot change a real deal");

        assertTrue(game.forfeit(side));
        assertFalse(game.isActive(side));
        assertTrue(game.getHand(side).isEmpty());
        assertEquals(count - 1, game.getActivePlayerCount());
        assertEquals(0, game.getMoveCount(), "Surrender is a state change, not a card action");
        assertEquals(0, game.getMoveSeq());
        assertTrue(game.getMoveHistory().isEmpty());
        if (count == 2) {
            assertTrue(game.isOver());
            assertEquals(side == 1 ? 2 : 1, game.getWinner());
            assertEquals(List.of(game.getWinner()), game.getWinningSides());
        } else {
            assertFalse(game.isOver());
            assertNull(game.getWinner());
            assertEquals(side == 1 ? 2 : 1, game.getCurrentTurn());
        }
        String after = snapshot(game, count);
        assertFalse(game.forfeit(side));
        assertFalse(game.forfeit(0));
        assertFalse(game.forfeit(count + 1));
        assertEquals(after, snapshot(game, count), "Duplicate and invalid exits are side-effect free");
        if (count == 2) {
            assertFalse(game.forfeit(side == 1 ? 2 : 1));
            assertEquals(after, snapshot(game, count), "A finished game cannot eliminate its survivor");
        }
        List<?> log = log(game);
        assertEquals(1, log.stream().filter(line -> ("玩家" + side + " 退出本局").equals(line)).count());
        assertTrue(log.stream().noneMatch(line -> ("玩家" + side + " 没有拆弹器，出局").equals(line)),
                "A player holding the initial defuse must not be reported as exploding: " + log);
    }

    @Test
    void naturallyDrawingABombWithoutADefuseStillRecordsTheRealElimination() {
        BombCatEngine game = dealtGame(3, 163L);
        int explosions = 0;
        int steps = 0;
        while (!game.isOver() && steps++ < BombCatEngine.MAX_MOVES) {
            int actor = game.getCurrentTurn();
            boolean hadDefuse = game.hasCard(actor, BombCatEngine.CardType.DEFUSE);
            boolean reinserting = game.getPendingReinsertSide() != 0;
            int action = reinserting ? BombCatEngine.REINSERT_TOP : BombCatEngine.DRAW_ACTION;
            assertTrue(game.applyMove(MoveCommand.action(action), actor));
            if (!game.isActive(actor)) {
                explosions++;
                assertFalse(reinserting);
                assertFalse(hadDefuse);
                assertTrue(log(game).contains("玩家" + actor + " 没有拆弹器，出局"));
                assertFalse(log(game).contains("玩家" + actor + " 退出本局"));
            }
        }
        assertTrue(game.isOver(), "Normal draws and legal reinserts must finish without a synthetic move cap");
        assertEquals(2, explosions);
        assertNotNull(game.getWinner());
        assertTrue(game.isActive(game.getWinner()));
        assertEquals(1, game.getActivePlayerCount());
        assertTrue(steps < BombCatEngine.MAX_MOVES);
        assertEquals(game.getMoveCount(), game.getMoveSeq());
    }

    private static BombCatEngine dealtGame(int count, long seed) {
        BombCatEngine game = new BombCatEngine(new Random(seed));
        game.configurePlayers(count);
        game.reset();
        for (int side = 1; side <= count; side++) game.setPlayerName(side, "玩家" + side);
        return game;
    }

    private static List<?> log(BombCatEngine game) {
        return (List<?>) ((Map<?, ?>) game.getViewState(0)).get("log");
    }

    private static String snapshot(BombCatEngine game, int count) {
        List<Object> state = new ArrayList<>();
        for (int viewer = 0; viewer <= count; viewer++) state.add(game.getViewState(viewer));
        state.add(game.getMoveHistory());
        state.add(game.getMoveSeq());
        return GSON.toJson(state);
    }
}
