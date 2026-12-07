package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.*;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class HighCardRoomTest {
    @Test void broadcastsAndReconnectsProtectUnrevealedAceFromPeersAndSpectator() {
        try (Table table = new Table(4)) {
            Player watcher = table.spectator(); table.channels.forEach(HighCardRoomTest::drain);
            String version = table.sync(1).getRoomData().getActionVersion();
            assertTrue(table.move(1, MoveCommand.withTarget(100, 1, 8), version));
            assertEquals(version, table.sync(2).getRoomData().getActionVersion());
            assertPrivate(view(table.sync(1)), 1, false);
            assertPrivate(view(table.sync(2)), 2, true);
            assertPrivate(view(table.room.buildSyncDataForReconnect(watcher)), 0, true);
            for (int i = 1; i < table.channels.size(); i++) {
                JsonObject move = drain(table.channels.get(i)).stream().filter(m -> m.get("type").getAsString().equals("GAME_MOVE")).findFirst().orElseThrow();
                assertEquals(-1, move.get("action").getAsInt()); assertEquals(-1, move.get("targetIndex").getAsInt());
                assertEquals(-1, move.get("row").getAsInt()); assertEquals(-1, move.get("col").getAsInt());
                assertPrivate(JsonParser.parseString(move.get("data").getAsString()).getAsJsonObject().getAsJsonObject("view"), i < 4 ? i + 1 : 0, true);
            }
            for (int side = 2; side <= 4; side++) assertTrue(table.move(side, MoveCommand.action(10), version));
            JsonObject publicView = view(table.room.buildSyncDataForReconnect(watcher));
            assertEquals(1, publicView.getAsJsonArray("roundResults").size());
            assertFalse(publicView.getAsJsonArray("players").get(0).getAsJsonObject().get("aceAvailable").getAsBoolean());
            assertEquals(16, publicView.getAsJsonArray("players").get(0).getAsJsonObject().get("lastEffectiveChoice").getAsInt());
        }
    }

    @Test void duplicateAndOldRoundCommandsCannotConsumeExtraCardsOrCarryIntoNextRound() {
        try (Table table = new Table(2)) {
            String old = table.sync(1).getRoomData().getActionVersion();
            assertTrue(table.move(1, MoveCommand.action(7), old));
            assertFalse(table.move(1, MoveCommand.withTarget(100, 1, 8), old));
            assertEquals(7, view(table.sync(1)).getAsJsonArray("players").get(0).getAsJsonObject().get("choice").getAsInt());
            assertTrue(table.move(2, MoveCommand.action(3), old));
            String current = table.sync(1).getRoomData().getActionVersion(); assertNotEquals(old, current);
            assertFalse(table.move(1, MoveCommand.action(9), old));
            assertEquals(2, table.room.getEngine().getMoveSeq());
            assertTrue(table.move(1, MoveCommand.withTarget(100, 1, 8), current));
            GameSyncDto restored = table.sync(1);
            assertEquals(true, view(restored).getAsJsonArray("players").get(0).getAsJsonObject().get("aceChoice").getAsBoolean());
            assertFalse(table.move(1, MoveCommand.action(9), current));
        }
    }

    @Test void naturalFiveRoundFinishKeepsAceHistoryAndDoublePointTieInSync() {
        try (Table table = new Table(2)) {
            for (int round = 1; round <= 5; round++) {
                String version = table.sync(1).getRoomData().getActionVersion();
                MoveCommand command = round == 5 ? MoveCommand.withTarget(100, 1, 10) : MoveCommand.action(round);
                assertTrue(table.move(1, command, version)); assertTrue(table.move(2, command, version));
            }
            GameSyncDto sync = table.sync(1);
            assertEquals(GameRoom.State.FINISHED, table.room.getState()); assertNotNull(sync.getGameOver());
            JsonObject data = JsonParser.parseString(sync.getGameOver().getData()).getAsJsonObject();
            assertEquals("NORMAL", data.get("finishReason").getAsString());
            assertEquals(10, data.getAsJsonArray("moveHistory").size());
            assertEquals(1, data.getAsJsonArray("moveHistory").get(8).getAsJsonArray().get(3).getAsInt());
            assertEquals(5, view(sync).getAsJsonArray("roundResults").size());
            assertEquals(6, view(sync).getAsJsonArray("players").get(0).getAsJsonObject().get("score").getAsInt());
            assertEquals(2, table.room.getEngine().getWinningSides().size());
        }
    }

    private static JsonObject view(GameSyncDto sync) { return new Gson().toJsonTree(sync.getView()).getAsJsonObject(); }
    private static void assertPrivate(JsonObject view, int own, boolean firstAceAvailable) {
        assertEquals(0, view.getAsJsonArray("roundResults").size());
        for (JsonElement element : view.getAsJsonArray("players")) {
            JsonObject p = element.getAsJsonObject(); boolean self = p.get("side").getAsInt() == own;
            assertEquals(self, p.has("hand")); assertEquals(self, p.has("choice")); assertEquals(self, p.has("aceChoice"));
        }
        assertEquals(firstAceAvailable, view.getAsJsonArray("players").get(0).getAsJsonObject().get("aceAvailable").getAsBoolean());
    }
    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks(); List<JsonObject> messages = new ArrayList<>(); Object message;
        while ((message = channel.readOutbound()) != null) {
            try { if (message instanceof TextWebSocketFrame) messages.add(JsonParser.parseString(((TextWebSocketFrame) message).text()).getAsJsonObject()); }
            finally { ReferenceCountUtil.release(message); }
        }
        return messages;
    }
    private static final class Table implements AutoCloseable {
        final GameRoom room; final List<Player> players = new ArrayList<>(); final List<EmbeddedChannel> channels = new ArrayList<>();
        Table(int count) {
            room = new GameRoom("HIGH-CARD-TEST-" + count, GameType.HIGH_CARD, true, count);
            for (int side = 1; side <= count; side++) {
                EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel);
                Player player = new Player("hc-" + side, "牌手" + side, channel); players.add(player); assertTrue(room.addPlayer(player));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        }
        GameSyncDto sync(int side) { return room.buildSyncDataForReconnect(players.get(side - 1)); }
        boolean move(int side, MoveCommand move, String version) { return room.handleCommand(players.get(side - 1), move, -1, version); }
        Player spectator() {
            EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel); Player p = new Player("hc-watch", "观众", channel); room.addSpectator(p); return p;
        }
        public void close() { room.notifyShutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll); }
    }
}
