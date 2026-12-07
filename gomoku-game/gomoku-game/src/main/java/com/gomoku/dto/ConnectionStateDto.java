package com.gomoku.dto;

import java.util.ArrayList;
import java.util.List;

/** 房内参战座位的公共连接快照，不含身份、凭证或游戏私有状态。 */
public class ConnectionStateDto {
    private long serverTime;
    private List<Seat> seats = new ArrayList<>();

    public long getServerTime() { return serverTime; }
    public void setServerTime(long serverTime) { this.serverTime = serverTime; }
    public List<Seat> getSeats() { return seats; }
    public void setSeats(List<Seat> seats) { this.seats = seats; }

    public static class Seat {
        private String playerId;
        private int side;
        private boolean connected;
        /** 仅存在有效的断线判负任务时提供；棋钟仍可能先行耗尽。 */
        private Long reconnectDeadline;

        public Seat() {}

        public Seat(String playerId, int side, boolean connected, Long reconnectDeadline) {
            this.playerId = playerId;
            this.side = side;
            this.connected = connected;
            this.reconnectDeadline = reconnectDeadline;
        }

        public String getPlayerId() { return playerId; }
        public void setPlayerId(String playerId) { this.playerId = playerId; }
        public int getSide() { return side; }
        public void setSide(int side) { this.side = side; }
        public boolean isConnected() { return connected; }
        public void setConnected(boolean connected) { this.connected = connected; }
        public Long getReconnectDeadline() { return reconnectDeadline; }
        public void setReconnectDeadline(Long reconnectDeadline) { this.reconnectDeadline = reconnectDeadline; }
    }
}
