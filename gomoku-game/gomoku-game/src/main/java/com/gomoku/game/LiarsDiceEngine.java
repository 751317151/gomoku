package com.gomoku.game;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;

/** 骰盅吹牛：普通六面骰、数量优先加注、开盅输家减骰，最后在场者获胜。 */
public class LiarsDiceEngine implements GameEngine {
    public static final int STARTING_DICE = 5, MAX_PLAYERS = 8, CHALLENGE_ACTION = 0;
    private final Random random;
    private final int[][] dice = new int[MAX_PLAYERS + 1][];
    private final boolean[] departed = new boolean[MAX_PLAYERS + 1];
    private final String[] names = new String[MAX_PLAYERS + 1];
    private final List<int[]> history = new ArrayList<>(), lastEffects = new ArrayList<>();
    private final List<String> log = new ArrayList<>();
    private int playerCount = 4, turn, round, quantity, face, bidder;
    private boolean over;
    private Integer winner;
    private Reveal lastReveal;

    public LiarsDiceEngine() { this(new Random()); }
    LiarsDiceEngine(Random random) { this.random = Objects.requireNonNull(random); reset(); }

    @Override public GameType type() { return GameType.LIARS_DICE; }
    @Override public void configurePlayers(int count) {
        if (count < 2 || count > MAX_PLAYERS) throw new IllegalArgumentException("骰盅吹牛支持 2–8 人");
        playerCount = count;
    }
    @Override public void reset() {
        history.clear(); lastEffects.clear(); log.clear(); Arrays.fill(departed, false);
        turn = 1; round = 1; quantity = 0; face = 0; bidder = 0; over = false; winner = null; lastReveal = null;
        for (int side = 0; side <= MAX_PLAYERS; side++) {
            dice[side] = new int[side >= 1 && side <= playerCount ? STARTING_DICE : 0];
        }
        reroll();
        log.add("骰盅吹牛开始：每人 5 颗骰，1 点不是万能；加注或开盅，最后在场者获胜");
    }
    @Override public void setPlayerName(int side, String name) {
        if (side >= 1 && side <= MAX_PLAYERS && name != null && !name.isEmpty()) names[side] = name;
    }
    @Override public boolean isAwaitingAction(int side) { return !over && isActive(side) && turn == side; }
    @Override public int getActionRound() { return round; }

    @Override public boolean applyMove(MoveCommand command, int side) {
        if (command == null || !command.hasAction() || !isAwaitingAction(side)) return false;
        int action = command.getAction();
        if (action == CHALLENGE_ACTION) {
            if (bidder == 0) return false;
            challenge(side);
            return true;
        }
        int nextQuantity = action / 10, nextFace = action % 10;
        if (!legalBid(nextQuantity, nextFace)) return false;
        quantity = nextQuantity; face = nextFace; bidder = side;
        record(new int[]{side, 0, round, quantity, face});
        log.add(nameOf(side) + " 叫注至少 " + quantity + " 个 " + face + " 点");
        turn = nextActive(side);
        return true;
    }
    private boolean legalBid(int nextQuantity, int nextFace) {
        return nextQuantity >= 1 && nextQuantity <= getTotalDice() && nextFace >= 1 && nextFace <= 6
                && (nextQuantity > quantity || nextQuantity == quantity && nextFace > face);
    }
    public List<Integer> getLegalBids(int side) {
        List<Integer> result = new ArrayList<>();
        if (isAwaitingAction(side)) {
            for (int q = Math.max(1, quantity); q <= getTotalDice(); q++)
                for (int f = 1; f <= 6; f++) if (legalBid(q, f)) result.add(q * 10 + f);
        }
        return result;
    }
    private void challenge(int challenger) {
        int actual = 0;
        List<int[]> revealed = new ArrayList<>();
        for (int side = 1; side <= playerCount; side++) if (isActive(side)) {
            int[] item = new int[dice[side].length + 1]; item[0] = side;
            System.arraycopy(dice[side], 0, item, 1, dice[side].length); revealed.add(item);
            for (int value : dice[side]) if (value == face) actual++;
        }
        int loser = actual >= quantity ? challenger : bidder;
        int remaining = dice[loser].length - 1;
        lastReveal = new Reveal(round, quantity, face, bidder, challenger, actual, loser, remaining, revealed);
        List<Integer> values = new ArrayList<>(Arrays.asList(challenger, 1, round, quantity, face, bidder, actual, loser, remaining));
        for (int[] item : revealed) {
            values.add(item[0]); values.add(item.length - 1);
            for (int i = 1; i < item.length; i++) values.add(item[i]);
        }
        record(values.stream().mapToInt(Integer::intValue).toArray());
        log.add(nameOf(challenger) + " 开盅：" + face + " 点共有 " + actual + " 个，"
                + nameOf(loser) + " 失去 1 颗骰" + (remaining == 0 ? "，本局淘汰" : "（剩 " + remaining + " 颗）"));
        dice[loser] = Arrays.copyOf(dice[loser], remaining);
        if (finishIfOneRemains()) return;
        beginRound(isActive(loser) ? loser : nextActive(loser));
    }
    private void beginRound(int startingSide) {
        round++; quantity = 0; face = 0; bidder = 0; turn = startingSide; reroll();
    }
    private void reroll() {
        for (int side = 1; side <= playerCount; side++) if (isActive(side))
            for (int i = 0; i < dice[side].length; i++) dice[side][i] = random.nextInt(6) + 1;
    }
    private boolean finishIfOneRemains() {
        int survivors = 0, last = 0;
        for (int side = 1; side <= playerCount; side++) if (isActive(side)) { survivors++; last = side; }
        if (survivors > 1) return false;
        over = true; winner = survivors == 1 ? last : null; turn = last;
        log.add(winner == null ? "本局结束" : nameOf(winner) + " 成为最后留在场上的玩家，获胜");
        return true;
    }
    private int nextActive(int after) {
        for (int step = 1; step <= playerCount; step++) {
            int candidate = (after - 1 + step) % playerCount + 1;
            if (isActive(candidate)) return candidate;
        }
        return 0;
    }
    @Override public boolean forfeit(int side) {
        if (over || !isActive(side)) return false;
        departed[side] = true; dice[side] = new int[0]; lastReveal = null;
        quantity = 0; face = 0; bidder = 0;
        record(new int[]{side, 2, round, getTotalDice()});
        log.add(nameOf(side) + " 退出本局");
        if (!finishIfOneRemains()) {
            beginRound(nextActive(side));
            log.add("有人退出，本轮叫注作废；在场玩家重新摇骰，由 " + nameOf(turn) + " 先叫");
        }
        return true;
    }
    private void record(int[] move) {
        history.add(move); lastEffects.clear(); lastEffects.add(move.clone());
    }
    private static List<int[]> copyRecords(List<int[]> records) {
        List<int[]> copy = new ArrayList<>();
        for (int[] record : records) copy.add(record.clone());
        return copy;
    }
    private String nameOf(int side) { return names[side] == null ? "玩家" + side : names[side]; }
    @Override public boolean isActive(int side) { return side >= 1 && side <= playerCount && !departed[side] && dice[side].length > 0; }
    public int[] getDice(int side) { return side >= 1 && side <= playerCount ? dice[side].clone() : new int[0]; }
    public int getDiceCount(int side) { return side >= 1 && side <= playerCount ? dice[side].length : 0; }
    public int getPlayerCount() { return playerCount; }
    public int getTotalDice() { int result = 0; for (int side = 1; side <= playerCount; side++) if (isActive(side)) result += dice[side].length; return result; }
    public int getBidQuantity() { return quantity; }
    public int getBidFace() { return face; }
    public int getBidder() { return bidder; }
    public int getRound() { return round; }
    @Override public int getCurrentTurn() { return turn; }
    @Override public boolean isOver() { return over; }
    @Override public Integer getWinner() { return winner; }
    @Override public String getScoreSummary() { return over && winner != null ? nameOf(winner) + " 成为最后留在场上的玩家，剩余 " + getDiceCount(winner) + " 颗骰" : null; }
    @Override public List<int[]> getMoveHistory() { return copyRecords(history); }
    @Override public List<int[]> getLastMoveEffects() { return copyRecords(lastEffects); }
    @Override public int getMoveCount() { return history.size(); }
    @Override public int getMoveSeq() { return history.size(); }
    @Override public int getStepTimeSeconds() { return 30; }
    @Override public int getTotalTimeSeconds() { return 600; }

