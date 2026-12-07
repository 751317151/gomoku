package com.gomoku.game;

import com.gomoku.model.Player;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Scheduled computer actions through the real room command and broadcast paths. */
class DoudizhuTeamRoomTest {

    @Test void scheduledFarmerPassKeepsTeammateCardsAndBroadcastsTheNextTurn() throws Exception {
        try (Table table = new Table(List.of(4, 8, 10, 14), List.of(7, 9, 12))) {
            table.leadToComputerAndWait();
            assertEquals(List.of(7, 9, 12), table.engine.getHand(3));
            assertEquals(2, table.engine.getLastPlaySide());
            assertEquals(List.of(6), table.engine.getLastPlay());
            assertArrayEquals(new int[] {3, DoudizhuEngine.PASS_ACTION, 0}, table.engine.getMoveHistory().get(3));
            assertEquals(1, table.engine.getCurrentTurn());
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledFarmerDefencePlaysAHigherSingleAndBlocksTheLandlord() throws Exception {
        try (Table table = new Table(List.of(4, 8), List.of(7, 9, 16))) {
            table.leadToComputerAndWait();
            assertEquals(List.of(7, 9), table.engine.getHand(3));
            assertEquals(3, table.engine.getLastPlaySide());
            assertEquals(List.of(16), table.engine.getLastPlay());
            assertEquals(1, table.engine.getCurrentTurn());
            assertFalse(table.engine.canPlay(1, List.of(0)));
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledFarmerFinishesInsteadOfPassingAndBothFarmersWin() throws Exception {
        try (Table table = new Table(List.of(4, 8, 10, 14), List.of(7))) {
            table.leadToComputerAndWait();
            assertEquals(GameRoom.State.FINISHED, table.room.getState());
            assertTrue(table.engine.isOver());
            assertEquals(List.of(2, 3), table.engine.getWinningSides());
            assertEquals(0, table.engine.getHandCount(3));
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledRocketBlocksLandlordsCrossTypeWholeHandBomb() throws Exception {
        try (Table table = new Table(List.of(4, 7, 7, 7, 7), List.of(9, 16, 17))) {
            table.leadToComputerAndWait();
            assertEquals(List.of(9), table.engine.getHand(3));
            assertEquals(DoudizhuRules.Kind.ROCKET, table.engine.getLastCombo().kind);
            assertEquals(3, table.engine.getLastPlaySide());
            assertEquals(1, table.engine.getCurrentTurn());
            assertEquals(4, table.engine.getHandCount(1));
            assertFalse(table.engine.canPlay(1, List.of(0, 1, 2, 3)));
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledBombBlocksLandlordsLowerWholeHandBomb() throws Exception {
        try (Table table = new Table(List.of(4, 7, 7, 7, 7), List.of(9, 9, 9, 9, 12))) {
            table.leadToComputerAndWait();
            assertEquals(List.of(12), table.engine.getHand(3));
            assertEquals(DoudizhuRules.Kind.BOMB, table.engine.getLastCombo().kind);
            assertEquals(9, table.engine.getLastCombo().value);
            assertEquals(3, table.engine.getLastPlaySide());
            assertEquals(1, table.engine.getCurrentTurn());
            assertFalse(table.engine.canPlay(1, List.of(0, 1, 2, 3)));
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledFarmerKeepsRocketWhenHistoryExcludesTheOnlyHigherBomb() throws Exception {
        try (Table table = new Table(List.of(7, 7, 7, 7, 15),
                List.of(3, 4, 14, 14, 14, 14), List.of(9, 16, 17))) {
            table.leadToComputerAndWait(List.of(4), List.of(2, 3, 4, 5));
            assertEquals(List.of(9, 16, 17), table.engine.getHand(3));
            assertEquals(2, table.engine.getLastPlaySide());
            assertEquals(List.of(14, 14, 14, 14), table.engine.getLastPlay());
            assertEquals(3, table.engine.remainingByRank().get("2"));
            assertArrayEquals(new int[] {3, DoudizhuEngine.PASS_ACTION, 0}, table.engine.getMoveHistory().get(3));
            assertEquals(1, table.engine.getCurrentTurn());
            assertFalse(table.engine.canPlay(1, List.of(0, 1, 2, 3)));
            table.assertComputerBroadcastIsPrivate();
        }
    }

    @Test void scheduledHardFreeLeadDeniesOneCardLandlordAfterTwoRealPasses() throws Exception {
        for (int difficulty : new int[]{4, 6}) {
            try (Table table = new Table(List.of(4, 8), List.of(6, 9, 11),
                    List.of(3, 5, 5, 12), difficulty)) {
                table.leadToComputerAndWait();
                assertEquals(List.of(12), table.engine.getLastPlay());
                assertEquals(List.of(3, 5, 5), table.engine.getHand(3));
                assertTrue(table.room.handleCommand(table.first, MoveCommand.action(DoudizhuEngine.PASS_ACTION), -1));
                assertTrue(table.room.handleCommand(table.second, MoveCommand.action(DoudizhuEngine.PASS_ACTION), -1));
                table.waitForComputerAction(7);
                assertEquals(difficulty == 6 ? List.of(5, 5) : List.of(3), table.engine.getLastPlay());
                assertEquals(difficulty == 6 ? List.of(3) : List.of(5, 5), table.engine.getHand(3));
                assertEquals(1, table.engine.getCurrentTurn());
                assertEquals(difficulty != 6, table.engine.canPlay(1, List.of(0)));
                table.assertComputerBroadcastIsPrivate(7);
            }
        }
    }

    private static final class Table implements AutoCloseable {
        final EmbeddedChannel firstChannel = new EmbeddedChannel(), secondChannel = new EmbeddedChannel();
        final Player first = new Player("team-landlord", "地主", firstChannel);
        final Player second = new Player("team-farmer", "农民队友", secondChannel);
        final GameRoom room = new GameRoom("DDZ-TEAM-ROOM", GameType.DOUDIZHU, true, 3);
        final DoudizhuEngine engine;

        Table(List<Integer> landlordHand, List<Integer> computerHand) {
            this(landlordHand, List.of(6, 11, 13), computerHand);
        }

        Table(List<Integer> landlordHand, List<Integer> teammateHand, List<Integer> computerHand) {
            this(landlordHand, teammateHand, computerHand, 6);
        }

        Table(List<Integer> landlordHand, List<Integer> teammateHand, List<Integer> computerHand, int difficulty) {
            assertTrue(room.addPlayer(first));
            assertTrue(room.addPlayer(second));
            room.addAI(difficulty);
            assertTrue(room.handleCommand(first, MoveCommand.action(3), -1));
            engine = (DoudizhuEngine) room.getEngine();
            // Set deterministic hands while the current actor is human; no AI task is pending.
            engine.setHandForTest(1, landlordHand);
            engine.setHandForTest(2, teammateHand);
            engine.setHandForTest(3, computerHand);
            drain(firstChannel); drain(secondChannel);
        }

        void leadToComputerAndWait() throws InterruptedException {
            leadToComputerAndWait(List.of(0), List.of(0));
        }

        void leadToComputerAndWait(List<Integer> landlordIndices, List<Integer> teammateIndices)
                throws InterruptedException {
            assertTrue(room.playDoudizhu(first, landlordIndices, null));
            assertTrue(room.playDoudizhu(second, teammateIndices, null));
            waitForComputerAction(4);
        }

        void waitForComputerAction(int expectedMoveCount) throws InterruptedException {
            long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(8);
            while (System.nanoTime() < deadline) {
                // Read through the room's lock, also waiting for command execution/broadcast to complete.
                Map<?, ?> view = (Map<?, ?>) room.buildSyncDataForReconnect(first).getView();
                if (Boolean.TRUE.equals(view.get("over")) || Integer.valueOf(1).equals(view.get("turn"))) {
                    assertEquals(expectedMoveCount, engine.getMoveCount(), "电脑只能为当前行动机会执行一次");
                    return;
                }
                Thread.sleep(20);
            }
            fail("定时电脑未通过房间入口完成行动");
        }

        void assertComputerBroadcastIsPrivate() {
            assertComputerBroadcastIsPrivate(4);
        }

        void assertComputerBroadcastIsPrivate(int expectedMoveCount) {
            List<EmbeddedChannel> channels = List.of(firstChannel, secondChannel);
            for (int index = 0; index < channels.size(); index++) {
                JsonObject move = drain(channels.get(index)).stream()
                        .filter(message -> "GAME_MOVE".equals(message.get("type").getAsString())
                                && message.get("stone").getAsInt() == 3)
                        .reduce((previous, current) -> current).orElseThrow(AssertionError::new);
                assertEquals(expectedMoveCount, move.get("moveSeq").getAsInt());
                JsonObject view = JsonParser.parseString(move.get("data").getAsString())
                        .getAsJsonObject().getAsJsonObject("view");
                for (var rawPlayer : view.getAsJsonArray("players")) {
                    JsonObject player = rawPlayer.getAsJsonObject();
                    assertEquals(index + 1 == player.get("side").getAsInt(), player.has("hand"));
                }
            }
        }

        @Override public void close() {
            room.notifyShutdown();
            firstChannel.finishAndReleaseAll();
            secondChannel.finishAndReleaseAll();
        }
    }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object message;
        while ((message = channel.readOutbound()) != null) {
            try {
                String text = message instanceof TextWebSocketFrame
                        ? ((TextWebSocketFrame) message).text() : String.valueOf(message);
                messages.add(JsonParser.parseString(text).getAsJsonObject());
            } finally { ReferenceCountUtil.release(message); }
        }
        return messages;
    }
}
