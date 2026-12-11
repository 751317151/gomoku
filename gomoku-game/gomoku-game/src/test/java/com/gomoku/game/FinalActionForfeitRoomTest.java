package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Engines that record a final departure must publish that action before settlement. */
class FinalActionForfeitRoomTest {
    private static final Gson GSON = new Gson();
    @TempDir Path directory;

    enum Scenario { BATTLESHIP_DEPLOY, BATTLESHIP_FIRE, BLACKJACK }

    @ParameterizedTest
    @EnumSource(Scenario.class)
    void surrenderPublishesTheRecordedFinalActionToPlayersAndSpectator(Scenario scenario) {
        try (Table table = new Table(scenario, directory)) {
            table.room.surrender(table.exiting());
            table.assertFinished("SURRENDER", false);
        }
    }

    @ParameterizedTest
    @EnumSource(Scenario.class)
    void leavePublishesTheRecordedFinalActionOnlyToRemainingConnections(Scenario scenario) {
        try (Table table = new Table(scenario, directory)) {
            table.room.removePlayer(table.exiting());
            table.assertFinished("LEFT", true);
        }
    }

    @ParameterizedTest
    @EnumSource(Scenario.class)
    void timeoutPublishesTheRecordedFinalActionWithoutInventingAnotherMove(Scenario scenario) {
        try (Table table = new Table(scenario, directory)) {
            int[] clocks = {30, 30};
            clocks[table.exitSide - 1] = 1;
            ReflectionTestUtils.setField(table.room, "seatStepTimeLeft", clocks);
            ReflectionTestUtils.invokeMethod(table.room, "tickTimers");
            table.assertFinished("TIMEOUT", false);
        }
    }

