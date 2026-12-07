package com.gomoku.game;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 斗地主 AI：只读自己的手牌、公开底牌与出牌历史。
 *
 * 策略保持可解释：
 * - 叫地主按大牌数量与炸弹估分；
 * - 出牌优先一手走完，其次从最小牌开始拆，尽量不为压单张拆炸弹；
 * - 中高档应牌增加拆开对子、三张组或炸弹的成本，点数接近时倾向保留成组牌。
 * - 中高档通常让农民队友保留牌权；地主紧接行动且剩余张数与桌面相同时尝试用大牌拦截。
 * - 地主剩四张时，基于自牌与完整公开出牌历史排除不可能炸弹，并优先用最强合法炸弹/火箭防守。
 * - 困难档自由领出遇敌方报单时，优先普通多张牌，否则领最大自有单张。
 */
public final class DoudizhuAI implements GameAI {
    static final DoudizhuAI INSTANCE = new DoudizhuAI();
    private DoudizhuAI() {}

    @Override
    public MoveCommand decide(GameEngine engine, int side, int difficulty) {
        LAST_CHOSEN.remove();
        if (!(engine instanceof DoudizhuEngine)) return null;
        DoudizhuEngine game = (DoudizhuEngine) engine;
        if (!game.isAwaitingAction(side)) return null;
        if (game.isBidding()) return MoveCommand.action(bestBid(game, side));

        List<Integer> hand = game.getHand(side);
        if (hand.isEmpty()) return MoveCommand.action(DoudizhuEngine.PASS_ACTION);
        DoudizhuRules.Combo table = game.getLastCombo();
        // 自己重新领出时，桌面牌型已清空（引擎保证）。
        if (table != null && game.getLastPlaySide() == side) table = null;

        // 1. 能一手走完就直接走完。
        List<Integer> all = allIndices(hand.size());
        if (game.canPlay(side, all)) return playCommand(all);

        // 2. 队友已控牌时可以真正选择过牌，而不是给所有压牌候选加同一个常数。
        boolean teammate = table != null && !isLandlord(game, side)
                && !isLandlord(game, game.getLastPlaySide());
        boolean cooperate = teammate && difficulty >= 4;
        // 四张整手炸弹能跨牌型压牌；只按自牌与公开出牌历史判断可能性，不读取地主私牌。
        boolean landlordNext = cooperate && side % game.getPlayerCount() + 1 == game.getLandlord();
        int landlordCards = landlordNext ? game.getHandCount(game.getLandlord()) : 0;
        if (landlordCards == 4 && possibleLandlordBomb(game, hand, table)) {
            List<Integer> defence = strongestLegalBomb(game, side, hand);
            if (!defence.isEmpty()) return playCommand(defence);
        }
        // 普通同张数整手威胁继续防守；炸弹桌面若已排除全部更大炸弹，保留队友牌权。
        boolean blockLandlord = landlordNext && !isBomb(table) && landlordCards == table.size;
        if (cooperate && !blockLandlord) return MoveCommand.action(DoudizhuEngine.PASS_ACTION);

        // 3. 为能压过桌面的合法组合评分；眼前有地主一手走完威胁时提高同型主牌点数。
        List<List<Integer>> candidates = candidates(hand);
        int[] handCounts = cardCounts(hand);
        boolean denySingle = difficulty >= 6 && table == null && opponentHasOneCard(game, side);

        List<Integer> best = null;
        int bestScore = Integer.MAX_VALUE;
        int bestPriority = Integer.MAX_VALUE;
        for (List<Integer> candidate : candidates) {
            if (!game.canPlay(side, candidate)) continue;
            DoudizhuRules.Combo combo = comboOf(hand, candidate);
            if (combo == null) continue;
            if (table != null && isBomb(combo) && table.kind != DoudizhuRules.Kind.BOMB
                    && table.kind != DoudizhuRules.Kind.ROCKET && difficulty < 4) {
                continue; // 低难度不轻易炸
            }
            int score = blockLandlord && combo.kind == table.kind ? -combo.value : combo.value;
            int priority = 0;
            if (denySingle) {
                // 普通多张牌先于单张与炸弹；最大单张仍可能被未知更大单张压过。
                priority = isBomb(combo) ? 2 : combo.size == 1 ? 1 : 0;
                if (combo.kind == DoudizhuRules.Kind.SINGLE) score = -combo.value;
            }
            if (isBomb(combo)) score += 100;
            if (table != null && difficulty >= 4 && !blockLandlord) {
                score += brokenGroupPenalty(hand, handCounts, candidate);
            }
            // 优先少拆牌：留下的散牌越少越好，这里用出牌张数做近似。
            score -= candidate.size() * 2;
            if (priority < bestPriority || (priority == bestPriority && score < bestScore)) {
                bestPriority = priority;
                bestScore = score;
                best = candidate;
            }
        }
        if (best == null) return MoveCommand.action(DoudizhuEngine.PASS_ACTION);
        return playCommand(best);
    }

