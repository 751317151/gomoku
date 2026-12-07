package com.gomoku.game;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** Reproducible full games through the same AI command/indices contract as rooms. */
class DoudizhuSeededSimulationTest {
    private static final int MAX_ACTIONS = 500;
    private static final int[] SEEDS = {15701, 15702, 15703, 15704, 15705, 15706, 15707, 15708};
    private static final int[] DIFFICULTIES = {2, 4, 6};
    private static final List<int[]> MIXED_DIFFICULTIES = mixedDifficulties();
    private static final Gson JSON = new GsonBuilder().setPrettyPrinting().create();

    @Test
    void everyDifficultyFinishesDeterministicGamesWithLegalActions() throws IOException {
        List<Map<String, Object>> games = new ArrayList<>();
        for (int difficulty : DIFFICULTIES) {
            for (int seed : SEEDS) games.add(simulate(seed, difficulty).report());
        }
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("seedOrigin", "Constructor's first deal; no extra reset or injected hands");
        report.put("seatConfiguration", "All three seats use the same difficulty");
        report.put("maxActions", MAX_ACTIONS);
        report.put("uniqueConfigurations", games.size());
        report.put("games", games);
        Path output = Path.of(System.getProperty("basedir", "."), "target", "doudizhu-seeded-simulation.json");
        Files.createDirectories(output.getParent());
        Files.writeString(output, JSON.toJson(report));
    }

    @Test
    void sameSeedAndDifficultyProducesTheSameTranscript() {
        for (int difficulty : DIFFICULTIES) {
            for (int seed : SEEDS) {
                // simulate validates normal settlement and every action in both runs.
                Result first = simulate(seed, difficulty);
                Result second = simulate(seed, difficulty);
                assertEquals(first.report(), second.report(), "seed=" + seed + ", difficulty=" + difficulty);
            }
        }
    }

    @Test
    void everyMixedSeatConfigurationFinishesWithLegalActions() throws IOException {
        writeMixedReport("doudizhu-mixed-simulation.json", 0, SEEDS);
    }

    @Test
    void allNoBidRedealPreservesTheGameAndThenFinishesEveryMixedSeatConfiguration() throws IOException {
        writeMixedReport("doudizhu-redeal-simulation.json", 1, SEEDS);
    }

    @Test
    void mixedGamesAndForcedRedealsHaveDeterministicTranscripts() {
        for (int forcedRedeals : new int[]{0, 1}) {
            for (int[] difficulties : MIXED_DIFFICULTIES) {
                for (int seed : SEEDS) {
                    Result first = simulate(seed, difficulties, forcedRedeals);
                    Result second = simulate(seed, difficulties, forcedRedeals);
                    assertEquals(first.report(), second.report(), first.context(null));
                }
            }
        }
    }

    @Test
    void consecutiveAllNoBidRedealsRemainPlayableUntilNormalSettlement() throws IOException {
        writeMixedReport("doudizhu-consecutive-redeal-simulation.json", 2, new int[]{SEEDS[0]});
    }

    private static void writeMixedReport(String filename, int forcedRedeals, int[] seeds) throws IOException {
        List<Map<String, Object>> games = new ArrayList<>();
        for (int[] difficulties : MIXED_DIFFICULTIES) {
            for (int seed : seeds) games.add(simulate(seed, difficulties, forcedRedeals).report());
        }
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("seedOrigin", "Constructor's first deal; no injected hands or extra reset");
        report.put("seatConfiguration", "All 24 mixed configurations from difficulties {2,4,6} cubed by seat");
        report.put("forcedAllNoBidRedeals", forcedRedeals);
        report.put("maxActions", MAX_ACTIONS);
        report.put("uniqueConfigurations", games.size());
        report.put("games", games);
        Path output = Path.of(System.getProperty("basedir", "."), "target", filename);
        Files.createDirectories(output.getParent());
        Files.writeString(output, JSON.toJson(report));
    }

    private static List<int[]> mixedDifficulties() {
        List<int[]> configurations = new ArrayList<>();
        for (int first : DIFFICULTIES) {
            for (int second : DIFFICULTIES) {
                for (int third : DIFFICULTIES) {
                    if (first != second || second != third) configurations.add(new int[]{first, second, third});
                }
            }
        }
        return configurations;
    }

