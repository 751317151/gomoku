package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class LiarsDiceRoomTest {
    @Test void reconnectRetainsPrivateDiceAndRejectsAnOldBidVersion() {
        try (Table table = new Table(4)) {
            GameRoom room = table.room;
            LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
            GameSyncDto initial = room.buildSyncDataForReconnect(table.players.get(0));
            assertEquals("LIARS_DICE", initial.getGameType());
            assertNull(initial.getBoard());
            assertPrivateDice(initial, 1);
            assertPrivateDice(room.buildSyncDataForReconnect(table.players.get(1)), 2);
            assertPrivateDice(room.buildSyncDataForReconnect(table.spectator()), 0);
            String version = initial.getRoomData().getActionVersion();
            int[] dice = engine.getDice(1);
            assertFalse(room.handleCommand(table.players.get(0), MoveCommand.action(0), -1, version));
            assertTrue(room.handleCommand(table.players.get(0), MoveCommand.action(11), -1, version));
            GameSyncDto restored = room.buildSyncDataForReconnect(table.players.get(0));
            assertArrayEquals(dice, engine.getDice(1));
            assertEquals(1, restored.getMoveSeq());
            assertEquals(2, restored.getRoomData().getCurrentTurn());
            assertPrivateDice(restored, 1);
            String next = restored.getRoomData().getActionVersion();
            assertNotEquals(version, next);
            assertFalse(room.handleCommand(table.players.get(1), MoveCommand.action(12), -1, version));
            assertEquals(1, engine.getMoveSeq());
            assertTrue(room.handleCommand(table.players.get(1), MoveCommand.action(12), -1, next));
            assertEquals(2, engine.getMoveSeq());
        }
    }

    @Test void aLostLastDieSkipsTheEliminatedSeatAndOnlyTheNextActorLosesTime() {
        try (Table table = new Table(3)) {
            GameRoom room = table.room;
            LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
            engine.setDiceForTest(1, 6);
            engine.setDiceForTest(2, 1);
            engine.setDiceForTest(3, 2);
            assertTrue(room.handleCommand(table.players.get(0), MoveCommand.action(36), -1));
            assertTrue(room.handleCommand(table.players.get(1), MoveCommand.action(0), -1));
            assertFalse(engine.isActive(1));
            assertEquals(2, engine.getCurrentTurn());
            assertEquals(2, engine.getRound());
            assertEquals(GameRoom.State.PLAYING, room.getState());
            GameSyncDto sync = room.buildSyncDataForReconnect(table.players.get(1));
            assertEquals(30, sync.getTimers().get("stepTime"));
            assertPrivateDice(sync, 2);
            assertFalse(room.handleCommand(table.players.get(0), MoveCommand.action(11), -1, sync.getRoomData().getActionVersion()));
            assertEquals(2, engine.getMoveSeq());
            ReflectionTestUtils.setField(room, "totalTimeLeft", new int[]{590, 580, 570});
            ReflectionTestUtils.invokeMethod(room, "tickTimers");
            assertArrayEquals(new int[]{590, 579, 570}, (int[]) ReflectionTestUtils.getField(room, "totalTimeLeft"));
            assertEquals(29, room.buildSyncDataForReconnect(table.players.get(1)).getTimers().get("stepTime"));
            Map<?, ?> reveal = (Map<?, ?>) ((Map<?, ?>) sync.getView()).get("lastReveal");
            assertEquals(1, reveal.get("actual"));
            assertEquals(1, reveal.get("loser"));
            assertEquals(0, reveal.get("remaining"));
        }
    }

    @Test void departuresResetTheBidAndKeepFinalHistoryAndEffectsAligned() {
        try (Table table = new Table(4)) {
            GameRoom room = table.room;
            LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
            assertTrue(room.handleCommand(table.players.get(0), MoveCommand.action(11), -1));
            room.removePlayer(table.players.get(1));
            assertEquals(2, engine.getMoveSeq());
            assertEquals(0, engine.getBidQuantity());
            assertEquals(3, engine.getCurrentTurn());
            assertFalse(engine.isActive(2));
            assertEquals(2, engine.getMoveHistory().get(1)[1]);
            String version = room.buildSyncDataForReconnect(table.players.get(2)).getRoomData().getActionVersion();
            assertFalse(room.handleCommand(table.players.get(1), MoveCommand.action(11), -1, version));
            room.removePlayer(table.players.get(0));
            room.removePlayer(table.players.get(2));
            assertEquals(GameRoom.State.FINISHED, room.getState());
            assertEquals(4, engine.getWinner());
            assertEquals(4, engine.getMoveSeq());
            GameSyncDto finished = room.buildSyncDataForReconnect(table.players.get(3));
            assertNotNull(finished.getGameOver());
            JsonObject result = JsonParser.parseString(finished.getGameOver().getData()).getAsJsonObject();
            assertEquals(4, result.getAsJsonArray("moveHistory").size());
            assertEquals(4, result.getAsJsonArray("moveEffects").size());
        }
    }

    @Test void aNaturallyEliminatedPlayerMayLeaveWithoutEndingTheGame() {
        assertEliminatedDepartureIsHarmless("leave");
    }

    @Test void aNaturallyEliminatedPlayerMayDisconnectWithoutEndingTheGame() {
        assertEliminatedDepartureIsHarmless("disconnect");
    }

    @Test void aNaturallyEliminatedPlayerMaySurrenderWithoutChangingTheFinishReason() {
        assertEliminatedDepartureIsHarmless("surrender");
    }

    @Test void aDepartureBeforeNaturalVictoryDoesNotPolluteTheFinalReason() {
        try (Table table = new Table(3)) {
            GameRoom room = table.room;
            LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
            room.removePlayer(table.players.get(0));
            assertEquals(GameRoom.State.PLAYING, room.getState());
            assertEquals("NORMAL", String.valueOf(ReflectionTestUtils.getField(room, "finishReason")));
            engine.setDiceForTest(2, 6);
            engine.setDiceForTest(3, 1);
            assertTrue(room.handleCommand(table.players.get(1), MoveCommand.action(26), -1));
            assertTrue(room.handleCommand(table.players.get(2), MoveCommand.action(0), -1));
            assertEquals(GameRoom.State.FINISHED, room.getState());
            assertEquals(3, engine.getWinner());
            JsonObject result = JsonParser.parseString(room.buildSyncDataForReconnect(table.players.get(2)).getGameOver().getData()).getAsJsonObject();
            assertEquals("NORMAL", result.get("finishReason").getAsString());
            assertEquals(3, result.getAsJsonArray("moveHistory").size());
            assertEquals(3, result.getAsJsonArray("moveEffects").size());
        }
    }

    @Test void theLastOpponentLeavingBroadcastsFinalViewBeforeGameOver() {
        try (Table table = new Table(2)) {
            EmbeddedChannel winnerChannel = table.channels.get(0);
            readMessages(winnerChannel);
            table.room.removePlayer(table.players.get(1));
            List<JsonObject> messages = readMessages(winnerChannel);
            int moveIndex = -1, overIndex = -1;
            JsonObject finalMove = null;
            for (int index = 0; index < messages.size(); index++) {
                JsonObject message = messages.get(index);
                if ("GAME_MOVE".equals(message.get("type").getAsString())) { moveIndex = index; finalMove = message; }
                if ("GAME_OVER".equals(message.get("type").getAsString())) overIndex = index;
            }
            assertNotNull(finalMove);
            assertTrue(moveIndex >= 0 && overIndex > moveIndex);
            JsonObject data = JsonParser.parseString(finalMove.get("data").getAsString()).getAsJsonObject();
            assertTrue(data.getAsJsonObject("view").get("over").getAsBoolean());
            assertEquals(1, finalMove.get("moveSeq").getAsInt());
            assertEquals(1, data.getAsJsonObject("view").get("winner").getAsInt());
            JsonObject result = JsonParser.parseString(messages.get(overIndex).get("data").getAsString()).getAsJsonObject();
            assertEquals("LEFT", result.get("finishReason").getAsString());
            assertEquals(1, result.getAsJsonArray("moveHistory").size());
            assertEquals(1, result.getAsJsonArray("moveEffects").size());
        }
    }

    private static List<JsonObject> readMessages(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object message;
        while ((message = channel.readOutbound()) != null) {
            try {
                if (message instanceof TextWebSocketFrame) messages.add(JsonParser.parseString(((TextWebSocketFrame) message).text()).getAsJsonObject());
            } finally { ReferenceCountUtil.release(message); }
        }
        return messages;
    }

    private static void assertEliminatedDepartureIsHarmless(String departure) {
        try (Table table = new Table(3)) {
            GameRoom room = table.room;
            LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
            engine.setDiceForTest(1, 6);
            engine.setDiceForTest(2, 1);
            engine.setDiceForTest(3, 2);
            assertTrue(room.handleCommand(table.players.get(0), MoveCommand.action(36), -1));
            assertTrue(room.handleCommand(table.players.get(1), MoveCommand.action(0), -1));
            assertFalse(engine.isActive(1));
            Gson gson = new Gson();
            String before = gson.toJson(engine.getViewState(2));
            if ("disconnect".equals(departure)) ReflectionTestUtils.invokeMethod(room, "handleForfeit", table.players.get(0),
                    GameRoom.FinishReason.DISCONNECT, "连接断线");
            else if ("surrender".equals(departure)) room.surrender(table.players.get(0));
            else room.removePlayer(table.players.get(0));
            assertEquals(GameRoom.State.PLAYING, room.getState());
            assertFalse(engine.isOver());
            assertEquals(2, engine.getMoveSeq());
            assertEquals(before, gson.toJson(engine.getViewState(2)));
            assertEquals("NORMAL", String.valueOf(ReflectionTestUtils.getField(room, "finishReason")));
            assertNull(room.buildSyncDataForReconnect(table.players.get(1)).getGameOver());
        }
    }

    private static void assertPrivateDice(GameSyncDto sync, int viewer) {
        Map<?, ?> view = (Map<?, ?>) sync.getView();
        for (Object entry : (List<?>) view.get("players")) {
            Map<?, ?> player = (Map<?, ?>) entry;
            assertEquals(viewer == ((Number) player.get("side")).intValue(), player.containsKey("dice"));
        }
        if (viewer == 0) {
            assertEquals(false, view.get("canBid"));
            assertEquals(false, view.get("canChallenge"));
            assertTrue(((List<?>) view.get("legalBids")).isEmpty());
        }
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final List<Player> players = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();
        Table(int count) {
            room = new GameRoom("LIARS-ROOM-" + count, GameType.LIARS_DICE, true, count);
            for (int side = 1; side <= count; side++) {
                EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel);
                Player player = new Player("liars-" + side, "骰手" + side, channel); players.add(player);
                assertTrue(room.addPlayer(player));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        }
        Player spectator() {
            EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel);
            Player spectator = new Player("liars-watch", "观众", channel);
            room.addSpectator(spectator);
            return spectator;
        }
        public void close() {
            room.notifyShutdown();
            channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        }
    }
}
