package com.gomoku.game;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class GemAuctionArchivePrivacyTest {
    @TempDir Path dir;

    private GameRecord record(List<int[]> history) {
        GameRecord record = new GameRecord();
        record.setGameType("GEM_AUCTION"); record.setRoomId("GEM-LEGACY-PRIVACY");
        record.setMoveCount(history.size()); record.setMoveHistory(history);
        for (int side = 1; side <= 4; side++) record.getParticipants().add(new GameRecord.Participant(
                "p" + side, "收藏家" + side, side, side == 2 ? "WIN" : "LOSE", false, 1200, 1200, 0));
        return record;
    }

    @Test void legacyPublicArchiveKeepsSettledBidsButHidesUnrevealedAndCancelledBids() {
        GameRecordService records = new GameRecordService(dir);
        try {
            int[] departed = {1, 8, 0, 30, 0, 1, 0, 0, 0, 0};
            int[] winner = {2, 2, 3, 28, 3, 1, 0, 3, 0, 0};
            int[] loser = {3, 1, 0, 29, 0, 1, 0, 0, 0, 0};
            int[] pass = {4, 0, 0, 30, 0, 1, 0, 0, 0, 0};
            int[] unfinished = {2, 7, 0, 28, 3, 2, 1, 0, 0, 0};
            GameRecord record = record(new ArrayList<>(List.of(departed, winner, loser, pass, unfinished)));
            record.setMoveEffects(new ArrayList<>(List.of(List.of(), List.of(), List.of(),
                    List.of(winner.clone(), loser.clone(), pass.clone()), List.of())));
            records.saveAsync(record); records.flushForTest();

            GameRecord publicRecord = records.getPublicRecord(record.getId());
            assertEquals(List.of(-2, 2, 1, 0, -2), publicRecord.getMoveHistory().stream()
                    .map(move -> move[1]).collect(java.util.stream.Collectors.toList()));
            assertEquals(3, publicRecord.getMoveEffects().get(3).size(), "已揭晓结算 effects 继续公开");
            assertEquals(8, records.getRecord(record.getId()).getMoveHistory().get(0)[1], "读取公开视图不得修改旧归档");
            assertEquals(7, records.getRecord(record.getId()).getMoveHistory().get(4)[1]);
            publicRecord.getMoveHistory().get(1)[1] = 99;
            assertEquals(2, records.getPublicRecord(record.getId()).getMoveHistory().get(1)[1]);
        } finally { records.shutdown(); }
    }

    @Test void legacyFiveColumnHistoryWithoutEffectsUsesOnlyProvenSettlements() {
        GameRecordService records = new GameRecordService(dir);
        try {
            GameRecord record = record(new ArrayList<>(List.of(
                    new int[]{1, 0, 0, 30, 0}, new int[]{2, 1, 3, 29, 3},
                    new int[]{1, 2, 5, 28, 5}, new int[]{2, 0, 0, 30, 3},
                    new int[]{1, 7, 0, 28, 5})));
            records.saveAsync(record); records.flushForTest();
            assertEquals(List.of(0, 1, 2, 0, -2), records.getPublicRecord(record.getId()).getMoveHistory().stream()
                    .map(move -> move[1]).collect(java.util.stream.Collectors.toList()),
                    "后续行动、扣款、得分和回收可证明旧行动已揭晓，末轮未扣款暗标保持隐藏");
        } finally { records.shutdown(); }
    }

    @Test void repeatedLegacyEffectsCannotRevealAnIdenticalPassInTheNextRound() {
        GameRecordService records = new GameRecordService(dir);
        try {
            int[] pass = {1, 0, 0, 30, 0};
            int[] winner = {2, 4, 3, 26, 3};
            List<int[]> effects = List.of(pass.clone(), winner.clone());
            GameRecord record = record(List.of(pass, winner, pass.clone()));
            record.setMoveEffects(List.of(List.of(), effects, effects));
            records.saveAsync(record); records.flushForTest();

            GameRecord visible = records.getPublicRecord(record.getId());
            assertEquals(0, visible.getMoveHistory().get(0)[1]);
            assertEquals(-2, visible.getMoveHistory().get(2)[1]);
            assertEquals(2, visible.getMoveEffects().get(1).size());
            assertTrue(visible.getMoveEffects().get(2).isEmpty());
            assertEquals(2, records.getRecord(record.getId()).getMoveEffects().get(2).size());
        } finally { records.shutdown(); }
    }
}
