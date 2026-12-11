package com.gomoku.game;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.gomoku.dto.GameSyncDto;
import com.gomoku.model.Player;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.util.ReferenceCountUtil;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** 房间层卡牌终局消息必须包含最后一次公开状态同步。 */
class CardBattleRoomTest {

    @Test
    void terminalManualAttackPublishesFinalViewBeforeGameOver() {
        try (Table t = new Table()) {
            CardBattleEngine engine = t.engine();
            engine.setHpForTest(2, 1);
            engine.putMinionForTest(1, CardBattleEngine.Card.ARCHER);
            engine.clearSummoningSicknessForTest(1);
            t.drainAll();

            assertTrue(t.room.handleAttack(t.p1, 0, -1));

            assertTerminalMoveThenOver(t.messages(t.c1));
            assertTerminalMoveThenOver(t.messages(t.c2));
            assertTerminalMoveThenOver(t.messages(t.spectator));
            assertEquals(engine.getMoveCount(), effects(t.room).size(),
                    "攻击效果历史必须与行动数对齐");
            JsonObject reconnect = over(t.room.buildSyncDataForReconnect(t.p2));
            assertFalse(reconnect.has("view"), "CARD 的 GAME_OVER 不应泄露私有视图");
            JsonObject privateView = new Gson().toJsonTree(
                    t.room.buildSyncDataForReconnect(t.p2).getView()).getAsJsonObject();
            assertEquals(0, privateView.getAsJsonArray("players").get(1)
                    .getAsJsonObject().get("hp").getAsInt());
        }
    }

    @Test
    void terminalMinionAttackPublishesFinalViewBeforeGameOver() {
        try (Table t = new Table()) {
            CardBattleEngine engine = t.engine();
            engine.setHpForTest(1, 3);
            engine.putMinionForTest(1, CardBattleEngine.Card.WAR_TITAN);
            engine.putMinionForTest(2, CardBattleEngine.Card.BONE_DRAGON);
            engine.clearSummoningSicknessForTest(1);
            t.drainAll();

            assertTrue(t.room.handleAttack(t.p1, 0, 0));

            assertTerminalMoveThenOver(t.messages(t.c1), 0, 1);
            assertTerminalMoveThenOver(t.messages(t.c2), 0, 1);
            assertHasFinalMove(t.messages(t.spectator), 30, 2);
            assertEquals(1, engine.getMoveCount());
            assertEquals(1, effects(t.room).size());
        }
    }

    @Test
    void terminalEndTurnPublishesFinalViewBeforeGameOver() {
        try (Table t = new Table()) {
            CardBattleEngine engine = t.engine();
            engine.setHpForTest(2, 1);
            engine.putMinionForTest(1, CardBattleEngine.Card.ARCHER);
            engine.clearSummoningSicknessForTest(1);
            t.drainAll();

            assertTrue(t.room.handleEndTurn(t.p1));

            assertTerminalMoveThenOver(t.messages(t.c1));
            assertTerminalMoveThenOver(t.messages(t.c2));
            assertTerminalMoveThenOver(t.messages(t.spectator));
            assertEquals(1, engine.getMoveCount(), "自动攻击致胜的结束回合也要进入历史");
            int[] lastMove = engine.getMoveHistory().get(0);
            assertEquals(1, lastMove[CardBattleEngine.HIST_SIDE]);
            assertEquals(CardBattleEngine.HISTORY_END_TURN, lastMove[CardBattleEngine.HIST_ACTION]);
            assertEquals(1, lastMove[CardBattleEngine.HIST_VALUE], "历史记录终局前的自动攻击次数");
            assertEquals(engine.getMoveCount(), effects(t.room).size(), "终局效果历史必须与行动历史对齐");
            JsonObject terminal = over(t.room.buildSyncDataForReconnect(t.p2));
            assertEquals(1, terminal.getAsJsonArray("moveHistory").size());
            var endTurnEffects = terminal.getAsJsonArray("moveEffects").get(0).getAsJsonArray();
            assertEquals(1, endTurnEffects.size());
            assertEquals(2, endTurnEffects.get(0).getAsJsonArray().get(0).getAsInt());
            assertEquals(0, endTurnEffects.get(0).getAsJsonArray().get(1).getAsInt());
        }
    }