    /**
     * 房间在决定命令后如何执行：统一用 PLAY_MARKER；
     * 下标通过线程内的 {@link #pendingIndices()} 交给房间，不污染通用 MoveCommand。
     */
    public static MoveCommand playCommand(List<Integer> indices) {
        LAST_CHOSEN.set(new ArrayList<>(indices));
        return MoveCommand.action(DoudizhuEngine.PLAY_MARKER);
    }

    private static final ThreadLocal<List<Integer>> LAST_CHOSEN = new ThreadLocal<>();
    /** 取走 AI 最近一次决定的下标；房间执行后必须调用，避免线程复用时串局。 */
    public static List<Integer> pendingIndices() {
        List<Integer> value = LAST_CHOSEN.get();
        LAST_CHOSEN.remove();
        return value == null ? Collections.emptyList() : value;
    }

    /**
     * 给真人玩家的提示：复用同一套启发式，但只返回牌下标，不改变对局。
     * 调用方必须传入当前待行动座位。
     */
    public static List<Integer> suggest(DoudizhuEngine game, int side) {
        if (game == null || !game.isAwaitingAction(side) || game.isBidding()) return Collections.emptyList();
        MoveCommand command = INSTANCE.decide(game, side, 4);
        if (command == null || !command.hasAction()) return Collections.emptyList();
        if (command.getAction() == DoudizhuEngine.PLAY_MARKER) return pendingIndices();
        return Collections.emptyList();
    }

    private static int bestBid(DoudizhuEngine game, int side) {
        List<Integer> hand = game.getHand(side);
        int score = 0;
        for (int card : hand) {
            if (card == 17) score += 8;
            else if (card == 16) score += 6;
            else if (card == 15) score += 4;
            else if (card == 14) score += 2;
            else if (card == 13) score += 1;
        }
        for (int value = 3; value <= 15; value++) {
            int count = 0;
            for (int card : hand) if (card == value) count++;
            if (count == 4) score += 10;
        }
        List<Integer> allowed = game.availableBids();
        int want = score >= 18 ? 3 : score >= 10 ? 2 : score >= 5 ? 1 : 0;
        for (int i = allowed.size() - 1; i >= 0; i--) if (allowed.get(i) <= want) return allowed.get(i);
        return DoudizhuEngine.NO_BID_ACTION;
    }

    private static boolean isLandlord(DoudizhuEngine game, int side) {
        return game.getLandlord() == side;
    }

    private static boolean opponentHasOneCard(DoudizhuEngine game, int side) {
        for (int other = 1; other <= game.getPlayerCount(); other++) {
            if (isLandlord(game, side) != isLandlord(game, other) && game.getHandCount(other) == 1) return true;
        }
        return false;
    }

    private static boolean isBomb(DoudizhuRules.Combo combo) {
        return combo.kind == DoudizhuRules.Kind.BOMB || combo.kind == DoudizhuRules.Kind.ROCKET;
    }

    private static boolean possibleLandlordBomb(DoudizhuEngine game, List<Integer> hand,
                                                 DoudizhuRules.Combo table) {
        int[] known = cardCounts(hand);
        Map<String, Integer> remaining = game.remainingByRank();
        for (int rank = 3; rank <= 15; rank++) {
            if (known[rank] == 0 && remaining.get(DoudizhuEngine.cardLabel(rank)) == 4 && DoudizhuRules.beats(
                    new DoudizhuRules.Combo(DoudizhuRules.Kind.BOMB, rank, 4), table)) return true;
        }
        return false;
    }