    private static JsonObject payload(JsonObject message) {
        return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject();
    }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object frame;
        while ((frame = channel.readOutbound()) != null) {
            try {
                if (frame instanceof TextWebSocketFrame) {
                    messages.add(JsonParser.parseString(((TextWebSocketFrame) frame).text()).getAsJsonObject());
                }
            } finally { ReferenceCountUtil.release(frame); }
        }
        return messages;
    }

    private static List<JsonObject> messagesOf(List<JsonObject> messages, String type) {
        List<JsonObject> matches = new ArrayList<>();
        for (JsonObject message : messages) {
            if (type.equals(message.get("type").getAsString())) matches.add(message);
        }
        return matches;
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final GameRecordService records;
        final List<Player> viewers = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();
        int exitSide = 2;
        final int previousCount;

        Table(Scenario scenario, Path directory) {
            GameType type = scenario == Scenario.BLACKJACK ? GameType.BLACKJACK : GameType.BATTLESHIP;
            room = new GameRoom("FINAL-ACTION-" + scenario, type, true, 2);
            records = new GameRecordService(directory);
            room.setRecordService(records);
            if (type == GameType.BLACKJACK) {
                // 18, 19 and dealer 17: both players need an action and dealer draws no extra card.
                ((BlackjackEngine) room.getEngine()).setDeckForTest(List.of(9, 7, 9, 8, 9, 6));
            }
            for (int side = 1; side <= 2; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                channels.add(channel);
                Player player = new Player("final-player-" + side, "玩家" + side, channel);
                viewers.add(player);
                assertTrue(room.addPlayer(player));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
            EmbeddedChannel watcherChannel = new EmbeddedChannel();
            channels.add(watcherChannel);
            Player watcher = new Player("final-watch", "观众", watcherChannel);
            viewers.add(watcher);
            room.addSpectator(watcher);
            if (type == GameType.BLACKJACK) {
                assertTrue(room.handleEndTurn(viewers.get(0)));
            } else if (scenario == Scenario.BATTLESHIP_DEPLOY) {
                place(1, 0);
            } else {
                for (int ship = 0; ship < 5; ship++) {
                    place(1, ship); place(2, ship);
                }
                int actor = room.getEngine().getCurrentTurn();
                assertTrue(room.handleCommand(viewers.get(actor - 1), MoveCommand.actionAt(0, 9, 9), -1));
                exitSide = 3 - actor;
            }
            assertTrue(room.getEngine().isAwaitingAction(exitSide));
            assertEquals(GameRoom.State.PLAYING, room.getState());
            previousCount = room.getEngine().getMoveCount();
            channels.forEach(FinalActionForfeitRoomTest::drain);
        }

        void place(int side, int ship) {
            assertTrue(room.handleCommand(viewers.get(side - 1),
                    MoveCommand.withTargetAt(BattleshipEngine.PLACE_ACTION, ship * 2, 0,
                            BattleshipEngine.HORIZONTAL, ship), -1));
        }

        Player exiting() { return viewers.get(exitSide - 1); }

        void assertFinished(String reason, boolean departed) {
            int count = previousCount + 1;
            assertEquals(GameRoom.State.FINISHED, room.getState());
            assertEquals(count, room.getEngine().getMoveCount());
            assertEquals(count, room.getEngine().getMoveSeq());
            for (int index = 0; index < viewers.size(); index++) {
                List<JsonObject> messages = drain(channels.get(index));
                List<JsonObject> moves = messagesOf(messages, "GAME_MOVE");
                List<JsonObject> settlements = messagesOf(messages, "GAME_OVER");
                if (departed && index == exitSide - 1) {
                    assertTrue(moves.isEmpty()); assertTrue(settlements.isEmpty()); continue;
                }
                assertEquals(1, moves.size(), "Final recorded action for viewer " + index);
                assertEquals(1, settlements.size());
                JsonObject move = moves.get(0), settlement = settlements.get(0);
                assertTrue(messages.indexOf(move) < messages.indexOf(settlement));
                assertEquals(count, move.get("moveSeq").getAsInt());
                assertEquals(count, payload(move).get("moveCount").getAsInt());
                GameSyncDto sync = room.buildSyncDataForReconnect(viewers.get(index));
                assertEquals(count, sync.getMoveSeq()); assertEquals(count, sync.getMoveCount());
                assertEquals(GSON.toJsonTree(sync.getView()), payload(move).get("view"));
                JsonObject result = payload(settlement);
                assertEquals(reason, result.get("finishReason").getAsString());
                assertEquals(count, result.getAsJsonArray("moveHistory").size());
                assertEquals(count, result.getAsJsonArray("moveEffects").size());
                assertEquals(exitSide, result.getAsJsonArray("moveHistory").get(count - 1).getAsJsonArray().get(0).getAsInt());
                assertEquals(-1, result.getAsJsonArray("moveHistory").get(count - 1).getAsJsonArray().get(1).getAsInt());
                if (room.getGameType() == GameType.BATTLESHIP) {
                    assertTrue(settlement.get("message").getAsString().contains(exiting().getName() + " 退出对局"));
                    assertFalse(result.get("scoreSummary").getAsString().contains("击沉"));
                }
            }
            records.flushForTest();
            GameRecord record = records.getRecord(records.getRecentGames(1).get(0).getId());
            assertEquals(count, record.getMoveCount());
            assertEquals(count, record.getMoveHistory().size());
            assertEquals(count, record.getMoveEffects().size());
            if (room.getGameType() == GameType.BATTLESHIP) {
                assertTrue(record.getReason().contains("退出对局"));
                assertFalse(record.getReason().contains("击沉"));
            }
            room.surrender(exiting());
            assertFalse(room.handleCommand(viewers.get(0), MoveCommand.action(0), -1));
            assertEquals(count, room.getEngine().getMoveSeq());
            for (EmbeddedChannel channel : channels) {
                List<JsonObject> messages = drain(channel);
                assertTrue(messagesOf(messages, "GAME_MOVE").isEmpty());
                assertTrue(messagesOf(messages, "GAME_OVER").isEmpty());
            }
        }

        @Override public void close() {
            room.notifyShutdown(); records.shutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        }
    }
}
