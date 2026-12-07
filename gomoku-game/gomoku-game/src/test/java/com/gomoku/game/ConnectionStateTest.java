package com.gomoku.game;

import com.gomoku.dto.ConnectionStateDto;
import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import com.google.gson.*;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.*;
import java.util.concurrent.ScheduledFuture;

import static org.junit.jupiter.api.Assertions.*;

/** 真实房间快照验证：连接状态公开，宽限不刷新，棋钟与隐藏信息规则保持原样。 */
class ConnectionStateTest {
    private final Gson gson = new Gson();
    private final List<EmbeddedChannel> channels = new ArrayList<>();
    private final List<Player> players = new ArrayList<>();
    private GameRoom room;

    private void create(GameType type, int count, int filled) {
        room = new GameRoom("CONNECTION-TEST", type, true, count);
        for (int i = 1; i <= filled; i++) {
            EmbeddedChannel channel = channel();
            Player player = new Player("player-" + i, "玩家" + i, channel, "secret-session-" + i);
            player.setIdentityId("secret-identity-" + i);
            players.add(player);
            assertTrue(room.addPlayer(player));
        }
        ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        int[] steps = new int[count], totals = new int[count];
        Arrays.fill(steps, room.getEngine().getStepTimeSeconds());
        Arrays.fill(totals, room.getEngine().getTotalTimeSeconds());
        ReflectionTestUtils.setField(room, "seatStepTimeLeft", steps);
        ReflectionTestUtils.setField(room, "totalTimeLeft", totals);
        for (EmbeddedChannel channel : channels) messages(channel);
    }

    private EmbeddedChannel channel() {
        EmbeddedChannel channel = new EmbeddedChannel();
        channels.add(channel);
        return channel;
    }

    private Player player(int side) {
        return players.stream().filter(p -> p.getStone() == side).findFirst().orElseThrow();
    }

    private void disconnect(int side) {
        Player player = player(side);
        player.getConnection().close();
        room.handleDisconnect(player);
    }

    private ConnectionStateDto snapshot() {
        return room.buildSyncDataForReconnect(null).getRoomData().getConnectionState();
    }

    private ConnectionStateDto.Seat seat(ConnectionStateDto snapshot, String playerId) {
        return snapshot.getSeats().stream().filter(p -> p.getPlayerId().equals(playerId)).findFirst().orElseThrow();
    }

    private ConnectionStateDto.Seat seat(int side) { return seat(snapshot(), player(side).getId()); }

    @SuppressWarnings("unchecked") private Map<String, Long> disconnectedAt() {
        return (Map<String, Long>) ReflectionTestUtils.getField(room, "playerDisconnectAt");
    }

    @SuppressWarnings("unchecked") private Map<String, ScheduledFuture<?>> pendingForfeits() {
        return (Map<String, ScheduledFuture<?>>) ReflectionTestUtils.getField(room, "forfeitFutures");
    }

    private List<JsonObject> messages(EmbeddedChannel channel) {
        channel.runPendingTasks();
        List<JsonObject> messages = new ArrayList<>();
        Object frame;
        while ((frame = channel.readOutbound()) != null) {
            try {
                if (frame instanceof TextWebSocketFrame) messages.add(JsonParser.parseString(
                        ((TextWebSocketFrame) frame).text()).getAsJsonObject());
            } finally { ReferenceCountUtil.release(frame); }
        }
        return messages;
    }

    private JsonObject last(List<JsonObject> messages, String type) {
        return messages.stream().filter(m -> type.equals(m.get("type").getAsString()))
                .reduce((first, second) -> second).orElseThrow();
    }

    private JsonObject data(JsonObject message) { return JsonParser.parseString(message.get("data").getAsString()).getAsJsonObject(); }

    private ConnectionStateDto connection(JsonElement element) { return gson.fromJson(element, ConnectionStateDto.class); }

    @AfterEach void close() {
        if (room != null) room.notifyShutdown();
        channels.forEach(EmbeddedChannel::finishAndReleaseAll);
    }

