package com.gomoku.server;

import com.gomoku.game.RoomManager;
import io.netty.channel.Channel;
import io.netty.channel.ChannelFutureListener;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import io.netty.handler.codec.http.DefaultFullHttpResponse;
import io.netty.handler.codec.http.HttpHeaderNames;
import io.netty.handler.codec.http.HttpHeaderValues;
import io.netty.handler.codec.http.HttpRequest;
import io.netty.handler.codec.http.HttpResponseStatus;
import io.netty.handler.codec.http.HttpVersion;
import io.netty.util.ReferenceCountUtil;

/** Reserves a per-client connection slot at WebSocket upgrade, including idle sockets. */
final class WebSocketIpLimitHandler extends ChannelInboundHandlerAdapter {

    private final RoomManager roomManager;

    WebSocketIpLimitHandler(RoomManager roomManager) {
        this.roomManager = roomManager;
    }

    @Override
    public void channelRead(ChannelHandlerContext ctx, Object msg) {
        if (!(msg instanceof HttpRequest)
                || !"websocket".equalsIgnoreCase(((HttpRequest) msg).headers().get(HttpHeaderNames.UPGRADE))
                || Boolean.TRUE.equals(ctx.channel().attr(ClientAddressHandler.IP_LIMIT_COUNTED).get())) {
            ctx.fireChannelRead(msg);
            return;
        }

        Channel channel = ctx.channel();
        String ip = channel.attr(ClientAddressHandler.CLIENT_IP).get();
        if (ip == null) {
            ip = ClientAddressHandler.directIp(channel.remoteAddress());
        }
        if (ip == null) {
            ctx.fireChannelRead(msg);
            return;
        }
        channel.attr(ClientAddressHandler.CLIENT_IP).set(ip);

        if (!roomManager.checkIpLimit(ip)) {
            channel.attr(ClientAddressHandler.IP_LIMIT_RELEASED).set(true);
            ReferenceCountUtil.release(msg);
            DefaultFullHttpResponse response = new DefaultFullHttpResponse(
                    HttpVersion.HTTP_1_1, HttpResponseStatus.TOO_MANY_REQUESTS);
            response.headers().setInt(HttpHeaderNames.CONTENT_LENGTH, 0);
            response.headers().set(HttpHeaderNames.CONNECTION, HttpHeaderValues.CLOSE);
            ctx.writeAndFlush(response).addListener(ChannelFutureListener.CLOSE);
            return;
        }

        channel.attr(ClientAddressHandler.IP_LIMIT_COUNTED).set(true);
        ctx.fireChannelRead(msg);
    }

    @Override
    public void channelInactive(ChannelHandlerContext ctx) throws Exception {
        releaseIpOnce(ctx.channel());
        ctx.fireChannelInactive();
    }

    private void releaseIpOnce(Channel channel) {
        if (channel.attr(ClientAddressHandler.IP_LIMIT_RELEASED).compareAndSet(null, true)) {
            String ip = channel.attr(ClientAddressHandler.CLIENT_IP).getAndSet(null);
            if (ip != null && Boolean.TRUE.equals(
                    channel.attr(ClientAddressHandler.IP_LIMIT_COUNTED).getAndSet(false))) {
                roomManager.releaseIp(ip);
            }
        }
    }
}