    @Test
    void privacyGuardDetectsForbiddenReadsAndReleasesAfterFailure() {
        GuardedEngine game = new GuardedEngine(SEEDS[0]);
        game.restrictTo(1);
        try {
            assertEquals(17, game.getHand(1).size());
            assertThrows(AssertionError.class, () -> game.getHand(2));
            assertThrows(AssertionError.class, () -> game.getViewState(2));
            assertThrows(AssertionError.class, game::getBottom);
        } finally {
            game.release();
        }
        assertEquals(17, game.getHand(2).size());
        assertEquals(3, game.getBottom().size());
        assertViewsPrivate(game, new LinkedHashMap<>(), "guard released");
    }

    private static Result simulate(int seed, int difficulty) {
        return simulate(seed, new int[]{difficulty, difficulty, difficulty}, 0);
    }

    private static Result simulate(int seed, int[] difficulties, int forcedRedeals) {
        GuardedEngine game = new GuardedEngine(seed);
        Result result = new Result(seed, difficulties, forcedRedeals);
        for (int side = 1; side <= 3; side++) game.setPlayerName(side, "seed-" + seed + "-seat-" + side);
        assertEquals(3, game.getPlayerCount());
        assertViewsPrivate(game, result.privacyCheckpoints, result.context(game));
        assertDeckConserved(game, result.context(game));
        while (!game.isOver() && result.actions < MAX_ACTIONS) {
            String context = result.context(game);
            int side = game.getCurrentTurn();
            assertTrue(game.isAwaitingAction(side), context);
            List<List<Integer>> handsBefore = allHands(game);
            String publicBefore = JSON.toJson(game.getViewState(0));
            int seqBefore = game.getMoveSeq();
            int countBefore = game.getMoveCount();
            boolean biddingBefore = game.isBidding();
            int highestBidBefore = game.getHighestBid();
            MoveCommand command;
            game.restrictTo(side);
            try {
                if (result.actions < forcedRedeals * 3) {
                    assertTrue(game.isBidding(), context);
                    command = MoveCommand.action(DoudizhuEngine.NO_BID_ACTION);
                    result.forcedNoBidActions++;
                } else {
                    command = DoudizhuAI.INSTANCE.decide(game, side, difficulties[side - 1]);
                }
            } finally {
                game.release();
            }
            // Consume indices before any player view can generate a hint on this thread.
            List<Integer> pending = DoudizhuAI.pendingIndices();
            assertTrue(DoudizhuAI.pendingIndices().isEmpty(), context);
            assertNotNull(command, context);
            assertTrue(command.hasAction(), context);
            assertEquals(handsBefore, allHands(game), context + " decision changed hands");
            assertEquals(publicBefore, JSON.toJson(game.getViewState(0)), context + " decision changed state");
            assertEquals(seqBefore, game.getMoveSeq(), context);
            assertEquals(countBefore, game.getMoveCount(), context);

            int[] expected;
            if (game.isBidding()) {
                assertTrue(pending.isEmpty(), context);
                int bid = command.getAction();
                assertTrue(bid == DoudizhuEngine.NO_BID_ACTION || game.availableBids().contains(bid), context);
                expected = new int[]{side, bid == DoudizhuEngine.NO_BID_ACTION
                        ? DoudizhuEngine.NO_BID_ACTION : DoudizhuEngine.CALL_LANDLORD_ACTION,
                        bid == DoudizhuEngine.NO_BID_ACTION ? 0 : bid};
                assertTrue(game.applyMove(command, side), context);
                result.bidActions++;
            } else if (command.getAction() == DoudizhuEngine.PASS_ACTION) {
                assertTrue(pending.isEmpty(), context);
                expected = new int[]{side, DoudizhuEngine.PASS_ACTION, 0};
                assertTrue(game.applyMove(command, side), context);
                assertEquals(handsBefore, allHands(game), context + " PASS changed hands");
                result.passActions++;
            } else {
                assertEquals(DoudizhuEngine.PLAY_MARKER, command.getAction(), context);
                expected = playAndVerify(game, side, pending, handsBefore, context);
                result.playActions++;
            }
            result.actions++;
            assertEquals(seqBefore + 1, game.getMoveSeq(), context);
            assertEquals(countBefore + 1, game.getMoveCount(), context);
            int[] actual = game.getMoveHistory().get(countBefore);
            assertArrayEquals(expected, actual, context + " public history disagrees with accepted action");
            result.transcript.add(Arrays.stream(actual).boxed().collect(Collectors.toList()));
            if (biddingBefore && highestBidBefore == 0 && side == 3
                    && command.getAction() == DoudizhuEngine.NO_BID_ACTION && !game.isOver()) {
                result.redeals++;
                assertRedealState(game, seed, context);
            }
            if (biddingBefore && !game.isBidding()) {
                int landlord = game.getLandlord();
                assertEquals(landlord, game.getCurrentTurn(), context);
                List<Integer> expectedHand = new ArrayList<>(handsBefore.get(landlord - 1));
                expectedHand.addAll(game.getBottom());
                expectedHand.sort(Integer::compareTo);
                assertEquals(expectedHand, game.getHand(landlord), context + " wrong landlord hand after bidding");
                for (int other = 1; other <= 3; other++) {
                    if (other != landlord) assertEquals(handsBefore.get(other - 1), game.getHand(other), context);
                }
            }
            assertViewsPrivate(game, result.privacyCheckpoints, context);
            assertDeckConserved(game, context);
        }
        assertEquals(forcedRedeals * 3, result.forcedNoBidActions, result.context(game));
        assertTrue(result.redeals >= forcedRedeals, result.context(game));
        assertNormalSettlement(game, result);
        return result;
    }

