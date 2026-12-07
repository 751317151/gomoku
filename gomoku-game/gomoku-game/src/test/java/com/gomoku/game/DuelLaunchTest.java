package com.gomoku.game;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import io.netty.channel.embedded.EmbeddedChannel;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** 好友约战与组队共享入座校验：任何业务拒绝都不能留下房间或移动现有玩家。 */
class DuelLaunchTest {
    private RoomManager rooms;
    private GameRecordService records;
    private final List<EmbeddedChannel> channels = new ArrayList<>();

    @BeforeEach
    void setUp(@TempDir Path dir) {
        records = new GameRecordService(dir.resolve("games"));
        records.init();
        rooms = new RoomManager(new SimpleMeterRegistry(),
                new EloService(dir.resolve("elo.properties"), dir.resolve("legacy.json")), records,
                new SeasonService(records, dir.resolve("seasons.json")), null,
                new PartyService(), new EventService());
    }

    @AfterEach
    void closeChannels() {
        for (EmbeddedChannel channel : channels) {
            rooms.leaveRoom(channel);
            rooms.handleDisconnect(channel);
            channel.finishAndReleaseAll();
        }
        records.shutdown();
    }

    private EmbeddedChannel online(String identity) {
        EmbeddedChannel channel = new EmbeddedChannel();
        channels.add(channel);
        assertTrue(rooms.bindIdentity(channel, identity, identity));
        return channel;
    }

    private GameRoom finishedDuel(String first, String second) {
        EmbeddedChannel a = online(first);
        EmbeddedChannel b = online(second);
        GameRoom room = rooms.joinGame(a, first, null, GameType.GOMOKU, null, null, true);
        rooms.joinGame(b, second, room.getRoomId(), GameType.GOMOKU);
        room.surrender(rooms.getPlayer(a));
        assertEquals(GameRoom.State.FINISHED, room.getState());
        return room;
    }

    private void assertNoRoom() {
        assertEquals(0, ((Number) rooms.getStats().get("totalRooms")).intValue());
    }

