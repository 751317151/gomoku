package com.gomoku.game;

import com.gomoku.model.Player;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Real room commands and four recipient views, without injected cards or histories. */
class DoudizhuRedealRoomTest {
    @Test
    void twoAllNoBidRedealsThenFullGameKeepNamesVersionsAndPrivateBroadcasts() throws IOException {
        try (Table table = new Table("DDZ-REDEAL-FULL")) {
            for (int action = 0; action < 6; action++) table.noBid();
            assertTrue(table.game.isBidding());
            assertEquals(1, table.game.getCurrentTurn());
            assertEquals(6, table.game.getMoveSeq());
            for (int side = 1; side <= 3; side++) assertEquals(17, table.game.getHandCount(side));
            int[] difficulties = {2, 4, 6};
            while (!table.game.isOver() && table.game.getMoveCount() < 500) {
                int side = table.game.getCurrentTurn();
                // Per-seat decisions exercise the command contract; GameRoom itself has one shared AI difficulty.
                MoveCommand command = DoudizhuAI.INSTANCE.decide(table.game, side, difficulties[side - 1]);
                List<Integer> indices = DoudizhuAI.pendingIndices();
                assertNotNull(command);
                if (command.getAction() == DoudizhuEngine.PLAY_MARKER) {
                    assertTrue(table.room.playDoudizhu(table.players.get(side - 1), indices, null));
                } else {
                    assertTrue(indices.isEmpty());
                    assertTrue(table.room.handleCommand(table.players.get(side - 1), command, -1));
                }
                table.readAcceptedMove();
            }
            assertTrue(table.game.isOver());
            assertNotNull(table.game.getWinner(), "The real redealt game must finish normally, before the limit");
            table.assertTerminalBroadcast("NORMAL");
            table.writeReport("doudizhu-redeal-room.json", 6);
        }
    }

    @Test
    void continuousAllNoBidLimitFinishesRoomAndBroadcastsPrivateDrawToEveryRecipient() throws IOException {
        try (Table table = new Table("DDZ-REDEAL-LIMIT")) {
            for (int action = 0; !table.game.isOver() && action < 502; action++) {
                assertDoesNotThrow(table::noBid, "Accepted no-bid actions must not break room settlement");
            }
            assertTrue(table.game.isOver());
            assertEquals(500, table.game.getMoveCount());
            assertNull(table.game.getWinner());
            assertEquals(List.of(), table.game.getWinningSides());
            table.assertTerminalBroadcast("DRAW");
            for (Player player : table.players) {
                assertFalse(table.room.handleCommand(player, MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), -1));
            }
            assertEquals(500, table.game.getMoveSeq());
            table.writeReport("doudizhu-redeal-limit-room.json", 500);
        }
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final DoudizhuEngine game;
        final Player spectator;
        final List<Player> players = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();
        final List<JsonObject> terminal = new ArrayList<>();
        int acceptedMoves, checkedViews;

        Table(String id) {
            room = new GameRoom(id, GameType.DOUDIZHU, true, 3);
            for (int side = 1; side <= 3; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                channels.add(channel);
                Player player = new Player(id + "-" + side, "重发牌玩家" + side, channel);
                players.add(player);
                assertTrue(room.addPlayer(player));
                terminal.add(null);
            }
            EmbeddedChannel spectatorChannel = new EmbeddedChannel();
            channels.add(spectatorChannel);
            spectator = new Player(id + "-watcher", "观战者", spectatorChannel);
            room.addSpectator(spectator);
            terminal.add(null);
            game = (DoudizhuEngine) room.getEngine();
            for (EmbeddedChannel channel : channels) drain(channel);
        }

        void noBid() {
            Player actor = players.get(game.getCurrentTurn() - 1);
            assertTrue(room.handleCommand(actor, MoveCommand.action(DoudizhuEngine.NO_BID_ACTION), -1));
            readAcceptedMove();
        }