    private static void assertRedealState(GuardedEngine game, int seed, String context) {
        assertTrue(game.isBidding(), context);
        assertEquals(1, game.getCurrentTurn(), context);
        assertEquals(0, game.getLandlord(), context);
        assertEquals(0, game.getHighestBid(), context);
        assertEquals(1, game.getMultiplier(), context);
        assertEquals(List.of(1, 2, 3), game.availableBids(), context);
        assertEquals(List.of(), game.getLastPlay(), context);
        assertEquals(0, game.getLastPlaySide(), context);
        assertNull(game.getLastCombo(), context);
        assertNull(game.getScoreSummary(), context);
        Map<?, ?> publicView = (Map<?, ?>) game.getViewState(0);
        List<?> players = (List<?>) publicView.get("players");
        for (int side = 1; side <= 3; side++) {
            assertEquals(17, game.getHandCount(side), context);
            assertTrue(game.isAwaitingAction(side) == (side == 1), context);
            Map<?, ?> player = (Map<?, ?>) players.get(side - 1);
            assertEquals("seed-" + seed + "-seat-" + side, player.get("name"), context);
            assertEquals(0, player.get("bid"), context);
        }
        assertTrue(((List<?>) publicView.get("log")).contains("三家都不叫，重新发牌"), context);
        for (int rank = 3; rank <= 17; rank++) {
            assertEquals(rank < 16 ? 4 : 1, game.remainingByRank().get(DoudizhuEngine.cardLabel(rank)), context);
        }
        assertTrue(game.getMoveHistory().stream().allMatch(move -> move[1] == DoudizhuEngine.NO_BID_ACTION), context);
    }

    private static int[] playAndVerify(GuardedEngine game, int side, List<Integer> indices,
                                      List<List<Integer>> handsBefore, String context) {
        assertFalse(indices.isEmpty(), context);
        assertEquals(indices.size(), indices.stream().distinct().count(), context + " repeated index");
        List<Integer> hand = handsBefore.get(side - 1);
        List<Integer> descending = new ArrayList<>(indices);
        descending.sort(java.util.Comparator.reverseOrder());
        List<Integer> cards = new ArrayList<>();
        for (int index : descending) {
            assertTrue(index >= 0 && index < hand.size(), context + " invalid index=" + index);
            cards.add(hand.get(index));
        }
        assertTrue(game.canPlay(side, indices), context);
        assertTrue(game.playByIndices(side, indices), context);
        assertEquals(cards, game.getLastPlay(), context + " last play disagrees with pre-play cards");
        List<Integer> remaining = new ArrayList<>(hand);
        for (int card : cards) assertTrue(remaining.remove(Integer.valueOf(card)), context);
        assertEquals(remaining, game.getHand(side), context + " incorrect card removal");
        for (int other = 1; other <= 3; other++) {
            if (other != side) assertEquals(handsBefore.get(other - 1), game.getHand(other), context);
        }
        int[] encoded = new int[cards.size() + 3];
        encoded[0] = side;
        encoded[1] = DoudizhuEngine.PLAY_MARKER;
        encoded[2] = cards.size();
        for (int i = 0; i < cards.size(); i++) encoded[i + 3] = cards.get(i);
        return encoded;
    }

