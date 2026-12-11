package com.gomoku.game;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;

/** 服务端权威的双人战舰：逐舰同步部署，随后轮流射击；舰位按观察者严格裁剪。 */
public final class BattleshipEngine implements GameEngine {
    public static final int SIZE = 10;
    public static final int PLACE_ACTION = 100;
    public static final int FIRE_ACTION = 0;
    public static final int HORIZONTAL = 1;
    public static final int VERTICAL = 2;
    public static final int[] FLEET_LENGTHS = {5, 4, 3, 3, 2};
    public static final String[] FLEET_NAMES = {"航母", "战列舰", "巡洋舰", "潜艇", "驱逐舰"};
    private static final int MISS = 1, HIT = 2;

    private final Random random;
    /** shipAt[side][row][col] = 舰只下标，-1 表示海面。 */
    private final int[][][] shipAt = new int[3][SIZE][SIZE];
    /** shots[attacker][row][col] = 0 未射击，1 未命中，2 命中。 */
    private final int[][][] shots = new int[3][SIZE][SIZE];
    private final int[][] shipHits = new int[3][FLEET_LENGTHS.length];
    /** sunkShips[side][ship] is public fleet status; ship positions remain private. */
    private final boolean[][] sunkShips = new boolean[3][FLEET_LENGTHS.length];
    private final int[] placedCount = new int[3];
    private final boolean[] forfeited = new boolean[3];
    private final String[] names = new String[3];
    private final List<int[]> history = new ArrayList<>();
    private final List<int[]> effects = new ArrayList<>();
    private final List<String> log = new ArrayList<>();

    private int placementRound;
    private int turn = 1;
    private boolean deploying = true;
    private boolean over;
    private Integer winner;
    private Map<String, Object> lastAction;

    public BattleshipEngine() { this(new Random()); }
    BattleshipEngine(Random random) { this.random = Objects.requireNonNull(random); reset(); }

    @Override public GameType type() { return GameType.BATTLESHIP; }

    @Override public void configurePlayers(int count) {
        if (count != 2) throw new IllegalArgumentException("战舰仅支持双人对战");
    }

    @Override public void reset() {
        for (int side = 1; side <= 2; side++) {
            for (int[] row : shipAt[side]) Arrays.fill(row, -1);
            for (int[] row : shots[side]) Arrays.fill(row, 0);
            Arrays.fill(shipHits[side], 0);
            Arrays.fill(sunkShips[side], false);
        }
        Arrays.fill(placedCount, 0);
        Arrays.fill(forfeited, false);
        history.clear(); effects.clear(); log.clear();
        placementRound = 0; turn = 1; deploying = true; over = false; winner = null; lastAction = null;
        log.add("战舰开局：双方秘密部署 5 艘舰船，再轮流搜索海域");
    }

    @Override public void setPlayerName(int side, String name) {
        if (side >= 1 && side <= 2 && name != null && !name.isEmpty()) names[side] = name;
    }

    @Override public boolean simultaneousTurn() { return deploying; }

    /** 每艘舰分别是一轮同步部署；射击阶段按手数版本锁定单个行动者。 */
    @Override public int getActionRound() { return placementRound; }

    @Override public boolean isAwaitingAction(int side) {
        if (over || side < 1 || side > 2 || forfeited[side]) return false;
        return deploying ? placedCount[side] == placementRound : turn == side;
    }

    @Override public boolean applyMove(MoveCommand command, int side) {
        if (command == null || !command.hasAction() || !isAwaitingAction(side)) return false;
        if (deploying) return placeShip(command, side);
        return fire(command, side);
    }

    private boolean placeShip(MoveCommand command, int side) {
        if (command.getAction() != PLACE_ACTION || command.getTargetIndex() != placementRound
                || !canPlace(side, placementRound, command.getRow(), command.getCol(), command.getTargetSide())) return false;
        int row = command.getRow(), col = command.getCol(), orientation = command.getTargetSide();
        int length = FLEET_LENGTHS[placementRound];
        for (int offset = 0; offset < length; offset++) {
            int r = row + (orientation == VERTICAL ? offset : 0);
            int c = col + (orientation == HORIZONTAL ? offset : 0);
            shipAt[side][r][c] = placementRound;
        }
        placedCount[side]++;
        record(new int[]{side, PLACE_ACTION, row, col, orientation, placementRound});
        log.add(nameOf(side) + " 秘密部署了第 " + (placementRound + 1) + " 艘舰船");
        lastAction = action("DEPLOYED", side, -1, -1, false, null);

        if (placedCount[1] == placementRound + 1 && placedCount[2] == placementRound + 1) {
            placementRound++;
            if (placementRound == FLEET_LENGTHS.length) {
                deploying = false;
                turn = random.nextBoolean() ? 1 : 2;
                log.add("舰队部署完毕，" + nameOf(turn) + " 先行搜索");
            }
        }
        return true;
    }

