package com.gomoku.game;

import java.util.*;

/** 只读本方视角：根据已揭晓牌估计胜率，保留决胜轮大牌，不读取当前暗选。 */
public class HighCardAI implements GameAI {
    static final HighCardAI INSTANCE = new HighCardAI();
    private final Random random;
    public HighCardAI() { this(new Random()); }
    HighCardAI(Random random) { this.random = Objects.requireNonNull(random); }

    @Override @SuppressWarnings("unchecked")
    public MoveCommand decide(GameEngine engine, int side, int difficulty) {
        if (engine == null || engine.type() != GameType.HIGH_CARD) return null;
        Map<String, Object> view = (Map<String, Object>) engine.getViewState(side);
        if (Boolean.TRUE.equals(view.get("over"))) return null;
        List<Map<String, Object>> players = (List<Map<String, Object>>) view.get("players");
        Map<String, Object> mine = players.stream().filter(p -> ((Number) p.get("side")).intValue() == side).findFirst().orElse(null);
        if (mine == null || Boolean.TRUE.equals(mine.get("answered")) || !Boolean.TRUE.equals(mine.get("active"))) return null;
        List<Integer> hand = new ArrayList<>((List<Integer>) mine.get("hand"));
        if (hand.isEmpty()) return null;
        Collections.sort(hand);
        int round = ((Number) view.get("round")).intValue();
        boolean ace = Boolean.TRUE.equals(mine.get("aceAvailable"));
        int card;
        if (difficulty >= 6) {
            // 未知选择按剩余牌均匀估计，不根据对手是否已暗选改变策略。
            Map<Integer, Set<Integer>> remaining = new LinkedHashMap<>();
            for (Map<String, Object> p : players) {
                int opponent = ((Number) p.get("side")).intValue();
                if (opponent == side || !Boolean.TRUE.equals(p.get("active"))) continue;
                Set<Integer> cards = new LinkedHashSet<>();
                for (int n = 1; n <= 10; n++) cards.add(n);
                remaining.put(opponent, cards);
            }
            for (Map<String, Object> result : (List<Map<String, Object>>) view.getOrDefault("roundResults", Collections.emptyList()))
                for (Map<String, Object> p : (List<Map<String, Object>>) result.get("players")) {
                    Set<Integer> cards = remaining.get(((Number) p.get("side")).intValue());
                    if (cards != null) cards.remove(((Number) p.get("card")).intValue());
                }
            boolean finalRound = round == 5;
            // 前四轮保留最大牌给双倍计分轮；小牌成本避免只会连续出最大牌。
            List<Integer> candidates = finalRound || hand.size() == 1 ? hand : hand.subList(0, hand.size() - 1);
            card = candidates.get(0); double best = -Double.MAX_VALUE;
            for (int candidate : candidates) {
                int value = finalRound && ace ? candidate * 2 : candidate;
                double probability = 1;
                for (Map<String, Object> p : players) {
                    Set<Integer> cards = remaining.get(((Number) p.get("side")).intValue());
                    if (cards == null || cards.isEmpty()) continue;
                    int multiplier = finalRound && Boolean.TRUE.equals(p.get("aceAvailable")) ? 2 : 1;
                    long beatable = cards.stream().filter(n -> n * multiplier <= value).count();
                    probability *= (double) beatable / cards.size();
                }
                double utility = probability * (finalRound ? 2 : 1) - (finalRound ? 0 : candidate * .012 * (5 - round));
                if (utility > best + 1e-9) { best = utility; card = candidate; }
            }
        } else if (difficulty >= 4) {
            card = round == 5 ? hand.get(hand.size() - 1) : hand.get(hand.size() * 2 / 3);
        } else card = hand.get(random.nextInt(hand.size()));
        boolean useAce = ace && (round == 5 || difficulty < 4 && random.nextInt(6 - round) == 0);
        return useAce ? MoveCommand.withTarget(HighCardEngine.ACE_ACTION, 1, card) : MoveCommand.action(card);
    }

    /** 旧接口无法表达王牌目标，实际房间使用 decide。 */
    @Override
    public int chooseAction(GameEngine engine, int side, int difficulty) {
        MoveCommand move = decide(engine, side, difficulty);
        return move == null ? -1 : move.getAction() == HighCardEngine.ACE_ACTION ? move.getTargetIndex() : move.getAction();
    }
}