    private static void assertViewsPrivate(GuardedEngine game, Map<String, Integer> checkpoints, String context) {
        String phase = game.isOver() ? "over" : game.isBidding() ? "bidding" : "playing";
        checkpoints.merge(phase, 1, Integer::sum);
        List<List<Integer>> handsBefore = allHands(game);
        String publicBefore = JSON.toJson(game.getViewState(0));
        for (int viewer = 0; viewer <= 3; viewer++) {
            Object raw;
            game.restrictTo(viewer);
            try {
                raw = game.getViewState(viewer);
            } finally {
                game.release();
            }
            assertInstanceOf(Map.class, raw, context);
            Map<?, ?> view = (Map<?, ?>) raw;
            List<?> players = (List<?>) view.get("players");
            assertEquals(3, players.size(), context);
            for (int i = 0; i < players.size(); i++) {
                Map<?, ?> player = (Map<?, ?>) players.get(i);
                int side = ((Number) player.get("side")).intValue();
                assertEquals(i + 1, side, context);
                assertEquals(viewer == side, player.containsKey("hand"), context + " hand visibility");
                assertEquals(handsBefore.get(i).size(), player.get("handCount"), context);
                if (viewer == side) {
                    List<?> cards = (List<?>) player.get("hand");
                    assertEquals(handsBefore.get(i).size(), cards.size(), context);
                    for (int index = 0; index < cards.size(); index++) {
                        Map<?, ?> card = (Map<?, ?>) cards.get(index);
                        assertEquals(index, card.get("index"), context);
                        assertEquals(handsBefore.get(i).get(index), card.get("value"), context);
                    }
                }
            }
            if (game.isBidding()) assertEquals(List.of(), view.get("bottom"), context);
            else assertEquals(game.getBottom(), view.get("bottom"), context);
            if (game.isOver() || game.isBidding() || viewer != game.getCurrentTurn()) {
                assertEquals(List.of(), view.get("hintIndices"), context);
                assertEquals(false, view.get("hintPass"), context);
            }
            assertTrue(DoudizhuAI.pendingIndices().isEmpty(), context + " view left pending indices");
        }
        assertEquals(handsBefore, allHands(game), context + " view changed hands");
        assertEquals(publicBefore, JSON.toJson(game.getViewState(0)), context + " view changed public state");
    }

    private static List<List<Integer>> allHands(DoudizhuEngine game) {
        List<List<Integer>> hands = new ArrayList<>();
        for (int side = 1; side <= 3; side++) hands.add(game.getHand(side));
        return hands;
    }

    private static void assertDeckConserved(DoudizhuEngine game, String context) {
        int[] counts = new int[18];
        for (List<Integer> hand : allHands(game)) for (int card : hand) counts[card]++;
        if (game.isBidding()) for (int card : game.getBottom()) counts[card]++;
        for (int[] move : game.getMoveHistory()) {
            if (move[1] == DoudizhuEngine.PLAY_MARKER) {
                for (int i = 3; i < move.length; i++) counts[move[i]]++;
            }
        }
        for (int rank = 3; rank <= 17; rank++) assertEquals(rank < 16 ? 4 : 1, counts[rank], context);
    }