    @Test void roomAndTimerSnapshotsContainEverySeatWithPublicFieldsOnly() {
        create(GameType.LIARS_DICE, 4, 4);
        GameSyncDto sync = room.buildSyncDataForReconnect(player(1));
        ConnectionStateDto snapshot = sync.getRoomData().getConnectionState();
        assertEquals(4, snapshot.getSeats().size());
        assertTrue(Math.abs(System.currentTimeMillis() - snapshot.getServerTime()) < 5000);
        assertTrue(snapshot.getSeats().stream().allMatch(ConnectionStateDto.Seat::isConnected));
        assertTrue(snapshot.getSeats().stream().allMatch(s -> s.getReconnectDeadline() == null));
        JsonObject timerJson = gson.toJsonTree(sync.getTimers()).getAsJsonObject();
        ConnectionStateDto clocks = gson.fromJson(timerJson.get("connectionState"), ConnectionStateDto.class);
        assertEquals(gson.toJson(snapshot.getSeats()), gson.toJson(clocks.getSeats()));
        JsonObject json = gson.toJsonTree(snapshot).getAsJsonObject();
        assertEquals(Set.of("serverTime", "seats"), json.keySet());
        for (JsonElement entry : json.getAsJsonArray("seats")) {
            assertEquals(Set.of("playerId", "side", "connected"), entry.getAsJsonObject().keySet());
        }
        assertFalse(json.toString().contains("secret"));
        assertFalse(json.toString().contains("dice"));
    }

    @Test void waitingDisconnectShowsOfflineWithoutPromisingForfeit() {
        create(GameType.HIGH_CARD, 3, 2);
        disconnect(1);
        assertFalse(seat(1).isConnected());
        assertNull(seat(1).getReconnectDeadline());
        assertTrue(pendingForfeits().isEmpty());
        JsonObject status = last(messages(channels.get(1)), "PLAYER_STATUS");
        assertTrue(status.get("message").getAsString().contains("连接断开"));
        assertFalse(status.get("message").getAsString().contains("判负"));
        assertFalse(status.get("message").getAsString().contains("宽限"));
        assertFalse(seat(connection(data(status)), player(1).getId()).isConnected());
    }

    @Test void playingDeadlineComesFromFirstDisconnectAndDuplicateEventsDoNotExtendIt() {
        create(GameType.GOMOKU, 2, 2);
        disconnect(1);
        String id = player(1).getId();
        long first = disconnectedAt().get(id);
        long deadline = seat(1).getReconnectDeadline();
        assertEquals(first + 60000, deadline);
        ScheduledFuture<?> future = pendingForfeits().get(id);
        room.handleDisconnect(player(1));
        assertEquals(first, disconnectedAt().get(id));
        assertEquals(deadline, seat(1).getReconnectDeadline());
        assertSame(future, pendingForfeits().get(id));
        JsonObject status = last(messages(channels.get(1)), "PLAYER_STATUS");
        assertEquals(deadline, seat(connection(data(status)), id).getReconnectDeadline());
        assertTrue(status.get("message").getAsString().contains("棋钟继续"));
        assertTrue(status.get("message").getAsString().contains("可能先超时"));
    }

    @Test void overdueDeadlineRemainsVisibleUntilServerAdjudicates() {
        create(GameType.GOMOKU, 2, 2);
        disconnect(1);
        long first = System.currentTimeMillis() - 61000;
        disconnectedAt().put(player(1).getId(), first);
        assertEquals(first + 60000, seat(1).getReconnectDeadline());
        assertTrue(seat(1).getReconnectDeadline() < snapshot().getServerTime());
        assertEquals(GameRoom.State.PLAYING, room.getState());
    }