    @Test
    void invitationValidationDoesNotCreateRoomOrOccupySeats() {
        EmbeddedChannel a = online("a");
        EmbeddedChannel b = online("b");
        rooms.validateDuelPlayers("a", "b", id -> false);
        assertNoRoom();
        assertNull(rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertNull(rooms.getRoomByPlayer(rooms.getPlayer(b)));
    }

    @Test
    void acceptanceStartsBothPlayersInPrivateRoomWithReconnectSessions() {
        EmbeddedChannel a = online("a");
        EmbeddedChannel b = online("b");
        GameRoom room = rooms.startDuelGame("a", "b", GameType.GOMOKU, id -> false);
        assertEquals(GameRoom.State.PLAYING, room.getState());
        assertTrue(room.isPrivateRoom());
        assertEquals(2, room.getTargetPlayers());
        assertEquals(2, room.getPlayerCount());
        assertSame(room, rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertSame(room, rooms.getRoomByPlayer(rooms.getPlayer(b)));
        assertNotEquals(rooms.getPlayer(a).getStone(), rooms.getPlayer(b).getStone());
        assertNotNull(rooms.getPlayer(a).getSessionId());
        assertNotNull(rooms.getPlayer(b).getSessionId());
        assertTrue(rooms.getRoomsList().isEmpty());
    }

    @Test
    void multiplayerGameUsesTwoSeatsInsteadOfDefaultFour() {
        online("a"); online("b");
        GameRoom room = rooms.startDuelGame("a", "b", GameType.UNO, id -> false);
        assertEquals(2, room.getTargetPlayers());
        assertEquals(GameRoom.State.PLAYING, room.getState());
    }

    @Test
    void offlineOrBannedPlayerPreventsRoomCreation() {
        online("a");
        assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "b", GameType.GOMOKU, id -> false));
        online("b");
        DuelService.DuelException banned = assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "b", GameType.GOMOKU, "b"::equals));
        assertEquals("UNAVAILABLE", banned.getCode());
        assertNoRoom();
    }

    @Test
    void multipleTabsCannotDuplicateOneIdentityIntoTwoSeats() {
        online("a"); online("b"); online("b");
        DuelService.DuelException error = assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "b", GameType.GOMOKU, id -> false));
        assertTrue(error.getMessage().contains("多个"));
        assertNoRoom();
    }

    @Test
    void occupiedPlayerStaysInOriginalRoomAndOtherPlayerStaysInLobby() {
        EmbeddedChannel a = online("a");
        EmbeddedChannel b = online("b");
        rooms.validateDuelPlayers("a", "b", id -> false);
        GameRoom original = rooms.joinGame(b, "b", null, GameType.GOMOKU, null, null, true);
        assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "b", GameType.UNO, id -> false));
        assertSame(original, rooms.getRoomByPlayer(rooms.getPlayer(b)));
        assertNull(rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertEquals(1, ((Number) rooms.getStats().get("totalRooms")).intValue());
    }

    @Test
    void staleDisconnectedSeatIsPreservedOnInviteAndReleasedOnlyOnAcceptance() {
        EmbeddedChannel old = online("a");
        GameRoom oldRoom = rooms.joinGame(old, "a", null, GameType.GOMOKU, null, null, true);
        rooms.handleDisconnect(old);
        old.close();
        EmbeddedChannel a = online("a"); online("b");
        rooms.validateDuelPlayers("a", "b", id -> false);
        assertEquals(1, oldRoom.getPlayerCount(), "发邀请不应清理重连保留席位");
        GameRoom current = rooms.startDuelGame("a", "b", GameType.GOMOKU, id -> false);
        assertEquals(0, oldRoom.getPlayerCount());
        assertSame(current, rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertEquals(1, ((Number) rooms.getStats().get("totalRooms")).intValue());
    }

    @Test
    void playerWhoLeftRoomKeepsIdentityWhenStartingDuel() {
        EmbeddedChannel a = online("a"); online("b");
        rooms.joinGame(a, "a", null, GameType.GOMOKU, null, null, true);
        rooms.leaveRoom(a);
        GameRoom room = rooms.startDuelGame("a", "b", GameType.CARD, id -> false);
        assertEquals("a", rooms.getPlayer(a).getIdentityId());
        assertEquals("BALANCED", rooms.getPlayer(a).getDeck());
        assertSame(room, rooms.getRoomByPlayer(rooms.getPlayer(a)));
    }

    @Test
    void sameFinishedRoomCanLaunchPostgameDuelAndReleaseBothSeats() {
        GameRoom finished = finishedDuel("a", "b");
        EmbeddedChannel a = channels.get(0);
        EmbeddedChannel b = channels.get(1);
        rooms.validateDuelPlayers("a", "b", id -> false);
        assertEquals(2, finished.getPlayerCount(), "发邀请不能提前拆掉结算页");

        GameRoom next = rooms.startDuelGame("a", "b", GameType.GOMOKU, id -> false);
        assertEquals(GameRoom.State.PLAYING, next.getState());
        assertNotSame(finished, next);
        assertEquals(0, finished.getPlayerCount());
        assertSame(next, rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertSame(next, rooms.getRoomByPlayer(rooms.getPlayer(b)));
        assertEquals(1, ((Number) rooms.getStats().get("totalRooms")).intValue());
    }

    @Test
    void postgameDuelRejectsPlayersFromDifferentRoomsOrMultiplayerResult() {
        EmbeddedChannel a = online("a");
        EmbeddedChannel b = online("b");
        EmbeddedChannel c = online("c");
        GameRoom first = rooms.joinGame(a, "a", null, GameType.GOMOKU, null, null, true);
        rooms.joinGame(b, "b", first.getRoomId(), GameType.GOMOKU);
        first.surrender(rooms.getPlayer(a));

        GameRoom other = rooms.joinGame(c, "c", null, GameType.GOMOKU, null, null, true);
        DuelService.DuelException different = assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "c", GameType.GOMOKU, id -> false));
        assertEquals("CONFLICT", different.getCode());
        assertSame(first, rooms.getRoomByPlayer(rooms.getPlayer(a)));
        assertSame(other, rooms.getRoomByPlayer(rooms.getPlayer(c)));

        EmbeddedChannel d = online("d");
        EmbeddedChannel e = online("e");
        GameRoom multi = rooms.joinGame(d, "d", null, GameType.HIGH_CARD, null, null, true, 3);
        rooms.joinGame(e, "e", multi.getRoomId(), GameType.HIGH_CARD);
        rooms.joinGame(c, "c", multi.getRoomId(), GameType.HIGH_CARD);
        multi.surrender(rooms.getPlayer(d));
        multi.surrender(rooms.getPlayer(e));
        assertEquals(GameRoom.State.FINISHED, multi.getState());
        DuelService.DuelException multiplayer = assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("d", "e", GameType.HIGH_CARD, id -> false));
        assertEquals("CONFLICT", multiplayer.getCode());
        assertSame(multi, rooms.getRoomByPlayer(rooms.getPlayer(d)));
    }

    @Test
    void invalidParticipantsAndMissingTypeLeaveNoState() {
        online("a"); online("b");
        assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "a", GameType.GOMOKU, id -> false));
        assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame(null, "b", GameType.GOMOKU, id -> false));
        assertThrows(DuelService.DuelException.class,
                () -> rooms.startDuelGame("a", "b", null, id -> false));
        assertNoRoom();
    }
}
