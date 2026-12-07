package com.gomoku.game;

import java.util.concurrent.ThreadLocalRandom;

/**
 * 21 点 AI：基于基础策略表做简化决策。
 *
 * 区分 A 算 11 的软点数与硬点数，只读取本人手牌及庄家明牌。
 * 不含加倍/分牌动作；困难难度按软硬点数和庄家明牌选要牌或停牌。
 */
public final class BlackjackAI implements GameAI {
    static final BlackjackAI INSTANCE = new BlackjackAI();
    private BlackjackAI() {}

    @Override
    public boolean shouldEndTurn(GameEngine engine, int side, int difficulty) {
        if (!(engine instanceof BlackjackEngine)) return false;
        BlackjackEngine game = (BlackjackEngine) engine;
        return game.isAwaitingAction(side) && decideStand(game, side, difficulty);
    }

    @Override
    public MoveCommand decide(GameEngine engine, int side, int difficulty) {
        if (!(engine instanceof BlackjackEngine)) return null;
        BlackjackEngine game = (BlackjackEngine) engine;
        if (!game.isAwaitingAction(side)) return null;
        if (decideStand(game, side, difficulty)) return MoveCommand.action(BlackjackEngine.ACTION_STAND);
        return MoveCommand.action(BlackjackEngine.ACTION_HIT);
    }

    private boolean decideStand(BlackjackEngine game, int side, int difficulty) {
        int total = game.getTotal(side);
        int visible = game.getDealerVisibleTotal();
        if (game.isSoft(side)) {
            if (total >= 19) return true;
            if (total <= 17) return false;
            return difficulty < 6 || visible <= 8;
        }
        if (total >= 17) return true;
        if (total <= 11) return false;
        // 只读庄家明牌，AI 不能偷看暗牌
        if (difficulty <= 2 && ThreadLocalRandom.current().nextDouble() < 0.25) {
            return ThreadLocalRandom.current().nextBoolean();
        }
        if (difficulty >= 6) return total == 12 ? visible >= 4 && visible <= 6 : visible <= 6;
        return total >= 15;
    }
}