    @Test void disconnectedCurrentPlayerKeepsLosingTimeAndCanTimeoutBeforeGrace() {
        create(GameType.GOMOKU, 2, 2);
        disconnect(1);
        ReflectionTestUtils.setField(room, "seatStepTimeLeft", new int[]{2, 30});
        ReflectionTestUtils.invokeMethod(room, "tickTimers");
        assertEquals(1, ((int[]) ReflectionTestUtils.getField(room, "seatStepTimeLeft"))[0]);
        assertNotNull(seat(1).getReconnectDeadline());
        JsonObject tick = last(messages(channels.get(1)), "TIMER_SYNC");
        assertFalse(seat(connection(data(tick).get("connectionState")), player(1).getId()).isConnected());
        ReflectionTestUtils.invokeMethod(room, "tickTimers");
        assertEquals(GameRoom.State.FINISHED, room.getState());
        assertTrue(snapshot().getSeats().stream().allMatch(s -> s.getReconnectDeadline() == null));
        assertTrue(pendingForfeits().isEmpty());
        assertTrue(disconnectedAt().isEmpty());
        JsonObject ended = last(messages(channels.get(1)), "ROOM_INFO");
        assertTrue(connection(data(ended).get("connectionState")).getSeats().stream()
                .allMatch(s -> s.getReconnectDeadline() == null));
    }

    @Test void simultaneousSubmittedSeatStopsItsClockWhilePendingOfflineSeatContinues() {
        create(GameType.HIGH_CARD, 3, 3);
        assertTrue(room.handleCommand(player(1), MoveCommand.action(10), -1));
        disconnect(1);
        disconnect(2);
        ReflectionTestUtils.invokeMethod(room, "tickTimers");
        assertArrayEquals(new int[]{30, 29, 29}, (int[]) ReflectionTestUtils.getField(room, "seatStepTimeLeft"));
        assertNotNull(seat(1).getReconnectDeadline());
        assertNotNull(seat(2).getReconnectDeadline());
    }

    @Test void replacementBroadcastsConnectedImmediatelyAndPreservesClocks() {
        create(GameType.GOMOKU, 2, 2);
        disconnect(1);
        Player old = player(1);
        EmbeddedChannel replacementChannel = channel();
        Player replacement = new Player(old.getId(), old.getName(), replacementChannel, old.getSessionId());
        replacement.setStone(1);
        int[] before = ((int[]) ReflectionTestUtils.getField(room, "seatStepTimeLeft")).clone();
        room.replacePlayer(old, replacement);
        assertTrue(seat(snapshot(), old.getId()).isConnected());
        assertNull(seat(snapshot(), old.getId()).getReconnectDeadline());
        assertTrue(pendingForfeits().isEmpty());
        assertTrue(disconnectedAt().isEmpty());
        assertArrayEquals(before, (int[]) ReflectionTestUtils.getField(room, "seatStepTimeLeft"));
        JsonObject status = last(messages(channels.get(1)), "PLAYER_STATUS");
        assertTrue(seat(connection(data(status)), old.getId()).isConnected());
    }

    @Test void lateSpectatorReceivesOfflineSnapshotWithoutBecomingASeat() {
        create(GameType.LIARS_DICE, 3, 3);
        disconnect(1);
        EmbeddedChannel spectatorChannel = channel();
        Player spectator = new Player("spectator-private", "观众", spectatorChannel);
        room.addSpectator(spectator);
        JsonObject sync = data(last(messages(spectatorChannel), "GAME_SYNC"));
        ConnectionStateDto seen = connection(sync.getAsJsonObject("roomData").get("connectionState"));
        assertEquals(3, seen.getSeats().size());
        assertFalse(seat(seen, player(1).getId()).isConnected());
        assertNotNull(seat(seen, player(1).getId()).getReconnectDeadline());
        assertFalse(gson.toJson(seen).contains("spectator-private"));
        assertFalse(sync.getAsJsonObject("view").getAsJsonArray("players").get(0).getAsJsonObject().has("dice"));
    }

    @Test void forfeitedOrDepartedSeatsHaveNoDeadlineWhileOthersContinue() {
        create(GameType.HIGH_CARD, 4, 4);
        disconnect(1);
        room.surrender(player(1));
        assertEquals(GameRoom.State.PLAYING, room.getState());
        assertNull(seat(1).getReconnectDeadline());
        assertFalse(pendingForfeits().containsKey(player(1).getId()));
        disconnect(2);
        room.removePlayer(player(2));
        assertFalse(snapshot().getSeats().stream().anyMatch(s -> s.getPlayerId().equals(player(2).getId())));
        assertEquals(3, snapshot().getSeats().size());
    }

