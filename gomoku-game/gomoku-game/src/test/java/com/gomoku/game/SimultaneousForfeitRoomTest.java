package com.gomoku.game;

import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/** Real room actions and recipient frames, including spectator and reconnect views. */
class SimultaneousForfeitRoomTest {
    private static final Gson GSON = new Gson();

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void lastOpponentSurrenderRefreshesEachViewerBeforeExactlyOneSettlement(GameType type) {
        try (Table table = new Table(type, 2)) {
            table.room.surrender(table.players.get(1));
            table.assertFinished(List.of(2), exitCount(type), "SURRENDER", -1);
            table.assertDuplicateExitCannotSettleAgain();
        }
    }

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void explicitLeaveRefreshesRemainingPlayerAndSpectatorWithoutSendingToDepartedSeat(GameType type) {
        try (Table table = new Table(type, 2)) {
            table.room.removePlayer(table.players.get(1));
            table.assertFinished(List.of(2), exitCount(type), "LEFT", 1);
            assertEquals(1, table.players.get(0).getStone());
            table.assertDuplicateExitCannotSettleAgain();
        }
    }

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void oneSeatTimeoutUsesTheSameFinalViewAndAuthoritativeExitCounts(GameType type) {
        try (Table table = new Table(type, 2)) {
            ReflectionTestUtils.setField(table.room, "seatStepTimeLeft", new int[]{25, 1});
            ReflectionTestUtils.invokeMethod(table.room, "tickTimers");
            table.assertFinished(List.of(2), exitCount(type), "TIMEOUT", -1);
            table.assertDuplicateExitCannotSettleAgain();
        }
    }

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void firstSurrenderKeepsThreePlayerGameRunningAndLastSurrenderRefreshesAllSeats(GameType type) {
        try (Table table = new Table(type, 3)) {
            table.room.surrender(table.players.get(1));
            assertEquals(GameRoom.State.PLAYING, table.room.getState());
            assertFalse(table.room.handleCommand(table.players.get(1), MoveCommand.action(1), -1));
            table.assertContinuing(List.of(2), exitCount(type));
            table.room.surrender(table.players.get(2));
            table.assertFinished(List.of(2, 3), exitCount(type) * 2, "SURRENDER", -1);
        }
    }

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void unfinishedPrivateChoiceRemainsScopedToItsOwnerInFinalAndReconnectViews(GameType type) {
        try (Table table = new Table(type, 2)) {
            if (type == GameType.HIGH_CARD) {
                table.move(1, MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, 8));
            } else if (type == GameType.GEM_AUCTION) {
                table.move(1, MoveCommand.action(7));
            } else {
                table.move(1, MoveCommand.action(DiceRaceEngine.CHOICE_RISK));
                table.move(2, MoveCommand.action(DiceRaceEngine.CHOICE_RISK));
                table.move(1, MoveCommand.action(DiceRaceEngine.ACTION_BANK));
            }
            table.clear();
            table.room.surrender(table.players.get(1));
            int acceptedActions = type == GameType.DICE_RACE ? 3 : 1;
            table.assertFinished(List.of(2), acceptedActions + exitCount(type), "SURRENDER", -1);
            for (int index = 0; index < table.viewers.size(); index++) {
                JsonObject view = GSON.toJsonTree(table.sync(index).getView()).getAsJsonObject();
                JsonObject first = view.getAsJsonArray("players").get(0).getAsJsonObject();
                if (type == GameType.HIGH_CARD) {
                    assertEquals(0, view.getAsJsonArray("roundResults").size());
                    assertEquals(9, first.get("cardsLeft").getAsInt());
                    assertEquals(index != 0, first.get("aceAvailable").getAsBoolean());
                    if (index == 0) {
                        assertEquals(8, first.get("choice").getAsInt());
                        assertTrue(first.get("aceChoice").getAsBoolean());
                    }
                } else if (type == GameType.GEM_AUCTION && index == 0) {
                    assertEquals(7, first.get("bid").getAsInt());
                } else if (type == GameType.DICE_RACE) {
                    assertEquals("OVER", view.get("phase").getAsString());
                    assertTrue(view.getAsJsonArray("legalActions").isEmpty());
                    assertEquals(index == 0, first.has("decision"));
                    if (index == 0) assertEquals(DiceRaceEngine.ACTION_BANK, first.get("decision").getAsInt());
                    JsonObject result = JsonParser.parseString(table.sync(index).getGameOver().getData()).getAsJsonObject();
                    assertEquals(DiceRaceEngine.CHOICE_RISK, result.getAsJsonArray("moveHistory").get(0).getAsJsonArray().get(1).getAsInt());
                    assertEquals(-2, result.getAsJsonArray("moveHistory").get(2).getAsJsonArray().get(1).getAsInt());
                    assertTrue(result.getAsJsonArray("moveEffects").get(2).getAsJsonArray().isEmpty());
                }
            }
        }
    }

    @Test
    void diceStrategyBeforeFirstRollStaysPrivateThroughSurrenderAndReconnect() {
        try (Table table = new Table(GameType.DICE_RACE, 2)) {
            table.move(1, MoveCommand.action(DiceRaceEngine.CHOICE_CHASE));
            table.clear();
            table.room.surrender(table.players.get(1));
            table.assertFinished(List.of(2), 1, "SURRENDER", -1);
            for (int index = 0; index < table.viewers.size(); index++) {
                GameSyncDto sync = table.sync(index);
                JsonObject view = GSON.toJsonTree(sync.getView()).getAsJsonObject();
                JsonObject first = view.getAsJsonArray("players").get(0).getAsJsonObject();
                assertEquals(index == 0, first.has("choice"));
                if (index == 0) assertEquals(DiceRaceEngine.CHOICE_CHASE, first.get("choice").getAsInt());
                JsonObject result = JsonParser.parseString(sync.getGameOver().getData()).getAsJsonObject();
                assertEquals(-2, result.getAsJsonArray("moveHistory").get(0).getAsJsonArray().get(1).getAsInt());
                assertTrue(result.getAsJsonArray("moveEffects").get(0).getAsJsonArray().isEmpty());
            }
        }
    }

    @ParameterizedTest
    @EnumSource(value = GameType.class, names = {"HIGH_CARD", "DICE_RACE", "GEM_AUCTION"})
    void naturalRoundFinishStillSendsOneFinalActionAndOneSettlement(GameType type) {
        try (Table table = new Table(type, 2)) {
            int rounds = type == GameType.DICE_RACE ? DiceRaceEngine.ROUNDS : 5;
            for (int round = 1; round <= rounds; round++) {
                int action = type == GameType.HIGH_CARD ? round : 0;
                table.move(1, MoveCommand.action(action));
                if (round == rounds) table.clear();
                table.move(2, MoveCommand.action(action));
            }
            table.assertFinished(List.of(), rounds * 2, "NORMAL", -1);
            table.assertDuplicateExitCannotSettleAgain();
        }
    }

    private static int exitCount(GameType type) { return type == GameType.HIGH_CARD ? 1 : 0; }

    private static void assertPrivateView(JsonObject view, GameType type, int ownSide) {
        for (JsonElement value : view.getAsJsonArray("players")) {
            JsonObject seat = value.getAsJsonObject();
            boolean own = seat.get("side").getAsInt() == ownSide;
            if (type == GameType.HIGH_CARD) {
                assertEquals(own, seat.has("hand"));
                assertEquals(own, seat.has("choice"));
                assertEquals(own, seat.has("aceChoice"));
            } else if (type == GameType.GEM_AUCTION && !view.get("revealed").getAsBoolean()) {
                assertEquals(own, seat.has("bid"));
            } else if (type == GameType.DICE_RACE && seat.has("pendingScore")) {
                assertEquals(own, seat.has("decision"));
            }
        }
    }

    private static JsonObject payload(JsonObject message) {
        return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject();
    }

    private static String type(JsonObject message) { return message.get("type").getAsString(); }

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

    private static final class Table implements AutoCloseable {
        final GameRoom room;
        final List<Player> players = new ArrayList<>();
        final List<Player> viewers = new ArrayList<>();
        final List<EmbeddedChannel> channels = new ArrayList<>();

        Table(GameType type, int count) {
            room = new GameRoom("SIMULTANEOUS-EXIT-" + type + "-" + count, type, true, count);
            if (type == GameType.DICE_RACE) {
                // Real risk actions deterministically enter PRESS, without injecting phase or scores.
                ReflectionTestUtils.setField(room.getEngine(), "random", new Random() {
                    @Override public int nextInt(int bound) { return 3; }
                });
            }
            for (int side = 1; side <= count; side++) {
                EmbeddedChannel channel = new EmbeddedChannel();
                Player player = new Player("sim-player-" + side, "玩家" + side, channel);
                channels.add(channel); players.add(player); viewers.add(player);
                assertTrue(room.addPlayer(player));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
            EmbeddedChannel channel = new EmbeddedChannel();
            Player watcher = new Player("sim-watcher", "观众", channel);
            channels.add(channel); viewers.add(watcher); room.addSpectator(watcher);
            clear();
        }

        GameSyncDto sync(int index) { return room.buildSyncDataForReconnect(viewers.get(index)); }

        void move(int side, MoveCommand command) {
            String version = sync(side - 1).getRoomData().getActionVersion();
            assertTrue(room.handleCommand(players.get(side - 1), command, -1, version));
        }

        void clear() { channels.forEach(SimultaneousForfeitRoomTest::drain); }

        void assertContinuing(List<Integer> inactive, int count) {
            for (int index = 0; index < viewers.size(); index++) {
                List<JsonObject> messages = drain(channels.get(index));
                assertTrue(messages.stream().noneMatch(message -> "GAME_OVER".equals(type(message))));
                JsonObject move = messages.stream().filter(message -> "GAME_MOVE".equals(type(message)))
                        .findFirst().orElseThrow();
                assertMoveMatchesReconnect(index, move, inactive, count, false);
                assertNull(sync(index).getGameOver());
            }
        }

        void assertFinished(List<Integer> inactive, int count, String reason, int departedIndex) {
            assertEquals(GameRoom.State.FINISHED, room.getState());
            assertEquals(count, room.getEngine().getMoveCount());
            assertEquals(count, room.getEngine().getMoveSeq());
            for (int index = 0; index < viewers.size(); index++) {
                List<JsonObject> messages = drain(channels.get(index));
                List<JsonObject> moves = new ArrayList<>(), settlements = new ArrayList<>();
                for (JsonObject message : messages) {
                    if ("GAME_MOVE".equals(type(message))) moves.add(message);
                    if ("GAME_OVER".equals(type(message))) settlements.add(message);
                }
                if (index == departedIndex) {
                    assertTrue(moves.isEmpty()); assertTrue(settlements.isEmpty()); continue;
                }
                assertEquals(1, settlements.size(), "One GAME_OVER for viewer " + index);
                assertEquals(1, moves.size(), "Final GAME_MOVE for viewer " + index);
                JsonObject move = moves.get(0), over = settlements.get(0);
                assertTrue(messages.indexOf(move) < messages.indexOf(over), "Final view precedes settlement");
                assertMoveMatchesReconnect(index, move, inactive, count, true);
                assertEquals(GSON.toJsonTree(sync(index).getGameOver()), over);
                JsonObject result = payload(over);
                assertFalse(result.has("view"), "Public GAME_OVER cannot contain a player's private view");
                assertEquals(reason, result.get("finishReason").getAsString());
                assertEquals(inactive.size(), result.getAsJsonArray("forfeitedPlayerIds").size());
                assertEquals(count, result.getAsJsonArray("moveHistory").size());
                assertEquals(count, result.getAsJsonArray("moveEffects").size());
            }
        }

        void assertMoveMatchesReconnect(int index, JsonObject move, List<Integer> inactive, int count, boolean over) {
            GameSyncDto sync = sync(index);
            JsonObject data = payload(move), view = data.getAsJsonObject("view");
            assertEquals(count, move.get("moveSeq").getAsInt());
            assertEquals(count, data.get("moveCount").getAsInt());
            assertEquals(count, sync.getMoveSeq()); assertEquals(count, sync.getMoveCount());
            assertEquals(GSON.toJsonTree(sync.getView()), view, "Online and reconnect views match by recipient");
            assertEquals(over, view.get("over").getAsBoolean());
            for (int side = 1; side <= players.size(); side++) {
                assertEquals(!inactive.contains(side), view.getAsJsonArray("players").get(side - 1)
                        .getAsJsonObject().get("active").getAsBoolean());
                if (inactive.contains(side)) {
                    String exit = players.get(side - 1).getName()
                            + (room.getGameType() == GameType.HIGH_CARD ? " 退出本局" : " 离场");
                    assertTrue(view.getAsJsonArray("log").toString().contains(exit));
                }
            }
            assertPrivateView(view, room.getGameType(), viewers.get(index).getStone());
        }

        void assertDuplicateExitCannotSettleAgain() {
            int count = room.getEngine().getMoveCount();
            for (Player player : players) room.surrender(player);
            assertFalse(room.handleCommand(players.get(0), MoveCommand.action(1), -1));
            assertEquals(count, room.getEngine().getMoveCount());
            assertEquals(count, room.getEngine().getMoveSeq());
            for (EmbeddedChannel channel : channels) {
                assertTrue(drain(channel).stream().noneMatch(message ->
                        "GAME_OVER".equals(type(message)) || "GAME_MOVE".equals(type(message))));
            }
        }

        @Override public void close() {
            room.notifyShutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        }
    }
}
