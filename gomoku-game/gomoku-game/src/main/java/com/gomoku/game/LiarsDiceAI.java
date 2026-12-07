package com.gomoku.game;

import java.util.List;
import java.util.Objects;
import java.util.Random;

/** 只读本人骰子和公开叫注；用未知骰的二项分布估计真实概率，不偷看其他骰盅。 */
public final class LiarsDiceAI implements GameAI {
    static final LiarsDiceAI INSTANCE = new LiarsDiceAI(new Random());
    private final Random random;
    LiarsDiceAI(Random random) { this.random = Objects.requireNonNull(random); }

    @Override public MoveCommand decide(GameEngine engine, int side, int difficulty) {
        if (!(engine instanceof LiarsDiceEngine)) return null;
        LiarsDiceEngine dice = (LiarsDiceEngine) engine;
        if (!dice.isAwaitingAction(side)) return null;
        int[] hand = dice.getDice(side), counts = new int[7];
        for (int value : hand) counts[value]++;
        int unknown = dice.getTotalDice() - hand.length;
        List<Integer> legal = dice.getLegalBids(side);
        boolean canChallenge = dice.getBidder() != 0;
        double current = canChallenge ? probabilityAtLeast(unknown, dice.getBidQuantity() - counts[dice.getBidFace()]) : 1;
        if (canChallenge && (legal.isEmpty() || current == 0)) return MoveCommand.action(0);
        if (difficulty <= 2) {
            if (canChallenge && (current < .25 || random.nextDouble() < .2)) return MoveCommand.action(0);
            return MoveCommand.action(legal.get(random.nextInt(Math.min(18, legal.size()))));
        }
        double threshold = difficulty >= 6 ? .52 : .42;
        if (canChallenge && current < threshold) return MoveCommand.action(0);
        int minimum = rank(legal.get(0)), choice = legal.get(0);
        double best = -Double.MAX_VALUE;
        for (int bid : legal) {
            int quantity = bid / 10, face = bid % 10;
            double truth = probabilityAtLeast(unknown, quantity - counts[face]);
            double score = truth - .012 * (rank(bid) - minimum) + (difficulty >= 6 ? .025 * counts[face] : 0);
            if (score > best) { best = score; choice = bid; }
        }
        double raised = probabilityAtLeast(unknown, choice / 10 - counts[choice % 10]);
        if (canChallenge && raised < (difficulty >= 6 ? .48 : .35) && 1 - current >= raised) return MoveCommand.action(0);
        // 困难档偶尔保留一档低可信加注，让真人不能把电脑的叫注当作明牌。
        if (difficulty >= 6 && random.nextDouble() < .08) {
            for (int bid : legal) {
                double truth = probabilityAtLeast(unknown, bid / 10 - counts[bid % 10]);
                if (truth >= .22 && truth < .45) { choice = bid; break; }
            }
        }
        return MoveCommand.action(choice);
    }
    private static int rank(int action) { return (action / 10 - 1) * 6 + action % 10; }

    /** n 颗未知骰中至少 successes 颗指定点数的概率；1 点与其他点数一样。 */
    static double probabilityAtLeast(int unknown, int successes) {
        if (successes <= 0) return 1;
        if (successes > unknown || unknown < 0) return 0;
        double probability = Math.pow(5.0 / 6, unknown), tail = 0;
        for (int k = 0; k <= unknown; k++) {
            if (k >= successes) tail += probability;
            probability *= (unknown - k) / (5.0 * (k + 1));
        }
        return Math.min(1, Math.max(0, tail));
    }
}
