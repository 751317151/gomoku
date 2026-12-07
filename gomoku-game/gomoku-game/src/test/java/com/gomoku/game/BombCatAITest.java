package com.gomoku.game;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 炸弹猫 AI 的预知利用、拆弹放回与保守抽牌策略测试。 */
class BombCatAITest {

    @Test
    void attacksWhenPreviewShowsBomb() {
        BombCatEngine game = previewedBombGame(3,
                card(BombCatEngine.CardType.SEE_FUTURE),
                card(BombCatEngine.CardType.ATTACK),
                card(BombCatEngine.CardType.SKIP));

        MoveCommand command = BombCatAI.INSTANCE.decide(game, 1, 6);

        assertEquals(0, command.getAction());
        assertTrue(game.applyMove(command, 1));
        assertEquals(2, game.getCurrentTurn(), "攻击应把压力交给下一位玩家");
        assertFalse(game.hasCard(1, BombCatEngine.CardType.ATTACK));
    }

    @Test
    void skipsOneSeatWhenBombIsKnownInThreePlayerGame() {
        BombCatEngine game = previewedBombGame(3,
                card(BombCatEngine.CardType.SEE_FUTURE),
                card(BombCatEngine.CardType.SKIP));

        MoveCommand command = BombCatAI.INSTANCE.decide(game, 1, 6);

        assertEquals(0, command.getAction());
        assertTrue(game.applyMove(command, 1));
        assertEquals(3, game.getCurrentTurn(), "多人局的跳过应越过一席");
    }

    @Test
    void shufflesKnownBombWhenNoAttackOrSkipIsAvailable() {
        BombCatEngine game = previewedBombGame(2,
                card(BombCatEngine.CardType.SEE_FUTURE),
                card(BombCatEngine.CardType.SHUFFLE));

        MoveCommand command = BombCatAI.INSTANCE.decide(game, 1, 6);

        assertEquals(0, command.getAction());
        assertTrue(game.applyMove(command, 1));
        assertTrue(game.getPeekCards(1).isEmpty(), "洗牌后预知必须失效");
        assertEquals(4, game.getDeckCount());
    }

    @Test
    void usesFavorToSaveItselfWhenKnownBombHasNoDefuse() {
        BombCatEngine game = previewedBombGame(2,
                card(BombCatEngine.CardType.SEE_FUTURE),
                card(BombCatEngine.CardType.FAVOR));

        MoveCommand command = BombCatAI.INSTANCE.decide(game, 1, 6);

        assertEquals(0, command.getAction());
        assertTrue(command.hasTarget());
        assertEquals(2, command.getTargetSide());
        assertEquals(2, command.getTargetIndex());
        assertTrue(game.applyMove(command, 1));
        assertEquals(1, game.getHand(1).size(), "偷牌后仍应持有被偷到的一张牌");
        assertEquals(4, game.getHand(2).size(), "偷牌后目标手牌数量应减少一张");
    }

    @Test
    void drawsImmediatelyAfterHighDifficultyConfirmsSafeTopCard() {
        BombCatEngine game = new BombCatEngine();
        game.configurePlayers(2);
        game.reset();
        game.setHandForTest(1, List.of(
                card(BombCatEngine.CardType.SEE_FUTURE),
                card(BombCatEngine.CardType.SKIP)));
        // 底到顶：炸弹在下方，安全牌在顶端。
        game.setDeckForTest(List.of(
                card(BombCatEngine.CardType.BOMB),
                card(BombCatEngine.CardType.SKIP)));
        game.forceTurnForTest(1);
        assertTrue(game.applyMove(MoveCommand.action(0), 1));

        MoveCommand command = BombCatAI.INSTANCE.decide(game, 1, 6);

        assertEquals(BombCatEngine.DRAW_ACTION, command.getAction());
        assertTrue(game.applyMove(command, 1));
        assertEquals(2, game.getCurrentTurn());
        assertTrue(game.getPeekCards(1).isEmpty());
    }

    @Test
    void choosesDifferentBombReinsertPositionsByDifficulty() {
        BombCatEngine easy = pendingBombGame();
        MoveCommand easyCommand = BombCatAI.INSTANCE.decide(easy, 1, 2);
        assertEquals(BombCatEngine.REINSERT_MIDDLE, easyCommand.getAction());

        BombCatEngine hard = pendingBombGame();
        MoveCommand hardCommand = BombCatAI.INSTANCE.decide(hard, 1, 6);
        assertEquals(BombCatEngine.REINSERT_TOP, hardCommand.getAction());
    }

    private static BombCatEngine previewedBombGame(int players, BombCatEngine.Card... cards) {
        BombCatEngine game = new BombCatEngine();
        game.configurePlayers(players);
        game.reset();
        game.setHandForTest(1, List.of(cards));
        game.setDeckForTest(List.of(
                card(BombCatEngine.CardType.FAVOR),
                card(BombCatEngine.CardType.ATTACK),
                card(BombCatEngine.CardType.SKIP),
                card(BombCatEngine.CardType.BOMB)));
        game.forceTurnForTest(1);
        assertTrue(game.applyMove(MoveCommand.action(0), 1));
        return game;
    }

    private static BombCatEngine pendingBombGame() {
        BombCatEngine game = new BombCatEngine();
        game.configurePlayers(2);
        game.reset();
        game.setHandForTest(1, List.of(card(BombCatEngine.CardType.DEFUSE)));
        game.setDeckForTest(List.of(card(BombCatEngine.CardType.BOMB)));
        game.forceTurnForTest(1);
        assertTrue(game.applyMove(MoveCommand.action(BombCatEngine.DRAW_ACTION), 1));
        assertEquals(1, game.getPendingReinsertSide());
        return game;
    }

    private static BombCatEngine.Card card(BombCatEngine.CardType type) {
        return new BombCatEngine.Card(type);
    }
}