    private boolean fire(MoveCommand command, int side) {
        int row = command.getRow(), col = command.getCol();
        if (command.getAction() != FIRE_ACTION || command.hasTarget() || row < 0 || row >= SIZE || col < 0 || col >= SIZE
                || shots[side][row][col] != 0) return false;
        int target = 3 - side;
        int ship = shipAt[target][row][col];
        boolean hit = ship >= 0;
        shots[side][row][col] = hit ? HIT : MISS;
        if (hit) {
            shipHits[target][ship]++;
            if (shipHits[target][ship] == FLEET_LENGTHS[ship]) sunkShips[target][ship] = true;
        }
        String sunk = hit && shipHits[target][ship] == FLEET_LENGTHS[ship] ? FLEET_NAMES[ship] : null;
        lastAction = action(hit ? "HIT" : "MISS", side, row, col, hit, sunk);
        record(new int[]{side, FIRE_ACTION, row, col, hit ? HIT : MISS, ship, sunk == null ? 0 : 1});
        log.add(nameOf(side) + " 射击 " + coordinate(row, col) + (hit ? "命中" : "未命中")
                + (sunk == null ? "" : "，击沉" + sunk));
        if (allSunk(target)) {
            over = true; winner = side;
            log.add(nameOf(side) + " 击沉对方全部舰队，获胜");
        } else {
            turn = target;
        }
        return true;
    }