    private static List<Integer> strongestLegalBomb(DoudizhuEngine game, int side, List<Integer> hand) {
        List<List<Integer>> choices = new ArrayList<>(bombs(hand));
        choices.addAll(rocket(hand));
        List<Integer> best = Collections.emptyList();
        DoudizhuRules.Combo strongest = null;
        for (List<Integer> indices : choices) {
            DoudizhuRules.Combo combo = comboOf(hand, indices);
            if (game.canPlay(side, indices) && DoudizhuRules.beats(combo, strongest)) {
                best = indices;
                strongest = combo;
            }
        }
        return best;
    }

    private static DoudizhuRules.Combo comboOf(List<Integer> hand, List<Integer> indices) {
        List<Integer> cards = new ArrayList<>();
        for (int i : indices) cards.add(hand.get(i));
        return DoudizhuRules.parse(cards);
    }

    private static List<Integer> allIndices(int size) {
        List<Integer> list = new ArrayList<>();
        for (int i = 0; i < size; i++) list.add(i);
        return list;
    }

    private static List<List<Integer>> singles(List<Integer> hand) {
        List<List<Integer>> result = new ArrayList<>();
        for (int i = 0; i < hand.size(); i++) result.add(List.of(i));
        return result;
    }

    private static List<List<Integer>> pairs(List<Integer> hand) {
        List<List<Integer>> result = new ArrayList<>();
        for (int i = 0; i < hand.size(); i++) {
            for (int j = i + 1; j < hand.size(); j++) {
                if (hand.get(i).equals(hand.get(j))) result.add(List.of(i, j));
            }
        }
        return result;
    }

    private static List<List<Integer>> triples(List<Integer> hand) {
        List<List<Integer>> result = new ArrayList<>();
        for (int i = 0; i < hand.size(); i++) {
            for (int j = i + 1; j < hand.size(); j++) {
                for (int k = j + 1; k < hand.size(); k++) {
                    if (hand.get(i).equals(hand.get(j)) && hand.get(j).equals(hand.get(k))) {
                        result.add(List.of(i, j, k));
                    }
                }
            }
        }
        return result;
    }

    private static List<List<Integer>> bombs(List<Integer> hand) {
        List<List<Integer>> result = new ArrayList<>();
        for (int i = 0; i < hand.size(); i++) {
            for (int j = i + 1; j < hand.size(); j++) {
                for (int k = j + 1; k < hand.size(); k++) {
                    for (int l = k + 1; l < hand.size(); l++) {
                        int a = hand.get(i);
                        if (a == hand.get(j) && a == hand.get(k) && a == hand.get(l)) {
                            result.add(List.of(i, j, k, l));
                        }
                    }
                }
            }
        }
        return result;
    }

    private static List<List<Integer>> rocket(List<Integer> hand) {
        int small = -1, big = -1;
        for (int i = 0; i < hand.size(); i++) {
            if (hand.get(i) == 16) small = i;
            if (hand.get(i) == 17) big = i;
        }
        return small >= 0 && big >= 0 ? List.of(List.of(small, big)) : Collections.emptyList();
    }

    private static List<List<Integer>> candidates(List<Integer> hand) {
        Set<List<Integer>> result = new LinkedHashSet<>();
        List<List<Integer>> singles = singles(hand);
        List<List<Integer>> pairs = pairs(hand);
        List<List<Integer>> triples = triples(hand);
        result.addAll(singles);
        result.addAll(pairs);
        result.addAll(triples);
        result.addAll(bombs(hand));
        result.addAll(rocket(hand));

        // 带牌可以来自 2 和王；穷举可用踢脚，避免先遇到炸弹余张就错过合法牌。
        for (List<Integer> triple : triples) {
            for (int index = 0; index < hand.size(); index++) {
                if (!triple.contains(index)) result.add(combine(triple, List.of(index)));
            }
            for (List<Integer> pair : pairs) {
                if (Collections.disjoint(triple, pair)) result.add(combine(triple, pair));
            }
        }

        addStraights(hand, result);
        addStraightPairs(hand, result);
        addPlanes(hand, result);
        addFourWithWings(hand, result);
        return new ArrayList<>(result);
    }

    private static void addStraights(List<Integer> hand, Set<List<Integer>> result) {
        for (int start = 3; start <= 14; start++) {
            List<Integer> run = new ArrayList<>();
            for (int end = start; end <= 14; end++) {
                int index = firstIndex(hand, end, run);
                if (index < 0) break;
                run.add(index);
                if (run.size() >= 5) result.add(new ArrayList<>(run));
            }
        }
    }

