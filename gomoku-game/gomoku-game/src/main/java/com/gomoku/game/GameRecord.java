package com.gomoku.game;

import java.util.ArrayList;
import java.util.List;

/**
 * 对局记录 — 一局完整对局的可持久化快照
 *
 * 用途：
 * - 战绩页查询（谁跟谁、什么时候、谁赢了、ELO 变化多少）
 * - 事后复盘（moveHistory + moveEffects 足以在任意端重建终局盘面）
 *
 * 约定：
 * - {@link #ranked} 为 true 表示 PvP 计分局（双方都是真人），战绩统计只认这个
 * - AI 局也会存档（便于复盘），但 ranked=false、ELO 变化恒为 0
 * - 手数过多时 {@link #moveHistory} 可能为 null（只留元信息），避免单文件过大
 */
public class GameRecord {

    /** 记录 ID（时间戳 + 短随机串，同时作为文件名） */
    private String id;
    /** 游戏类型名（GOMOKU / REVERSI / GO9 / XIANGQI / CONNECT4） */
    private String gameType;
    /** 房间 ID */
    private String roomId;
    /** 开局时间戳（毫秒） */
    private long startedAt;
    /** 结束时间戳（毫秒） */
    private long endedAt;
    /** 胜者昵称；平局为 null */
    private String winnerName;
    /** 结束原因（五子连珠 / 认输 / 断线超时 …） */
    private String reason;
    /** 总手数 */
    private int moveCount;
    /** 是否计分局（双方真人） */
    private boolean ranked;
    /** 结算时生效的限时活动；无活动为 null / 0。经验按此倍率追加，活动结束后不追溯 */
    private String eventId;
    private String eventTitle;
    private int eventXpPercent;

    /** 参战方（真人 + AI），每方一条 */
    private List<Participant> participants = new ArrayList<>();
    /** 棋谱：每手 {row, col, side}，象棋为五元素；停一手为负数行 */
    private List<int[]> moveHistory;
    /** 与 moveHistory 对齐的每手盘面变化（提子/翻转/移动） */
    private List<List<int[]>> moveEffects;
    /** 点格棋、飞行棋公开复盘用的终局离场座位号；不存放完整引擎视图，避免泄露隐藏信息。 */
    private List<Integer> terminalInactiveSides;
    /**
     * 随机开局玩法的初始盘面（暗棋等）；固定开局为 null。
     * 没有它，复盘只能从模块默认空盘重建，暗棋会丢失全部底牌位置。
     */
    private int[][] initialBoard;
    /**
     * 21 点公开复盘快照。玩家行动历史只记录要牌/停牌/离场，
     * 因此需要单独保存开局手牌和庄家最终牌面才能在时间轴上重建牌桌。
     */
    private BlackjackReplaySnapshot blackjackReplay;
    /** UNO 公开复盘快照：只保存手牌数量与公开顶牌，不保存任何私牌内容。 */
    private UnoReplaySnapshot unoReplay;
    /** 比大小公开复盘快照：只保存整轮揭晓后的牌面，不保存未揭晓暗选。 */
    private HighCardReplaySnapshot highCardReplay;
    /** 骰子竞速公开复盘快照：骰点揭晓和轮次结算分开记录，不保存未揭晓决定。 */
    private DiceRaceReplaySnapshot diceRaceReplay;

    public static class BlackjackReplaySnapshot {
        private List<List<Integer>> playerHands;
        private List<Integer> dealerInitial;
        private List<Integer> dealerFinal;

        public BlackjackReplaySnapshot() {}

        public BlackjackReplaySnapshot(List<List<Integer>> playerHands,
                                       List<Integer> dealerInitial,
                                       List<Integer> dealerFinal) {
            this.playerHands = playerHands;
            this.dealerInitial = dealerInitial;
            this.dealerFinal = dealerFinal;
        }

        public List<List<Integer>> getPlayerHands() { return playerHands; }
        public void setPlayerHands(List<List<Integer>> playerHands) { this.playerHands = playerHands; }
        public List<Integer> getDealerInitial() { return dealerInitial; }
        public void setDealerInitial(List<Integer> dealerInitial) { this.dealerInitial = dealerInitial; }
        public List<Integer> getDealerFinal() { return dealerFinal; }
        public void setDealerFinal(List<Integer> dealerFinal) { this.dealerFinal = dealerFinal; }
    }

    public static class UnoReplaySnapshot {
        private List<Integer> initialHandCounts;
        private int initialTopColor;
        private int initialTopValue;
        private int initialActiveColor;
        private int initialDirection;

        public UnoReplaySnapshot() {}