    private static Map<String, Object> action(String kind, int side, int row, int col, boolean hit, String sunk) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("kind", kind); result.put("side", side); result.put("row", row); result.put("col", col);
        result.put("hit", hit); result.put("sunk", sunk);
        return result;
    }

    private boolean allSunk(int side) {
        for (int i = 0; i < FLEET_LENGTHS.length; i++) if (shipHits[side][i] < FLEET_LENGTHS[i]) return false;
        return true;
    }

    private boolean canPlace(int side, int ship, int row, int col, int orientation) {
        if (side < 1 || side > 2 || ship < 0 || ship >= FLEET_LENGTHS.length
                || (orientation != HORIZONTAL && orientation != VERTICAL)) return false;
        int length = FLEET_LENGTHS[ship];
        if (row < 0 || col < 0 || (orientation == HORIZONTAL && col + length > SIZE)
                || (orientation == VERTICAL && row + length > SIZE)) return false;
        for (int offset = 0; offset < length; offset++) {
            int r = row + (orientation == VERTICAL ? offset : 0);
            int c = col + (orientation == HORIZONTAL ? offset : 0);
            if (shipAt[side][r][c] >= 0) return false;
        }
        return true;
    }

    public List<int[]> getLegalPlacements(int side) {
        List<int[]> result = new ArrayList<>();
        if (!deploying || !isAwaitingAction(side)) return result;
        for (int orientation : new int[]{HORIZONTAL, VERTICAL}) {
            for (int row = 0; row < SIZE; row++) for (int col = 0; col < SIZE; col++) {
                if (canPlace(side, placementRound, row, col, orientation)) result.add(new int[]{row, col, orientation});
            }
        }
        return result;
    }

    public int getNextShipLength() { return deploying && placementRound < FLEET_LENGTHS.length ? FLEET_LENGTHS[placementRound] : 0; }
    public int getNextShipIndex() { return deploying ? placementRound : -1; }
    public int[][] getShotsSnapshot(int side) { return side >= 1 && side <= 2 ? copy(shots[side]) : new int[SIZE][SIZE]; }

    /** Remaining public ship lengths only; the opponent's coordinates stay private. */
    int[] getRemainingFleetLengths(int defenderSide) {
        if (defenderSide < 1 || defenderSide > 2) return new int[0];
        int count = 0;
        for (int ship = 0; ship < FLEET_LENGTHS.length; ship++) if (!sunkShips[defenderSide][ship]) count++;
        int[] result = new int[count];
        for (int ship = 0, index = 0; ship < FLEET_LENGTHS.length; ship++) {
            if (!sunkShips[defenderSide][ship]) result[index++] = FLEET_LENGTHS[ship];
        }
        return result;
    }

    @Override public boolean forfeit(int side) {
        if (over || side < 1 || side > 2 || forfeited[side]) return false;
        forfeited[side] = true; over = true; winner = 3 - side;
        record(new int[]{side, -1, winner});
        log.add(nameOf(side) + " 退出对局，" + nameOf(winner) + " 获胜");
        lastAction = action("FORFEIT", side, -1, -1, false, null);
        return true;
    }

    @Override public boolean isActive(int side) { return side >= 1 && side <= 2 && !forfeited[side]; }
    @Override public int getCurrentTurn() { return turn; }
    @Override public boolean isOver() { return over; }
    @Override public Integer getWinner() { return winner; }
    @Override public String getScoreSummary() {
        if (!over || winner == null) return null;
        int loser = 3 - winner;
        return forfeited[loser] ? nameOf(loser) + " 退出对局，" + nameOf(winner) + " 获胜"
                : nameOf(winner) + " 击沉敌方舰队";
    }
    @Override public List<int[]> getMoveHistory() { return copyRecords(history); }
    @Override public List<int[]> getLastMoveEffects() { return copyRecords(effects); }
    @Override public int getMoveCount() { return history.size(); }
    @Override public int getMoveSeq() { return history.size(); }
    @Override public int getStepTimeSeconds() { return 45; }
    @Override public int getTotalTimeSeconds() { return 900; }

    @Override public Object getViewState(int viewerSide) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("kind", "BATTLESHIP"); view.put("phase", over ? "OVER" : deploying ? "DEPLOY" : "FIRE");
        view.put("turn", turn); view.put("over", over); view.put("winner", winner);
        view.put("placementRound", placementRound); view.put("nextShipIndex", getNextShipIndex());
        view.put("nextShipLength", getNextShipLength()); view.put("fleetLengths", FLEET_LENGTHS.clone());
        view.put("actionRound", getActionRound()); view.put("lastAction", lastAction);
        view.put("players", playerViews());
        Map<String, int[][]> publicShots = new LinkedHashMap<>();
        publicShots.put("1", copy(shots[1])); publicShots.put("2", copy(shots[2]));
        view.put("shots", publicShots);

        if (viewerSide >= 1 && viewerSide <= 2) {
            view.put("ownGrid", ownGrid(viewerSide));
            view.put("legalPlacements", getLegalPlacements(viewerSide));
            if (over) view.put("enemyFleet", copy(shipAt[3 - viewerSide]));
        } else if (over) {
            Map<String, int[][]> fleets = new LinkedHashMap<>();
            fleets.put("1", copy(shipAt[1])); fleets.put("2", copy(shipAt[2]));
            view.put("revealedFleets", fleets);
        }
        view.put("log", new ArrayList<>(log.subList(Math.max(0, log.size() - 12), log.size())));
        return view;
    }

    private List<Map<String, Object>> playerViews() {
        List<Map<String, Object>> result = new ArrayList<>();
        for (int side = 1; side <= 2; side++) {
            int shipsRemaining = 0;
            for (int ship = 0; ship < FLEET_LENGTHS.length; ship++) {
                if (shipHits[side][ship] < FLEET_LENGTHS[ship]) shipsRemaining++;
            }
            int hits = 0, shotsMade = 0;
            for (int r = 0; r < SIZE; r++) for (int c = 0; c < SIZE; c++) {
                if (shots[3 - side][r][c] == HIT) hits++;
                if (shots[side][r][c] != 0) shotsMade++;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("side", side); item.put("name", nameOf(side)); item.put("active", isActive(side));
            item.put("placedCount", placedCount[side]); item.put("shipsRemaining", shipsRemaining);
            item.put("sunkShips", sunkShips[side].clone());
            item.put("hitsReceived", hits); item.put("shotsMade", shotsMade); result.add(item);
        }
        return result;
    }

    /** 0 海面，1 完整舰船，2 被击中的舰船，3 被击中的空海面。 */
    private int[][] ownGrid(int side) {
        int[][] grid = new int[SIZE][SIZE];
        for (int r = 0; r < SIZE; r++) for (int c = 0; c < SIZE; c++) {
            if (shots[3 - side][r][c] == MISS) grid[r][c] = 3;
            else if (shots[3 - side][r][c] == HIT) grid[r][c] = 2;
            else if (shipAt[side][r][c] >= 0) grid[r][c] = 1;
        }
        return grid;
    }

    private String nameOf(int side) { return names[side] == null ? "玩家" + side : names[side]; }
    private static String coordinate(int row, int col) { return String.valueOf((char) ('A' + row)) + (col + 1); }
    private static int[][] copy(int[][] source) {
        int[][] result = new int[source.length][];
        for (int i = 0; i < source.length; i++) result[i] = source[i].clone();
        return result;
    }
    private void record(int[] move) { history.add(move); effects.clear(); }
    private static List<int[]> copyRecords(List<int[]> source) {
        List<int[]> result = new ArrayList<>(source.size());
        for (int[] item : source) result.add(item.clone());
        return result;
    }
}