    private static void addStraightPairs(List<Integer> hand, Set<List<Integer>> result) {
        for (int start = 3; start <= 14; start++) {
            List<Integer> run = new ArrayList<>();
            for (int end = start; end <= 14; end++) {
                int first = firstIndex(hand, end, run);
                int second = first < 0 ? -1 : firstIndex(hand, end, withIndex(run, first));
                if (first < 0 || second < 0) break;
                run.add(first);
                run.add(second);
                if (run.size() >= 6) result.add(new ArrayList<>(run));
            }
        }
    }

    private static void addPlanes(List<Integer> hand, Set<List<Integer>> result) {
        for (int start = 3; start <= 14; start++) {
            List<Integer> core = new ArrayList<>();
            for (int end = start; end <= 14; end++) {
                List<Integer> triple = firstIndices(hand, end, 3);
                if (triple.isEmpty()) break;
                core.addAll(triple);
                int length = end - start + 1;
                if (length < 2) continue;
                result.add(new ArrayList<>(core));

                List<Integer> remaining = remainingIndices(hand.size(), core);
                addAttachedCombinations(remaining, core, length, result);
                addAttachedCombinations(remaining, core, length * 2, result);
            }
        }
    }

    private static void addFourWithWings(List<Integer> hand, Set<List<Integer>> result) {
        for (int value = 3; value <= 15; value++) {
            List<Integer> core = firstIndices(hand, value, 4);
            if (core.isEmpty()) continue;
            List<Integer> remaining = remainingIndices(hand.size(), core);
            addAttachedCombinations(remaining, core, 2, result);
            addAttachedCombinations(remaining, core, 4, result);
        }
    }

    private static void addAttachedCombinations(List<Integer> available, List<Integer> core, int count,
                                                Set<List<Integer>> result) {
        List<List<Integer>> wings = new ArrayList<>();
        chooseIndices(available, count, 0, new ArrayList<>(), wings);
        for (List<Integer> wing : wings) result.add(combine(core, wing));
    }

    private static void chooseIndices(List<Integer> available, int count, int start, List<Integer> chosen,
                                      List<List<Integer>> result) {
        if (count == 0) {
            result.add(new ArrayList<>(chosen));
            return;
        }
        for (int i = start; i <= available.size() - count; i++) {
            chosen.add(available.get(i));
            chooseIndices(available, count - 1, i + 1, chosen, result);
            chosen.remove(chosen.size() - 1);
        }
    }

    private static List<Integer> firstIndices(List<Integer> hand, int value, int count) {
        List<Integer> result = new ArrayList<>();
        for (int i = 0; i < hand.size() && result.size() < count; i++) {
            if (hand.get(i) == value) result.add(i);
        }
        return result.size() == count ? result : Collections.emptyList();
    }

    private static List<Integer> remainingIndices(int size, List<Integer> excluded) {
        List<Integer> result = new ArrayList<>();
        for (int i = 0; i < size; i++) if (!excluded.contains(i)) result.add(i);
        return result;
    }

    private static List<Integer> combine(List<Integer> first, List<Integer> second) {
        List<Integer> result = new ArrayList<>(first);
        result.addAll(second);
        return result;
    }

    private static List<Integer> withIndex(List<Integer> source, int value) {
        List<Integer> result = new ArrayList<>(source);
        result.add(value);
        return result;
    }

    private static int[] cardCounts(List<Integer> hand) {
        int[] counts = new int[18];
        for (int card : hand) counts[card]++;
        return counts;
    }

    /** Penalize a normal/hard response that consumes only part of a pair, triple, or bomb. */
    private static int brokenGroupPenalty(List<Integer> hand, int[] handCounts, List<Integer> candidate) {
        int[] playedCounts = new int[handCounts.length];
        for (int index : candidate) playedCounts[hand.get(index)]++;

        int penalty = 0;
        for (int card = 3; card <= 17; card++) {
            int held = handCounts[card];
            int played = playedCounts[card];
            if (played == 0 || played == held) continue;
            if (held == 2) penalty += 2;
            else if (held == 3) penalty += 4;
            else if (held >= 4) penalty += 8;
        }
        return penalty;
    }

    private static int firstIndex(List<Integer> hand, int value, List<Integer> used) {
        for (int i = 0; i < hand.size(); i++) {
            if (hand.get(i) == value && !used.contains(i)) return i;
        }
        return -1;
    }
}