    @Override public Object getViewState(int viewerSide) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("kind", "LIARS_DICE"); view.put("turn", turn); view.put("over", over); view.put("winner", winner);
        view.put("round", round); view.put("totalDice", getTotalDice()); view.put("quantity", quantity); view.put("face", face); view.put("bidder", bidder);
        List<Integer> legal = getLegalBids(viewerSide);
        view.put("canBid", !legal.isEmpty()); view.put("canChallenge", isAwaitingAction(viewerSide) && bidder != 0); view.put("legalBids", legal);
        List<Map<String, Object>> players = new ArrayList<>();
        for (int side = 1; side <= playerCount; side++) {
            Map<String, Object> player = new LinkedHashMap<>();
            player.put("side", side); player.put("name", nameOf(side)); player.put("diceCount", dice[side].length);
            player.put("active", isActive(side)); player.put("departed", departed[side]);
            if (side == viewerSide) player.put("dice", dice[side].clone());
            players.add(player);
        }
        view.put("players", players); view.put("lastReveal", revealView());
        view.put("log", new ArrayList<>(log.subList(Math.max(0, log.size() - 12), log.size())));
        return view;
    }
    private Map<String, Object> revealView() {
        if (lastReveal == null) return null;
        Reveal reveal = lastReveal;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("round", reveal.round); result.put("quantity", reveal.quantity); result.put("face", reveal.face);
        result.put("bidder", reveal.bidder); result.put("challenger", reveal.challenger); result.put("actual", reveal.actual); result.put("loser", reveal.loser); result.put("remaining", reveal.remaining);
        List<Map<String, Object>> players = new ArrayList<>();
        for (int[] item : reveal.players) {
            Map<String, Object> player = new LinkedHashMap<>();
            player.put("side", item[0]); player.put("name", nameOf(item[0])); player.put("dice", Arrays.copyOfRange(item, 1, item.length)); players.add(player);
        }
        result.put("players", players); return result;
    }
    private static final class Reveal {
        private final int round, quantity, face, bidder, challenger, actual, loser, remaining;
        private final List<int[]> players;
        private Reveal(int round, int quantity, int face, int bidder, int challenger, int actual, int loser, int remaining, List<int[]> players) {
            this.round = round; this.quantity = quantity; this.face = face; this.bidder = bidder; this.challenger = challenger;
            this.actual = actual; this.loser = loser; this.remaining = remaining; this.players = copyRecords(players);
        }
    }

    void setDiceForTest(int side, int... values) {
        if (side < 1 || side > playerCount || values == null || values.length > STARTING_DICE) throw new IllegalArgumentException();
        for (int value : values) if (value < 1 || value > 6) throw new IllegalArgumentException();
        dice[side] = values.clone();
    }
}
