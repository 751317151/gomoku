package com.gomoku.server;

import com.gomoku.game.AccountService;
import com.gomoku.game.RoomManager;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AccountSessionControllerTest {
    @Test void successfulPasswordChangeDisconnectsExistingSocketsAndReturnsReplacement() {
        AccountService accounts = mock(AccountService.class);
        RoomManager rooms = mock(RoomManager.class);
        Map<String, String> replacement = Map.of("id", "identity", "token", "replacement");
        when(accounts.changePassword("old-token", "old-pass", "new-pass")).thenReturn(replacement);
        var response = new AccountController(accounts, rooms).changePassword(
                Map.of("oldPassword", "old-pass", "newPassword", "new-pass"), "Bearer old-token");
        assertEquals(200, response.getStatusCodeValue());
        assertEquals(replacement, response.getBody());
        verify(rooms).disconnectIdentity(eq("identity"), anyString());
    }

    @Test void successfulRecoveryDisconnectsEveryOldSocket() {
        AccountService accounts = mock(AccountService.class);
        RoomManager rooms = mock(RoomManager.class);
        Map<String, String> replacement = Map.of("id", "identity", "token", "replacement");
        when(accounts.recoverPassword("user", "code", "new-pass")).thenReturn(replacement);
        var response = new AccountController(accounts, rooms).recoverPassword(
                Map.of("username", "user", "recoveryCode", "code", "newPassword", "new-pass"));
        assertEquals(200, response.getStatusCodeValue());
        assertEquals(replacement, response.getBody());
        verify(rooms).disconnectIdentity(eq("identity"), anyString());
    }

    @Test void failedPasswordChangeDoesNotDisconnectAnyone() {
        AccountService accounts = mock(AccountService.class);
        RoomManager rooms = mock(RoomManager.class);
        when(accounts.changePassword(anyString(), anyString(), anyString())).thenThrow(
                new AccountService.AccountException("UNAUTHORIZED", "旧密码错误"));
        var response = new AccountController(accounts, rooms).changePassword(
                Map.of("oldPassword", "wrong", "newPassword", "new-pass"), "Bearer token");
        assertEquals(401, response.getStatusCodeValue());
        verifyNoInteractions(rooms);
    }

    @Test void failedRecoveryDoesNotDisconnectAnyone() {
        AccountService accounts = mock(AccountService.class);
        RoomManager rooms = mock(RoomManager.class);
        when(accounts.recoverPassword(anyString(), anyString(), anyString())).thenThrow(
                new AccountService.AccountException("UNAUTHORIZED", "恢复码错误"));
        var response = new AccountController(accounts, rooms).recoverPassword(
                Map.of("username", "user", "recoveryCode", "wrong", "newPassword", "new-pass"));
        assertEquals(401, response.getStatusCodeValue());
        verifyNoInteractions(rooms);
    }
}
