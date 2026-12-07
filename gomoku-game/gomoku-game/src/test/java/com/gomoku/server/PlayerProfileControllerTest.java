package com.gomoku.server;

import com.gomoku.game.GuestIdentityService;
import com.gomoku.game.PlayerProfileService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** 名片接口的鉴权、404 与缓存边界。 */
class PlayerProfileControllerTest {
    private PlayerProfileService profiles;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        profiles = mock(PlayerProfileService.class);
        GuestIdentityService guests = mock(GuestIdentityService.class);
        when(guests.resolve("token-a")).thenReturn("id-a");
        mvc = MockMvcBuilders.standaloneSetup(new PlayerProfileController(profiles, guests)).build();
    }

    @Test
    void requiresValidIdentity() throws Exception {
        mvc.perform(get("/api/players/ABCDEFGH")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/players/ABCDEFGH").header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsNoStoreProfileOrNotFound() throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", "ABCDEFGH");
        body.put("name", "阿甲");
        when(profiles.profile(eq("ABCDEFGH"), eq("id-a"))).thenReturn(body);
        mvc.perform(get("/api/players/ABCDEFGH").header("Authorization", "Bearer token-a"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.name").value("阿甲"));

        when(profiles.profile(eq("ZZZZZZZZ"), eq("id-a"))).thenReturn(null);
        mvc.perform(get("/api/players/ZZZZZZZZ").header("Authorization", "Bearer token-a"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
    @Test
    void recentPlayersRequireIdentityAndReturnNoStoreList() throws Exception {
        mvc.perform(get("/api/players/recent")).andExpect(status().isUnauthorized());
        java.util.List<Map<String, Object>> rows = new java.util.ArrayList<>();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("code", "ABCDEFGH");
        row.put("name", "阿乙");
        row.put("games", 2);
        rows.add(row);
        when(profiles.recentPlayers(eq("id-a"), eq(8))).thenReturn(rows);
        mvc.perform(get("/api/players/recent").header("Authorization", "Bearer token-a"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.players[0].name").value("阿乙"))
                .andExpect(jsonPath("$.players[0].games").value(2));
    }
}