        public UnoReplaySnapshot(List<Integer> initialHandCounts, int initialTopColor,
                                 int initialTopValue, int initialActiveColor, int initialDirection) {
            this.initialHandCounts = initialHandCounts;
            this.initialTopColor = initialTopColor;
            this.initialTopValue = initialTopValue;
            this.initialActiveColor = initialActiveColor;
            this.initialDirection = initialDirection;
        }

        public List<Integer> getInitialHandCounts() { return initialHandCounts; }
        public void setInitialHandCounts(List<Integer> value) { initialHandCounts = value; }
        public int getInitialTopColor() { return initialTopColor; }
        public void setInitialTopColor(int value) { initialTopColor = value; }
        public int getInitialTopValue() { return initialTopValue; }
        public void setInitialTopValue(int value) { initialTopValue = value; }
        public int getInitialActiveColor() { return initialActiveColor; }
        public void setInitialActiveColor(int value) { initialActiveColor = value; }
        public int getInitialDirection() { return initialDirection; }
        public void setInitialDirection(int value) { initialDirection = value; }
    }

    public static class HighCardReplaySnapshot {
        private List<Integer> initialHandCounts;
        private List<HighCardRound> rounds;

        public HighCardReplaySnapshot() {}

        public HighCardReplaySnapshot(List<Integer> initialHandCounts, List<HighCardRound> rounds) {
            this.initialHandCounts = initialHandCounts;
            this.rounds = rounds;
        }

        public List<Integer> getInitialHandCounts() { return initialHandCounts; }
        public void setInitialHandCounts(List<Integer> value) { initialHandCounts = value; }
        public List<HighCardRound> getRounds() { return rounds; }
        public void setRounds(List<HighCardRound> value) { rounds = value; }
    }

    public static class HighCardRound {
        private int round;
        private int points;
        private List<HighCardSeat> players;

        public HighCardRound() {}

        public HighCardRound(int round, int points, List<HighCardSeat> players) {
            this.round = round;
            this.points = points;
            this.players = players;
        }

        public int getRound() { return round; }
        public void setRound(int value) { round = value; }
        public int getPoints() { return points; }
        public void setPoints(int value) { points = value; }
        public List<HighCardSeat> getPlayers() { return players; }
        public void setPlayers(List<HighCardSeat> value) { players = value; }
    }

    public static class HighCardSeat {
        private int side;
        private boolean active;
        private int card;
        private int effectiveCard;
        private boolean ace;
        private int points;

        public HighCardSeat() {}

        public HighCardSeat(int side, boolean active, int card, int effectiveCard, boolean ace, int points) {
            this.side = side;
            this.active = active;
            this.card = card;
            this.effectiveCard = effectiveCard;
            this.ace = ace;
            this.points = points;
        }

        public int getSide() { return side; }
        public void setSide(int value) { side = value; }
        public boolean isActive() { return active; }
        public void setActive(boolean value) { active = value; }
        public int getCard() { return card; }
        public void setCard(int value) { card = value; }
        public int getEffectiveCard() { return effectiveCard; }
        public void setEffectiveCard(int value) { effectiveCard = value; }
        public boolean isAce() { return ace; }
        public void setAce(boolean value) { ace = value; }
        public int getPoints() { return points; }
        public void setPoints(int value) { points = value; }
    }

    public static class DiceRaceReplaySnapshot {
        private List<DiceRaceRound> rounds;
        private List<DiceRaceSeat> terminalPlayers;

        public DiceRaceReplaySnapshot() {}

        public DiceRaceReplaySnapshot(List<DiceRaceRound> rounds, List<DiceRaceSeat> terminalPlayers) {
            this.rounds = rounds;
            this.terminalPlayers = terminalPlayers;
        }

        DiceRaceReplaySnapshot copy() {
            List<DiceRaceRound> result = new ArrayList<>();
            if (rounds != null) for (DiceRaceRound source : rounds) {
                result.add(source == null ? null : new DiceRaceRound(source.round, source.revealedAtMoveCount,
                        copySeats(source.revealedPlayers), source.settledAtMoveCount, copySeats(source.settledPlayers)));
            }
            return new DiceRaceReplaySnapshot(result, copySeats(terminalPlayers));
        }

        private static List<DiceRaceSeat> copySeats(List<DiceRaceSeat> source) {
            if (source == null) return null;
            List<DiceRaceSeat> result = new ArrayList<>(source.size());
            for (DiceRaceSeat seat : source) {
                result.add(seat == null ? null : new DiceRaceSeat(seat.side, seat.active, seat.choice,
                        seat.firstDie, seat.secondDie, seat.pendingScore, seat.decision, seat.push,
                        seat.roundScore, seat.totalScore, seat.streak, seat.shieldAvailable));
            }
            return result;
        }

