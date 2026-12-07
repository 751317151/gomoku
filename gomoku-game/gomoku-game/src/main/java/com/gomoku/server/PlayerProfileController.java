package com.gomoku.server;

import com.gomoku.game.GuestIdentityService;
import com.gomoku.game.PlayerProfileService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 玩家名片 REST 接口。
 *
 * 名片只能通过公开好友码查询，不提供按昵称搜索：昵称会重复，按名字查会泄露
 * 「谁是同一个账号」之外的信息，也容易变成遍历接口。查看者必须已在大厅
 * （持有有效凭证），匿名请求直接 401。
 */
@RestController
@RequestMapping("/api/players")
public class PlayerProfileController {
    private final PlayerProfileService profiles;
    private final GuestIdentityService guests;

    public PlayerProfileController(PlayerProfileService profiles, GuestIdentityService guests) {
        this.profiles = profiles;
        this.guests = guests;
    }

    @GetMapping("/{code}")
    public ResponseEntity<Map<String, Object>> profile(
            @PathVariable String code,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        String viewerId = guests.resolve(token(authorization));
        if (viewerId == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        Map<String, Object> body = profiles.profile(code, viewerId);
        if (body == null) {
            Map<String, Object> error = new LinkedHashMap<>();
            error.put("code", "NOT_FOUND");
            error.put("message", "找不到该玩家名片");
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .cacheControl(CacheControl.noStore()).body(error);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    /** 最近同玩玩家：只从查看者自己的历史派生，按最近交手时间倒序。 */
    @GetMapping("/recent")
    public ResponseEntity<Map<String, Object>> recent(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam(value = "limit", required = false, defaultValue = "8") int limit) {
        String viewerId = guests.resolve(token(authorization));
        if (viewerId == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("players", profiles.recentPlayers(viewerId, Math.max(1, Math.min(limit, 20))));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
    private static String token(String header) {
        return header != null && header.startsWith("Bearer ") ? header.substring(7) : null;
    }
}