        void readAcceptedMove() {
            acceptedMoves++;
            assertEquals(acceptedMoves, game.getMoveSeq());
            assertEquals(acceptedMoves, game.getMoveCount());
            for (int recipient = 0; recipient < channels.size(); recipient++) {
                List<JsonObject> messages = drain(channels.get(recipient));
                List<JsonObject> moves = new ArrayList<>();
                for (JsonObject message : messages) {
                    String type = message.get("type").getAsString();
                    if ("GAME_MOVE".equals(type)) moves.add(message);
                    if ("GAME_OVER".equals(type)) {
                        assertNull(terminal.get(recipient), "Only one terminal broadcast per recipient");
                        terminal.set(recipient, message);
                    }
                }
                assertEquals(1, moves.size(), "One accepted action must produce one MOVE per recipient");
                JsonObject move = moves.get(0);
                assertEquals(acceptedMoves, move.get("moveSeq").getAsInt());
                JsonObject view = data(move).getAsJsonObject("view");
                assertEquals(game.isBidding(), view.get("bidding").getAsBoolean());
                assertEquals(game.isOver(), view.get("over").getAsBoolean());
                if (game.isBidding()) assertEquals(0, view.getAsJsonArray("bottom").size());
                int viewer = recipient < 3 ? recipient + 1 : 0;
                for (int side = 1; side <= 3; side++) {
                    JsonObject player = view.getAsJsonArray("players").get(side - 1).getAsJsonObject();
                    assertEquals("重发牌玩家" + side, player.get("name").getAsString());
                    assertEquals(game.getHandCount(side), player.get("handCount").getAsInt());
                    assertEquals(viewer == side, player.has("hand"));
                }
                checkedViews++;
            }
        }

        void assertTerminalBroadcast(String reason) {
            assertEquals(GameRoom.State.FINISHED, room.getState());
            for (int recipient = 0; recipient < terminal.size(); recipient++) {
                JsonObject end = terminal.get(recipient);
                assertNotNull(end, "Every player and spectator must receive GAME_OVER");
                JsonObject details = data(end);
                assertEquals(reason, details.get("finishReason").getAsString());
                assertEquals(game.getMoveCount(), details.getAsJsonArray("moveHistory").size());
                List<Integer> winners = new ArrayList<>();
                for (var side : details.getAsJsonArray("winningSides")) winners.add(side.getAsInt());
                assertEquals(game.getWinningSides(), winners);
                if ("DRAW".equals(reason)) {
                    assertEquals("draw", end.get("winner").getAsString());
                    assertTrue(details.get("scoreSummary").getAsString().contains("平局"));
                    assertFalse(details.get("scoreSummary").getAsString().contains("底牌"));
                } else {
                    assertNotEquals("draw", end.get("winner").getAsString());
                }
                assertFalse(details.has("view"), "No unsanitized hands or bottom cards in GAME_OVER");
                Map<?, ?> sync = (Map<?, ?>) room.buildSyncDataForReconnect(
                        recipient < 3 ? players.get(recipient) : spectator).getView();
                assertEquals(true, sync.get("over"));
                if (game.isBidding()) assertEquals(List.of(), sync.get("bottom"));
            }
        }

        void writeReport(String filename, int forcedNoBidActions) throws IOException {
            Map<String, Object> report = new LinkedHashMap<>();
            report.put("source", "Real room commands and EmbeddedChannel broadcasts; no injected hands or histories");
            report.put("forcedNoBidActions", forcedNoBidActions);
            report.put("acceptedActions", acceptedMoves);
            report.put("recipientViewsChecked", checkedViews);
            report.put("finished", room.getState() == GameRoom.State.FINISHED);
            report.put("winner", game.getWinner());
            report.put("landlord", game.getLandlord());
            report.put("winningSides", game.getWinningSides());
            report.put("scoreSummary", game.getScoreSummary());
            report.put("terminalBroadcasts", terminal);
            Path output = Path.of(System.getProperty("basedir", "."), "target", filename);
            Files.createDirectories(output.getParent());
            Files.writeString(output, new GsonBuilder().setPrettyPrinting().create().toJson(report));
        }

        @Override public void close() {
            room.notifyShutdown();
            for (EmbeddedChannel channel : channels) channel.finishAndReleaseAll();
        }
    }

    private static JsonObject data(JsonObject message) {
        return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject();
    }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object message;
        while ((message = channel.readOutbound()) != null) {
            try {
                String json = message instanceof TextWebSocketFrame
                        ? ((TextWebSocketFrame) message).text() : String.valueOf(message);
                messages.add(JsonParser.parseString(json).getAsJsonObject());
            } finally {
                ReferenceCountUtil.release(message);
            }
        }
        return messages;
    }
}