        public List<DiceRaceRound> getRounds() { return rounds; }
        public void setRounds(List<DiceRaceRound> value) { rounds = value; }
        public List<DiceRaceSeat> getTerminalPlayers() { return terminalPlayers; }
        public void setTerminalPlayers(List<DiceRaceSeat> value) { terminalPlayers = value; }
    }

    public static class DiceRaceRound {
        private int round;
        private int revealedAtMoveCount;
        private List<DiceRaceSeat> revealedPlayers;
        private int settledAtMoveCount = -1;
        private List<DiceRaceSeat> settledPlayers;

        public DiceRaceRound() {}

        public DiceRaceRound(int round, int revealedAtMoveCount, List<DiceRaceSeat> revealedPlayers,
                             int settledAtMoveCount, List<DiceRaceSeat> settledPlayers) {
            this.round = round;
            this.revealedAtMoveCount = revealedAtMoveCount;
            this.revealedPlayers = revealedPlayers;
            this.settledAtMoveCount = settledAtMoveCount;
            this.settledPlayers = settledPlayers;
        }

        public int getRound() { return round; }
        public void setRound(int value) { round = value; }
        public int getRevealedAtMoveCount() { return revealedAtMoveCount; }
        public void setRevealedAtMoveCount(int value) { revealedAtMoveCount = value; }
        public List<DiceRaceSeat> getRevealedPlayers() { return revealedPlayers; }
        public void setRevealedPlayers(List<DiceRaceSeat> value) { revealedPlayers = value; }
        public int getSettledAtMoveCount() { return settledAtMoveCount; }
        public void setSettledAtMoveCount(int value) { settledAtMoveCount = value; }
        public List<DiceRaceSeat> getSettledPlayers() { return settledPlayers; }
        public void setSettledPlayers(List<DiceRaceSeat> value) { settledPlayers = value; }
    }

    public static class DiceRaceSeat {
        private int side;
        private boolean active;
        private int choice = -1;
        private int firstDie;
        private int secondDie;
        private int pendingScore;
        private int decision = -1;
        private int push;
        private int roundScore;
        private int totalScore;
        private int streak;
        private boolean shieldAvailable;

        public DiceRaceSeat() {}

        public DiceRaceSeat(int side, boolean active, int choice, int firstDie, int secondDie, int pendingScore,
                            int decision, int push, int roundScore, int totalScore, int streak,
                            boolean shieldAvailable) {
            this.side = side;
            this.active = active;
            this.choice = choice;
            this.firstDie = firstDie;
            this.secondDie = secondDie;
            this.pendingScore = pendingScore;
            this.decision = decision;
            this.push = push;
            this.roundScore = roundScore;
            this.totalScore = totalScore;
            this.streak = streak;
            this.shieldAvailable = shieldAvailable;
        }

        public int getSide() { return side; }
        public void setSide(int value) { side = value; }
        public boolean isActive() { return active; }
        public void setActive(boolean value) { active = value; }
        public int getChoice() { return choice; }
        public void setChoice(int value) { choice = value; }
        public int getFirstDie() { return firstDie; }
        public void setFirstDie(int value) { firstDie = value; }
        public int getSecondDie() { return secondDie; }
        public void setSecondDie(int value) { secondDie = value; }
        public int getPendingScore() { return pendingScore; }
        public void setPendingScore(int value) { pendingScore = value; }
        public int getDecision() { return decision; }
        public void setDecision(int value) { decision = value; }
        public int getPush() { return push; }
        public void setPush(int value) { push = value; }
        public int getRoundScore() { return roundScore; }
        public void setRoundScore(int value) { roundScore = value; }
        public int getTotalScore() { return totalScore; }
        public void setTotalScore(int value) { totalScore = value; }
        public int getStreak() { return streak; }
        public void setStreak(int value) { streak = value; }
        public boolean isShieldAvailable() { return shieldAvailable; }
        public void setShieldAvailable(boolean value) { shieldAvailable = value; }
    }

    /**
     * 一方的对局结果与 ELO 变化
     */
    public static class Participant {
        private String playerId;
        private String identityId;
        public String getIdentityId() { return identityId; }
        public void setIdentityId(String identityId) { this.identityId = identityId; }
        private String name;
        private int side;
        /** WIN / LOSE / DRAW */
        private String result;
        /** AI 玩家为 true（不计 ELO、不进真人战绩） */
        private boolean ai;
        private int eloBefore;
        private int eloAfter;
        private int eloChange;
        /**
         * 本局实际使用的套牌名（仅卡牌对战；其他玩法为 null）。
         * 存的是引擎实际生效的套牌，而不是玩家提交值 —— 自定义配比非法时
         * 服务端会回落均衡，若照抄提交值，记录会撒谎。
         */
        private String deck;
        /** 套牌中文标签（均衡/快攻/控制/自定义），便于前端直接展示 */
        private String deckLabel;
        /** 自定义套牌配比摘要，如「步兵×6 · 弓箭手×6…」；预组为 null */
        private String deckSummary;

