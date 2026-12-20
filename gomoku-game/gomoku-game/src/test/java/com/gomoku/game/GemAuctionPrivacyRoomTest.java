package com.gomoku.game;

import com.gomoku.model.Player;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

class GemAuctionPrivacyRoomTest {
    @TempDir Path dir;
    private static final Gson GSON = new Gson();

    @ParameterizedTest
    @CsvSource({"SURRENDER,1", "SURRENDER,2", "LEFT,1", "LEFT,2"})
    void unfinishedBidIsHiddenInSettlementReconnectAndPersistedArchive(String reason, int exitingSide) {
        GameRoom room = new GameRoom("GEM-PRIVATE-END-" + reason + exitingSide, GameType.GEM_AUCTION, true, 2);
        GameRecordService records = new GameRecordService(dir);
        room.setRecordService(records);
        List<EmbeddedChannel> channels = new ArrayList<>();
        List<Player> viewers = new ArrayList<>();
        try {
            for (int side = 1; side <= 2; side++) {
                EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel);
                Player player = new Player("gem-private-" + side, "收藏家" + side, channel);
                viewers.add(player); assertTrue(room.addPlayer(player));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
            EmbeddedChannel watcherChannel = new EmbeddedChannel(); channels.add(watcherChannel);
            Player watcher = new Player("gem-private-watcher", "观众", watcherChannel);
            viewers.add(watcher); room.addSpectator(watcher);
            move(room, viewers.get(0), 2); move(room, viewers.get(1), 1);
            move(room, viewers.get(0), 8);
            channels.forEach(GemAuctionPrivacyRoomTest::drain);
            if ("LEFT".equals(reason)) room.removePlayer(viewers.get(exitingSide - 1));
            else room.surrender(viewers.get(exitingSide - 1));

            for (int index = 0; index < viewers.size(); index++) {
                List<JsonObject> settlements = drain(channels.get(index)).stream()
                        .filter(message -> "GAME_OVER".equals(message.get("type").getAsString())).collect(Collectors.toList());
                if ("LEFT".equals(reason) && index == exitingSide - 1) {
                    assertTrue(settlements.isEmpty()); continue;
                }
                assertEquals(1, settlements.size());
                JsonObject settlement = settlements.get(0);
                JsonObject data = JsonParser.parseString(settlement.get("data").getAsString()).getAsJsonObject();
                assertEquals(reason, data.get("finishReason").getAsString());
                assertEquals(3, data.getAsJsonArray("moveHistory").size());
                assertEquals(2, data.getAsJsonArray("moveHistory").get(0).getAsJsonArray().get(1).getAsInt());
                assertEquals(1, data.getAsJsonArray("moveHistory").get(1).getAsJsonArray().get(1).getAsInt());
                assertEquals(-2, data.getAsJsonArray("moveHistory").get(2).getAsJsonArray().get(1).getAsInt());
                assertEquals(settlement, GSON.toJsonTree(room.buildSyncDataForReconnect(viewers.get(index)).getGameOver()),
                        "重连缓存与已脱敏的终局广播一致");
            }

            records.flushForTest();
            GameRecord summary = records.getRecentGames(1).get(0);
            GameRecord archived = records.getRecord(summary.getId());
            GameRecord publicRecord = records.getPublicRecord(summary.getId());
            for (GameRecord record : List.of(archived, publicRecord)) {
                assertEquals(3, record.getMoveCount());
                assertEquals(List.of(2, 1, -2), record.getMoveHistory().stream()
                        .map(move -> move[1]).collect(Collectors.toList()));
                assertEquals(3, record.getMoveEffects().size());
                assertTrue(record.getMoveEffects().get(2).isEmpty());
            }
            GameRecordService restarted = new GameRecordService(dir);
            try {
                assertEquals(-2, restarted.getPublicRecord(summary.getId()).getMoveHistory().get(2)[1],
                        "服务重启后公开归档仍隐藏未揭晓暗标");
            } finally { restarted.shutdown(); }
        } finally {
            room.notifyShutdown(); records.shutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        }
    }

    @Test void lastPendingSeatLeavingRevealsBothPassesWithoutAddingAnExtraMove() {
        GameRoom room = new GameRoom("GEM-REVEAL-EXIT", GameType.GEM_AUCTION, true, 3);
        GameRecordService records = new GameRecordService(dir);
        room.setRecordService(records);
        List<EmbeddedChannel> channels = new ArrayList<>();
        try {
            for (int side = 1; side <= 3; side++) {
                EmbeddedChannel channel = new EmbeddedChannel(); channels.add(channel);
                assertTrue(room.addPlayer(new Player("gem-pass-" + side, "收藏家" + side, channel)));
            }
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
            List<Player> players = room.getPlayers();
            move(room, players.get(0), 0); move(room, players.get(1), 0);
            room.surrender(players.get(2));
            assertEquals(GameRoom.State.PLAYING, room.getState());
            assertEquals(1, room.getEngine().getActionRound());
            room.surrender(players.get(1));
            assertEquals(GameRoom.State.FINISHED, room.getState());

            records.flushForTest();
            GameRecord visible = records.getPublicRecord(records.getRecentGames(1).get(0).getId());
            assertEquals(2, visible.getMoveCount());
            assertEquals(2, visible.getMoveEffects().size());
            assertTrue(visible.getMoveEffects().get(0).isEmpty());
            assertEquals(2, visible.getMoveEffects().get(1).size());
            for (int index = 0; index < 2; index++) {
                int[] submitted = visible.getMoveHistory().get(index);
                assertEquals(0, submitted[1]);
                assertArrayEquals(submitted, visible.getMoveEffects().get(1).get(index));
            }
        } finally {
            room.notifyShutdown(); records.shutdown(); channels.forEach(EmbeddedChannel::finishAndReleaseAll);
        }
    }

    private void move(GameRoom room, Player player, int bid) {
        String version = room.buildSyncDataForReconnect(player).getRoomData().getActionVersion();
        assertTrue(room.handleCommand(player, MoveCommand.action(bid), -1, version));
    }

    private static List<JsonObject> drain(EmbeddedChannel channel) {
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
}
