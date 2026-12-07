package com.gomoku.game;

import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 玩家名片：把分散在成长、赛季、对局历史与在线状态里的公开信息合成一张卡。
 *
 * 设计取舍：
 * - 对外只用好友码定位玩家，不暴露 identityId；好友码本就用于分享，生成后稳定。
 * - 只返回公开战绩：等级、段位、胜负、成就数量、最近对局与「与我交手」；
 *   身份 ID、房间位置等敏感字段只对该玩家本人或好友返回。
 * - 名片不是第二份真相：所有统计都从对局记录与现有服务派生，重启后自然一致。
 */
@Service
public class PlayerProfileService {

    /** 名片里最多展示多少场最近对局 */
    private static final int RECENT_LIMIT = 6;
    /** 最多展示多少个已解锁成就（完整成就墙仍在大厅） */
    private static final int UNLOCKED_LIMIT = 8;
    /** 最近同玩聚合缓存的身份上限：只缓存纯统计，展示名/在线每次按最新状态组装 */
    private static final int RECENT_CACHE_IDENTITIES = 256;

    private final FriendService friends;
    private final AccountService accounts;
    private final GameRecordService records;
    private final PlayerProgressService progress;
    private final SeasonService seasons;
    private final CheckInService checkIns;
    private final DailyQuestService quests;
    private final RoomManager rooms;
    /** identityId -> 最近同玩聚合快照；按对局记录版本失效，避免每次进大厅全量扫历史 */
    private final Map<String, CachedRecent> recentCache = new LinkedHashMap<String, CachedRecent>(16, .75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, CachedRecent> eldest) {
            return size() > RECENT_CACHE_IDENTITIES;
        }
    };

    public PlayerProfileService(FriendService friends, AccountService accounts, GameRecordService records,
                                PlayerProgressService progress, SeasonService seasons,
                                CheckInService checkIns, DailyQuestService quests, RoomManager rooms) {
        this.friends = friends;
        this.accounts = accounts;
        this.records = records;
        this.progress = progress;
        this.seasons = seasons;
        this.checkIns = checkIns;
        this.quests = quests;
        this.rooms = rooms;
    }

    /**
     * 查询名片。code 为 8 位好友码（大小写不敏感）；viewerIdentityId 可为空（仅看公开信息）。
     * 找不到返回 null，由控制器映射 404。
     */
    public Map<String, Object> profile(String code, String viewerIdentityId) {
        String targetId = resolveIdentity(code);
        if (targetId == null) return null;

        Map<String, Object> presence = presenceOf(targetId);
        String relationship = relationshipOf(viewerIdentityId, targetId);
        boolean privileged = !"none".equals(relationship);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("code", friends.friendCodeOf(targetId));
        result.put("name", displayName(targetId, presence));
        result.put("relationship", relationship);
        // 身份 ID 只在本人/好友/待处理申请间返回：私聊、约战、同意申请都需要它。
        if (privileged) result.put("id", targetId);

        if (privileged) {
            result.put("online", Boolean.TRUE.equals(presence.get("online")));
            if (presence.get("roomId") != null) {
                result.put("roomId", presence.get("roomId"));
                result.put("roomState", presence.get("roomState"));
                result.put("gameType", presence.get("gameType"));
                result.put("joinable", Boolean.TRUE.equals(presence.get("joinable")));
            }
        }

        int bonusXp = (checkIns == null ? 0 : checkIns.bonusXpFor(targetId))
                + (quests == null ? 0 : quests.bonusXpFor(targetId));
        Map<String, Object> progressView = progress.getProgress(targetId, bonusXp);
        copy(progressView, result, "level", "title", "levelXp", "levelXpGoal", "levelProgress",
                "totalGames", "wins", "draws", "losses", "winStreak", "gameTypes",
                "multiplayerGames", "achievementsUnlocked", "achievementsTotal");

        int total = intOf(progressView.get("totalGames"));
        int wins = intOf(progressView.get("wins"));
        result.put("winRate", total == 0 ? 0.0 : Math.round(wins * 1000.0 / total) / 10.0);

        // 最近解锁的成就（按成长服务的固定顺序，前端只展示少量作为名片亮点）
        List<Map<String, Object>> badgeList = new ArrayList<>();
        Object rawAchievements = progressView.get("achievements");
        if (rawAchievements instanceof List) {
            for (Object item : (List<?>) rawAchievements) {
                if (!(item instanceof Map)) continue;
                Map<?, ?> badge = (Map<?, ?>) item;
                if (!Boolean.TRUE.equals(badge.get("unlocked"))) continue;
                if (badgeList.size() >= UNLOCKED_LIMIT) break;
                Map<String, Object> view = new LinkedHashMap<>();
                view.put("id", badge.get("id"));
                view.put("name", badge.get("name"));
                view.put("desc", badge.get("desc"));
                badgeList.add(view);
            }
        }
        result.put("achievements", badgeList);

        result.put("season", seasons.summaryFor(targetId));

        History history = scanHistory(targetId, viewerIdentityId);
        result.put("recentGames", history.recent);
        if (viewerIdentityId != null && !viewerIdentityId.equals(targetId)) {
            Map<String, Object> h2h = new LinkedHashMap<>();
            h2h.put("games", history.headToHeadGames);
            h2h.put("wins", history.headToHeadWins);
            h2h.put("draws", history.headToHeadDraws);
            h2h.put("losses", history.headToHeadLosses);
            result.put("headToHead", h2h);
        }
        return result;
    }

    /**
     * 最近同玩玩家：从查看者自己的对局历史按时间倒序取真人对手，按身份去重。
     *
     * 只返回公开好友码、展示名、最近玩法/胜负与同玩次数；在线状态只对好友返回，
     * 避免陌生人借“最近同玩”探测别人是否在线。历史按旧到新遍历，后写覆盖前写，
     * 因此每个对手自然保留最近一局的信息；最多保留 60 个最近交手的候选再取前 N 个。
     */
    public List<Map<String, Object>> recentPlayers(String viewerId, int limit) {
        List<Map<String, Object>> result = new ArrayList<>();
        if (viewerId == null || viewerId.isEmpty()) return result;
        int cap = Math.max(1, Math.min(limit, 20));
        List<RecentOpponent> ordered = recentOpponents(viewerId);
        for (RecentOpponent opponent : ordered) {
            if (result.size() >= cap) break;
            Map<String, Object> presence = presenceOf(opponent.identityId);
            String relationship = relationshipOf(viewerId, opponent.identityId);
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("code", friends.friendCodeOf(opponent.identityId));
            // 展示名优先实时在线 → 账号昵称 → 最近对局昵称，避免历史昵称长期覆盖新昵称。
            view.put("name", displayName(opponent.identityId, presence));
            view.put("relationship", relationship);
            view.put("games", opponent.games);
            view.put("lastPlayedAt", opponent.lastPlayedAt);
            view.put("gameType", opponent.lastGameType);
            view.put("gameLabel", GameType.fromString(opponent.lastGameType).getDisplayName());
            view.put("result", opponent.lastResult);
            if ("friend".equals(relationship)) {
                view.put("online", Boolean.TRUE.equals(presence.get("online")));
            }
            result.add(view);
        }
        return result;
    }

    /** 聚合结果按对局版本缓存；好友/在线等易变字段不进入缓存，每次按最新状态组装。 */
    private List<RecentOpponent> recentOpponents(String viewerId) {
        long revision = records.getIdentityRevision(viewerId);
        synchronized (recentCache) {
            CachedRecent cached = recentCache.get(viewerId);
            if (cached != null && cached.revision == revision) return cached.opponents;
        }
        Map<String, RecentOpponent> opponents = new LinkedHashMap<String, RecentOpponent>(16, .75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, RecentOpponent> eldest) {
                return size() > 60;
            }
        };
        long scannedRevision = records.visitIdentityRecords(viewerId, record -> {
            GameRecord.Participant me = participant(record, viewerId);
            if (me == null || me.isAi() || record.getParticipants() == null) return;
            long endedAt = record.getEndedAt() > 0 ? record.getEndedAt() : record.getStartedAt();
            for (GameRecord.Participant other : record.getParticipants()) {
                if (other == me || other.isAi() || other.getIdentityId() == null
                        || viewerId.equals(other.getIdentityId())) continue;
                RecentOpponent opponent = opponents.get(other.getIdentityId());
                if (opponent == null) {
                    opponent = new RecentOpponent(other.getIdentityId());
                    opponents.put(other.getIdentityId(), opponent);
                }
                opponent.games++;
                opponent.lastPlayedAt = endedAt;
                opponent.lastGameType = record.getGameType();
                opponent.lastResult = me.getResult();
            }
        });
        List<RecentOpponent> ordered = new ArrayList<>(opponents.values());
        ordered.sort((a, b) -> Long.compare(b.lastPlayedAt, a.lastPlayedAt));
        List<RecentOpponent> snapshot = List.copyOf(ordered);
        synchronized (recentCache) {
            recentCache.put(viewerId, new CachedRecent(scannedRevision, snapshot));
        }
        return snapshot;
    }

    private static final class CachedRecent {
        final long revision;
        final List<RecentOpponent> opponents;
        CachedRecent(long revision, List<RecentOpponent> opponents) {
            this.revision = revision;
            this.opponents = opponents;
        }
    }

    private static final class RecentOpponent {
        final String identityId;
        int games;
        long lastPlayedAt;
        String lastGameType;
        String lastResult;
        RecentOpponent(String identityId) { this.identityId = identityId; }
    }

    private String resolveIdentity(String code) {
        if (code == null) return null;
        String normalized = code.trim().toUpperCase(java.util.Locale.ROOT);
        if (!normalized.matches("[A-HJ-NP-Z2-9]{8}")) return null;
        return friends.identityOfCode(normalized);
    }

    private String relationshipOf(String viewerId, String targetId) {
        if (viewerId == null) return "none";
        if (viewerId.equals(targetId)) return "self";
        if (friends.areFriends(viewerId, targetId)) return "friend";
        if (friends.incomingOf(viewerId).contains(targetId)) return "incoming";
        if (friends.outgoingOf(viewerId).contains(targetId)) return "outgoing";
        return "none";
    }

    private Map<String, Object> presenceOf(String identityId) {
        return rooms == null ? new LinkedHashMap<>() : rooms.getIdentityPresence(identityId);
    }

    private String displayName(String identityId, Map<String, Object> presence) {
        if (presence != null && presence.get("name") != null) {
            return String.valueOf(presence.get("name"));
        }
        Map<String, String> account = accounts == null ? null : accounts.findByIdentity(identityId);
        if (account != null) {
            String nickname = account.get("nickname");
            if (nickname != null && !nickname.isEmpty()) return nickname;
            String username = account.get("username");
            if (username != null && !username.isEmpty()) return username;
        }
        String lastKnown = records.getLastKnownName(identityId);
        if (lastKnown != null && !lastKnown.isEmpty()) return lastKnown;
        String tail = identityId.length() <= 4 ? identityId : identityId.substring(identityId.length() - 4);
        return "玩家" + tail;
    }

    /**
     * 一次遍历历史同时取最近对局和与查看者的交手记录，避免对长期玩家做多次全量扫描。
     * 交锋只统计「恰好两人、都是真人」的对局：多人局里第三人的胜负无法解释成一对一。
     */
    private History scanHistory(String targetId, String viewerId) {
        History history = new History();
        Deque<Map<String, Object>> recent = new ArrayDeque<>();
        records.visitIdentityRecords(targetId, record -> {
            GameRecord.Participant me = participant(record, targetId);
            if (me == null || me.isAi()) return;
            if (recent.size() >= RECENT_LIMIT) recent.removeFirst();
            recent.addLast(recentView(record, me));
            if (viewerId != null && !viewerId.equals(targetId) && record.getParticipants() != null
                    && record.getParticipants().size() == 2) {
                GameRecord.Participant other = participant(record, viewerId);
                if (other != null && !other.isAi()) {
                    history.headToHeadGames++;
                    if ("WIN".equals(me.getResult())) history.headToHeadLosses++;
                    else if ("LOSE".equals(me.getResult())) history.headToHeadWins++;
                    else history.headToHeadDraws++;
                }
            }
        });
        List<Map<String, Object>> list = new ArrayList<>(recent);
        java.util.Collections.reverse(list);
        history.recent = list;
        return history;
    }

    private static Map<String, Object> recentView(GameRecord record, GameRecord.Participant me) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", record.getId());
        view.put("gameType", record.getGameType());
        view.put("gameLabel", GameType.fromString(record.getGameType()).getDisplayName());
        view.put("result", me.getResult());
        view.put("ranked", record.isRanked());
        view.put("moveCount", record.getMoveCount());
        view.put("endedAt", record.getEndedAt() > 0 ? record.getEndedAt() : record.getStartedAt());
        List<String> opponents = new ArrayList<>();
        if (record.getParticipants() != null) {
            for (GameRecord.Participant p : record.getParticipants()) {
                if (p == me) continue;
                opponents.add(p.getName() == null ? "玩家" : p.getName() + (p.isAi() ? "(AI)" : ""));
            }
        }
        view.put("opponents", opponents);
        return view;
    }

    private static GameRecord.Participant participant(GameRecord record, String identityId) {
        if (identityId == null || record.getParticipants() == null) return null;
        for (GameRecord.Participant p : record.getParticipants()) {
            if (identityId.equals(p.getIdentityId())) return p;
        }
        return null;
    }

    private static void copy(Map<String, Object> source, Map<String, Object> target, String... keys) {
        for (String key : keys) if (source.containsKey(key)) target.put(key, source.get(key));
    }

    private static int intOf(Object value) {
        return value instanceof Number ? ((Number) value).intValue() : 0;
    }

    private static final class History {
        List<Map<String, Object>> recent = new ArrayList<>();
        int headToHeadGames, headToHeadWins, headToHeadDraws, headToHeadLosses;
    }
}