        public Participant() {}

        public Participant(String playerId, String name, int side, String result, boolean ai,
                           int eloBefore, int eloAfter, int eloChange) {
            this.playerId = playerId;
            this.name = name;
            this.side = side;
            this.result = result;
            this.ai = ai;
            this.eloBefore = eloBefore;
            this.eloAfter = eloAfter;
            this.eloChange = eloChange;
        }

        public String getPlayerId() { return playerId; }
        public void setPlayerId(String playerId) { this.playerId = playerId; }

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }

        public int getSide() { return side; }
        public void setSide(int side) { this.side = side; }

        public String getResult() { return result; }
        public void setResult(String result) { this.result = result; }

        public boolean isAi() { return ai; }
        public void setAi(boolean ai) { this.ai = ai; }

        public int getEloBefore() { return eloBefore; }
        public void setEloBefore(int eloBefore) { this.eloBefore = eloBefore; }

        public int getEloAfter() { return eloAfter; }
        public void setEloAfter(int eloAfter) { this.eloAfter = eloAfter; }

        public int getEloChange() { return eloChange; }
        public void setEloChange(int eloChange) { this.eloChange = eloChange; }

        public String getDeck() { return deck; }
        public void setDeck(String deck) { this.deck = deck; }

        public String getDeckLabel() { return deckLabel; }
        public void setDeckLabel(String deckLabel) { this.deckLabel = deckLabel; }

        public String getDeckSummary() { return deckSummary; }
        public void setDeckSummary(String deckSummary) { this.deckSummary = deckSummary; }
    }

    // Getters / Setters

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getGameType() { return gameType; }
    public void setGameType(String gameType) { this.gameType = gameType; }

    public String getRoomId() { return roomId; }
    public void setRoomId(String roomId) { this.roomId = roomId; }

    public long getStartedAt() { return startedAt; }
    public void setStartedAt(long startedAt) { this.startedAt = startedAt; }

    public long getEndedAt() { return endedAt; }
    public void setEndedAt(long endedAt) { this.endedAt = endedAt; }

    public String getWinnerName() { return winnerName; }
    public void setWinnerName(String winnerName) { this.winnerName = winnerName; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public int getMoveCount() { return moveCount; }
    public void setMoveCount(int moveCount) { this.moveCount = moveCount; }

    public boolean isRanked() { return ranked; }
    public void setRanked(boolean ranked) { this.ranked = ranked; }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }

    public String getEventTitle() { return eventTitle; }
    public void setEventTitle(String eventTitle) { this.eventTitle = eventTitle; }

    public int getEventXpPercent() { return eventXpPercent; }
    public void setEventXpPercent(int eventXpPercent) { this.eventXpPercent = eventXpPercent; }

    public List<Participant> getParticipants() { return participants; }
    public void setParticipants(List<Participant> participants) { this.participants = participants; }

    public List<int[]> getMoveHistory() { return moveHistory; }
    public void setMoveHistory(List<int[]> moveHistory) { this.moveHistory = moveHistory; }

    public List<List<int[]>> getMoveEffects() { return moveEffects; }
    public void setMoveEffects(List<List<int[]>> moveEffects) { this.moveEffects = moveEffects; }

    public List<Integer> getTerminalInactiveSides() { return terminalInactiveSides; }
    public void setTerminalInactiveSides(List<Integer> terminalInactiveSides) { this.terminalInactiveSides = terminalInactiveSides; }

    public int[][] getInitialBoard() { return initialBoard; }
    public void setInitialBoard(int[][] initialBoard) { this.initialBoard = initialBoard; }

    public BlackjackReplaySnapshot getBlackjackReplay() { return blackjackReplay; }
    public void setBlackjackReplay(BlackjackReplaySnapshot blackjackReplay) { this.blackjackReplay = blackjackReplay; }

    public UnoReplaySnapshot getUnoReplay() { return unoReplay; }
    public void setUnoReplay(UnoReplaySnapshot unoReplay) { this.unoReplay = unoReplay; }

    public HighCardReplaySnapshot getHighCardReplay() { return highCardReplay; }
    public void setHighCardReplay(HighCardReplaySnapshot highCardReplay) { this.highCardReplay = highCardReplay; }

    public DiceRaceReplaySnapshot getDiceRaceReplay() { return diceRaceReplay; }
    public void setDiceRaceReplay(DiceRaceReplaySnapshot diceRaceReplay) { this.diceRaceReplay = diceRaceReplay; }
}