    private static List<?> effects(GameRoom room) {
        return (List<?>) ReflectionTestUtils.getField(room, "moveEffectsHistory");
    }

    private static JsonObject over(GameSyncDto sync) {
        assertNotNull(sync.getGameOver());
        return JsonParser.parseString(sync.getGameOver().getData()).getAsJsonObject();
    }

    private static void assertTerminalMoveThenOver(List<JsonObject> messages) {
        assertTerminalMoveThenOver(messages, 0, 2);
    }

    private static void assertHasFinalMove(List<JsonObject> messages, int expectedHp, int seat) {
        JsonObject move = messages.stream().filter(m -> "GAME_MOVE".equals(m.get("type").getAsString()))
                .reduce((first, second) -> second).orElseThrow();
        JsonObject view = JsonParser.parseString(move.get("data").getAsString())
                .getAsJsonObject().getAsJsonObject("view");
        assertEquals(expectedHp, view.getAsJsonArray("players").get(seat - 1)
                .getAsJsonObject().get("hp").getAsInt());
    }

    private static void assertTerminalMoveThenOver(List<JsonObject> messages, int expectedHp, int seat) {
        int move = -1;
        int over = -1;
        for (int i = 0; i < messages.size(); i++) {
            String type = messages.get(i).get("type").getAsString();
            if ("GAME_MOVE".equals(type)) move = i;
            if ("GAME_OVER".equals(type)) over = i;
        }
        assertTrue(move >= 0, "终局动作必须先广播 GAME_MOVE");
        assertTrue(over > move, "GAME_OVER 必须位于最终 GAME_MOVE 之后");
        JsonObject data = JsonParser.parseString(messages.get(move).get("data").getAsString()).getAsJsonObject();
        JsonObject view = data.getAsJsonObject("view");
        assertNotNull(view, "最终 GAME_MOVE 必须携带视图");
        assertEquals(expectedHp, view.getAsJsonArray("players").get(seat - 1).getAsJsonObject().get("hp").getAsInt());
    }

    private static final class Table implements AutoCloseable {
        final GameRoom room = new GameRoom("CARD-TERMINAL-VIEW", GameType.CARD, true, 2);
        final EmbeddedChannel c1 = new EmbeddedChannel();
        final EmbeddedChannel c2 = new EmbeddedChannel();
        final EmbeddedChannel spectator = new EmbeddedChannel();
        final Player p1 = new Player("card-1", "one", c1);
        final Player p2 = new Player("card-2", "two", c2);

        Table() {
            assertTrue(room.addPlayer(p1));
            assertTrue(room.addPlayer(p2));
            room.addSpectator(new Player("card-watch", "watcher", spectator));
            ReflectionTestUtils.invokeMethod(room, "cancelTurnTimer");
        }

        CardBattleEngine engine() { return (CardBattleEngine) room.getEngine(); }

        void drainAll() { messages(c1); messages(c2); messages(spectator); }

        List<JsonObject> messages(EmbeddedChannel channel) {
            channel.runPendingTasks();
            List<JsonObject> result = new ArrayList<>();
            Object outbound;
            while ((outbound = channel.readOutbound()) != null) {
                try {
                    if (outbound instanceof TextWebSocketFrame) {
                        result.add(JsonParser.parseString(((TextWebSocketFrame) outbound).text()).getAsJsonObject());
                    }
                } finally {
                    ReferenceCountUtil.release(outbound);
                }
            }
            return result;
        }

        @Override public void close() {
            room.notifyShutdown();
            c1.finishAndReleaseAll();
            c2.finishAndReleaseAll();
            spectator.finishAndReleaseAll();
        }
    }
}