    @Test void naturallyEliminatedDiceSeatDoesNotPromiseAnotherForfeit() {
        create(GameType.LIARS_DICE, 3, 3);
        LiarsDiceEngine engine = (LiarsDiceEngine) room.getEngine();
        engine.setDiceForTest(1, 6); engine.setDiceForTest(2, 1); engine.setDiceForTest(3, 2);
        assertTrue(room.handleCommand(player(1), MoveCommand.action(36), -1));
        disconnect(1);
        assertNotNull(seat(1).getReconnectDeadline());
        assertTrue(room.handleCommand(player(2), MoveCommand.action(0), -1));
        assertFalse(engine.isActive(1));
        assertNull(seat(1).getReconnectDeadline());
        messages(channels.get(1));
        room.handleDisconnect(player(1));
        JsonObject status = last(messages(channels.get(1)), "PLAYER_STATUS");
        assertFalse(status.get("message").getAsString().contains("宽限"));
        ReflectionTestUtils.invokeMethod(room, "handleForfeit", player(1), GameRoom.FinishReason.TIMEOUT, "断线超时");
        assertEquals(GameRoom.State.PLAYING, room.getState());
        assertEquals(2, engine.getMoveSeq());
    }

    @Test void naturallyExplodedBombCatSeatCannotEndRemainingPlayersGame() {
        create(GameType.BOMB_CAT, 3, 3);
        BombCatEngine engine = (BombCatEngine) room.getEngine();
        engine.setHandForTest(1, List.of());
        engine.setDeckForTest(List.of(new BombCatEngine.Card(BombCatEngine.CardType.BOMB)));
        assertTrue(room.handleCommand(player(1), MoveCommand.action(BombCatEngine.DRAW_ACTION), -1));
        assertFalse(engine.isActive(1));
        disconnect(1);
        assertFalse(seat(1).isConnected());
        assertNull(seat(1).getReconnectDeadline());
        assertFalse(pendingForfeits().containsKey(player(1).getId()));
        room.surrender(player(1));
        assertEquals(GameRoom.State.PLAYING, room.getState());
    }

    @Test void finishedDisconnectHasNoForfeitPromiseAndRematchDoesNotKeepOldDeadline() {
        create(GameType.GOMOKU, 2, 2);
        disconnect(1);
        room.surrender(player(2));
        assertEquals(GameRoom.State.FINISHED, room.getState());
        room.handleDisconnect(player(1));
        assertNull(seat(1).getReconnectDeadline());
        JsonObject status = last(messages(channels.get(1)), "PLAYER_STATUS");
        assertFalse(status.get("message").getAsString().contains("宽限"));
        Player old = player(1);
        Player replacement = new Player(old.getId(), old.getName(), channel(), old.getSessionId());
        replacement.setStone(1);
        room.replacePlayer(old, replacement);
        room.requestRestart(replacement); room.requestRestart(player(2));
        ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        assertEquals(GameRoom.State.PLAYING, room.getState());
        assertTrue(snapshot().getSeats().stream().allMatch(ConnectionStateDto.Seat::isConnected));
        assertTrue(snapshot().getSeats().stream().allMatch(s -> s.getReconnectDeadline() == null));
        assertTrue(pendingForfeits().isEmpty());
    }

    @Test void aiSeatIsConnectedEvenThoughItHasNoWebSocket() {
        create(GameType.HIGH_CARD, 3, 1);
        room.addAI();
        Player ai = room.getPlayers().stream().filter(Player::isAi).findFirst().orElseThrow();
        assertTrue(seat(snapshot(), ai.getId()).isConnected());
        assertNull(seat(snapshot(), ai.getId()).getReconnectDeadline());
        assertFalse(pendingForfeits().containsKey(ai.getId()));
    }
}
