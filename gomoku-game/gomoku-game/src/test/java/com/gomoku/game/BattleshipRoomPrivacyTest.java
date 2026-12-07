package com.gomoku.game;

import com.gomoku.model.GameMessage;
import com.gomoku.model.Player;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BattleshipRoomPrivacyTest {
    @Test void placementCoordinatesAndEnemyFleetNeverAppearInLiveRoomMessages() {
        EmbeddedChannel firstChannel = new EmbeddedChannel(), secondChannel = new EmbeddedChannel();
        GameRoom room = new GameRoom("ROOM-BATTLESHIP-PRIVACY", GameType.BATTLESHIP, true, 2);
        Player first = new Player("bs-first", "甲", firstChannel);
        Player second = new Player("bs-second", "乙", secondChannel);
        try {
            assertTrue(room.addPlayer(first));
            assertTrue(room.addPlayer(second));
            drain(firstChannel); drain(secondChannel);

            int[][] firstFleet = {{0,0,1},{2,0,1},{4,0,1},{6,0,1},{8,0,1}};
            int[][] secondFleet = {{0,0,2},{0,2,2},{0,4,2},{0,6,2},{0,8,2}};
            for (int ship = 0; ship < 5; ship++) {
                assertTrue(room.handleCommand(first, place(ship, firstFleet[ship]), -1));
                assertLiveMoveIsPrivate(firstChannel, secondChannel);
                assertTrue(room.handleCommand(second, place(ship, secondFleet[ship]), -1));
                assertLiveMoveIsPrivate(secondChannel, firstChannel);
            }

            Player shooter = room.getEngine().getCurrentTurn() == first.getStone() ? first : second;
            assertTrue(room.handleCommand(shooter, MoveCommand.actionAt(0, 9, 9), -1));
            EmbeddedChannel shooterChannel = shooter == first ? firstChannel : secondChannel;
            EmbeddedChannel otherChannel = shooter == first ? secondChannel : firstChannel;
            JsonObject shooterMove = lastMove(drain(shooterChannel));
            JsonObject otherMove = lastMove(drain(otherChannel));
            assertEquals(9, shooterMove.get("row").getAsInt());
            assertEquals(9, shooterMove.get("col").getAsInt());
            assertTrue(view(shooterMove).has("ownGrid"));
            assertFalse(view(shooterMove).has("enemyFleet"));
            assertTrue(view(otherMove).has("ownGrid"));
            assertFalse(view(otherMove).has("enemyFleet"));
        } finally {
            room.notifyShutdown();
            firstChannel.finishAndReleaseAll();
            secondChannel.finishAndReleaseAll();
        }
    }

    @Test void realGameMoveBroadcastMarksOnlyFullySunkShipsAndKeepsFleetPositionsHidden() {
        EmbeddedChannel firstChannel = new EmbeddedChannel(), secondChannel = new EmbeddedChannel();
        GameRoom room = new GameRoom("ROOM-BATTLESHIP-SUNK-PRIVACY", GameType.BATTLESHIP, true, 2);
        Player first = new Player("bs-sunk-first", "甲", firstChannel);
        Player second = new Player("bs-sunk-second", "乙", secondChannel);
        try {
            assertTrue(room.addPlayer(first));
            assertTrue(room.addPlayer(second));
            drain(firstChannel); drain(secondChannel);
            int[][] firstFleet = {{0,0,1},{2,0,1},{4,0,1},{6,0,1},{8,0,1}};
            int[][] secondFleet = {{0,0,2},{0,2,2},{0,4,2},{0,6,2},{0,8,2}};
            for (int ship = 0; ship < 5; ship++) {
                assertTrue(room.handleCommand(first, place(ship, firstFleet[ship]), -1));
                drain(firstChannel); drain(secondChannel);
                assertTrue(room.handleCommand(second, place(ship, secondFleet[ship]), -1));
                drain(firstChannel); drain(secondChannel);
            }

            Player shooter = room.getEngine().getCurrentTurn() == first.getStone() ? first : second;
            Player defender = shooter == first ? second : first;
            int[][] fleet = defender == first ? firstFleet : secondFleet;
            EmbeddedChannel shooterChannel = shooter == first ? firstChannel : secondChannel;
            EmbeddedChannel defenderChannel = defender == first ? firstChannel : secondChannel;
            boolean[] expected = new boolean[5];
            for (int offset = 0; offset < BattleshipEngine.FLEET_LENGTHS[0]; offset++) {
                int[] carrier = fleet[0];
                int row = carrier[0] + (carrier[2] == BattleshipEngine.VERTICAL ? offset : 0);
                int col = carrier[1] + (carrier[2] == BattleshipEngine.HORIZONTAL ? offset : 0);
                assertTrue(room.handleCommand(shooter, MoveCommand.actionAt(0, row, col), -1));
                JsonObject shooterMove = lastMove(drain(shooterChannel));
                JsonObject defenderMove = lastMove(drain(defenderChannel));
                expected[0] = offset == BattleshipEngine.FLEET_LENGTHS[0] - 1;
                assertMovePrivacyAndSunkState(shooterMove, defenderMove, defender.getStone(), expected);

                if (offset + 1 < BattleshipEngine.FLEET_LENGTHS[0]) {
                    int missCol = 9 - offset;
                    assertTrue(room.handleCommand(defender, MoveCommand.actionAt(0, 9, missCol), -1));
                    drain(shooterChannel); drain(defenderChannel);
                }
            }
        } finally {
            room.notifyShutdown();
            firstChannel.finishAndReleaseAll();
            secondChannel.finishAndReleaseAll();
        }
    }

    private static void assertMovePrivacyAndSunkState(JsonObject one, JsonObject two, int defender, boolean[] expected) {
        for (JsonObject move : List.of(one, two)) {
            JsonObject state = view(move);
            assertFalse(state.has("enemyFleet"));
            assertFalse(state.has("revealedFleets"));
            assertTrue(state.has("ownGrid"));
            JsonObject player = null;
            for (var seat : state.getAsJsonArray("players")) {
                if (seat.getAsJsonObject().get("side").getAsInt() == defender) player = seat.getAsJsonObject();
            }
            assertNotNull(player);
            assertTrue(player.has("sunkShips"));
            assertEquals(5, player.getAsJsonArray("sunkShips").size());
            for (int ship = 0; ship < expected.length; ship++) {
                assertEquals(expected[ship], player.getAsJsonArray("sunkShips").get(ship).getAsBoolean());
            }
            assertFalse(player.has("shipHits"));
            assertFalse(player.has("shipAt"));
        }
    }

    private static MoveCommand place(int ship, int[] position) {
        return MoveCommand.withTargetAt(BattleshipEngine.PLACE_ACTION, position[0], position[1], position[2], ship);
    }

    private static void assertLiveMoveIsPrivate(EmbeddedChannel actor, EmbeddedChannel opponent) {
        actor.runPendingTasks(); opponent.runPendingTasks();
        JsonObject actorMove = lastMove(drain(actor));
        JsonObject opponentMove = lastMove(drain(opponent));
        for (JsonObject move : List.of(actorMove, opponentMove)) {
            assertEquals(-1, move.get("row").getAsInt(), "deployment row must not be sent in the public header");
            assertEquals(-1, move.get("col").getAsInt(), "deployment column must not be sent in the public header");
            assertFalse(view(move).has("enemyFleet"));
            assertFalse(view(move).has("revealedFleets"));
        }
        assertTrue(view(actorMove).has("ownGrid"));
        assertTrue(view(opponentMove).has("ownGrid"));
    }

    private static JsonObject view(JsonObject message) {
        return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject().getAsJsonObject("view");
    }

    private static JsonObject lastMove(Iterable<JsonObject> messages) {
        JsonObject found = null;
        for (JsonObject message : messages) if (GameMessage.Type.GAME_MOVE.name().equals(message.get("type").getAsString())) found = message;
        assertNotNull(found, "expected a GAME_MOVE frame");
        return found;
    }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object outbound;
        while ((outbound = channel.readOutbound()) != null) {
            try {
                if (outbound instanceof TextWebSocketFrame) {
                    messages.add(JsonParser.parseString(((TextWebSocketFrame) outbound).text()).getAsJsonObject());
                }
            } finally { ReferenceCountUtil.release(outbound); }
        }
        return messages;
    }
}