    private static void assertNormalSettlement(DoudizhuEngine game, Result result) {
        String context = result.context(game);
        assertTrue(game.isOver(), context + " exceeded action budget");
        assertFalse(game.isBidding(), context);
        assertTrue(result.actions > 0 && result.actions <= MAX_ACTIONS, context);
        Integer winner = game.getWinner();
        assertNotNull(winner, context + " ended without normal winner");
        assertTrue(winner >= 1 && winner <= 3, context);
        assertTrue(game.getHand(winner).isEmpty(), context);
        assertEquals(winner, result.transcript.get(result.transcript.size() - 1).get(0), context);
        assertEquals(DoudizhuEngine.PLAY_MARKER,
                result.transcript.get(result.transcript.size() - 1).get(1).intValue(), context);
        result.landlord = game.getLandlord();
        result.winners = new ArrayList<>(game.getWinningSides());
        List<Integer> expectedWinners = new ArrayList<>();
        for (int side = 1; side <= 3; side++) {
            if (winner == result.landlord ? side == result.landlord : side != result.landlord) expectedWinners.add(side);
        }
        assertEquals(expectedWinners, result.winners, context);
        int expectedMultiplier = game.getHighestBid();
        int landlordPlays = 0, farmerPlays = 0;
        for (List<Integer> move : result.transcript) {
            if (move.get(1) != DoudizhuEngine.PLAY_MARKER) continue;
            DoudizhuRules.Combo combo = DoudizhuRules.parse(move.subList(3, move.size()));
            assertNotNull(combo, context);
            if (combo.kind == DoudizhuRules.Kind.BOMB || combo.kind == DoudizhuRules.Kind.ROCKET) expectedMultiplier *= 2;
            if (move.get(0) == result.landlord) landlordPlays++;
            else farmerPlays++;
        }
        if (winner == result.landlord ? farmerPlays == 0 : landlordPlays <= 1) expectedMultiplier *= 2;
        result.multiplier = game.getMultiplier();
        assertEquals(expectedMultiplier, result.multiplier, context);
        assertTrue(result.multiplier > 0, context);
        assertEquals(result.actions, result.bidActions + result.playActions + result.passActions, context);
        for (String phase : List.of("bidding", "playing", "over")) {
            assertTrue(result.privacyCheckpoints.getOrDefault(phase, 0) > 0, context + " unchecked phase=" + phase);
        }
    }

    private static final class GuardedEngine extends DoudizhuEngine {
        private int permittedSide = -1;

        GuardedEngine(int seed) { super(new Random(seed)); }
        void restrictTo(int side) { permittedSide = side; }
        void release() { permittedSide = -1; }

        @Override public List<Integer> getHand(int side) {
            if (permittedSide >= 0) assertEquals(permittedSide, side, "read another seat's private hand");
            return super.getHand(side);
        }

        @Override public Object getViewState(int side) {
            if (permittedSide >= 0) assertEquals(permittedSide, side, "read another seat's private view");
            return super.getViewState(side);
        }

        @Override public List<Integer> getBottom() {
            if (permittedSide >= 0) assertFalse(isBidding(), "read unrevealed bottom cards");
            return super.getBottom();
        }
    }

    private static final class Result {
        final int seed;
        final int[] difficulties;
        final int forcedRedeals;
        final List<List<Integer>> transcript = new ArrayList<>();
        final Map<String, Integer> privacyCheckpoints = new LinkedHashMap<>();
        int actions, bidActions, playActions, passActions, landlord, multiplier;
        int forcedNoBidActions, redeals;
        List<Integer> winners;

        Result(int seed, int[] difficulties, int forcedRedeals) {
            this.seed = seed;
            this.difficulties = difficulties.clone();
            this.forcedRedeals = forcedRedeals;
        }

        String context(DoudizhuEngine game) {
            return "seed=" + seed + ", difficulties=" + Arrays.toString(difficulties)
                    + ", forcedRedeals=" + forcedRedeals + ", action=" + actions
                    + (game == null ? "" : ", seq=" + game.getMoveSeq() + ", turn=" + game.getCurrentTurn());
        }

        Map<String, Object> report() {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("seed", seed);
            if (difficulties[0] == difficulties[1] && difficulties[1] == difficulties[2] && forcedRedeals == 0) {
                result.put("difficulty", difficulties[0]);
            } else {
                result.put("seatDifficulties", Arrays.stream(difficulties).boxed().collect(Collectors.toList()));
                result.put("forcedAllNoBidRedeals", forcedRedeals);
                result.put("forcedNoBidActions", forcedNoBidActions);
                result.put("redeals", redeals);
            }
            result.put("actions", actions);
            result.put("bidActions", bidActions);
            result.put("playActions", playActions);
            result.put("passActions", passActions);
            result.put("landlord", landlord);
            result.put("winners", winners);
            result.put("multiplier", multiplier);
            result.put("privacyCheckpoints", privacyCheckpoints);
            result.put("publicHistory", transcript);
            return result;
        }
    }
}
