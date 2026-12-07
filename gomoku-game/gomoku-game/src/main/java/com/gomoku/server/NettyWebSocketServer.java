package com.gomoku.server;

import com.gomoku.game.RoomManager;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.*;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.SocketChannel;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import io.netty.handler.codec.http.HttpObjectAggregator;
import io.netty.handler.codec.http.HttpServerCodec;
import io.netty.handler.codec.http.websocketx.WebSocketServerProtocolHandler;
import io.netty.handler.codec.http.websocketx.WebSocketFrameAggregator;
import io.netty.handler.stream.ChunkedWriteHandler;
import io.netty.handler.timeout.IdleStateHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import javax.annotation.PreDestroy;
import java.util.concurrent.TimeUnit;

@Component
public class NettyWebSocketServer implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(NettyWebSocketServer.class);
    private static final int MAX_FRAME_PAYLOAD_LENGTH = 65536; // 64KB

    @Value("${netty.port:9001}")
    private int port;

    @Value("${server.port:9000}")
    private int httpPort;

    @Value("${netty.idle-timeout:120}")
    private int idleTimeout;

    /** 反向代理暴露的 WebSocket 路径；本地直连根路径仍然可用。 */
    @Value("${netty.ws-path:/ws}")
    private String webSocketPath;

    /** 仅在应用端口只对受信反向代理开放时开启，否则 X-Forwarded-For 可被伪造。 */
    @Value("${netty.trust-forwarded-for:false}")
    private boolean trustForwardedFor;

    private final GameServerHandler gameServerHandler;
    private final RoomManager roomManager;
    private final BinaryMessageEncoder binaryEncoder;

    private EventLoopGroup bossGroup;
    private EventLoopGroup workerGroup;
    private Channel channel;

    @Autowired
    public NettyWebSocketServer(GameServerHandler gameServerHandler, RoomManager roomManager) {
        this.gameServerHandler = gameServerHandler;
        this.roomManager = roomManager;
        this.binaryEncoder = new BinaryMessageEncoder();
    }

    @Override
    public void run(String... args) throws Exception {
        bossGroup = new NioEventLoopGroup(1);
        workerGroup = new NioEventLoopGroup();

        try {
            ServerBootstrap b = new ServerBootstrap();
            b.group(bossGroup, workerGroup)
                    .channel(NioServerSocketChannel.class)
                    .option(ChannelOption.SO_BACKLOG, 128)
                    .childOption(ChannelOption.SO_KEEPALIVE, true)
                    .childHandler(new ChannelInitializer<SocketChannel>() {
                        @Override
                        protected void initChannel(SocketChannel ch) {
                            ch.pipeline().addLast(new HttpServerCodec());
                            ch.pipeline().addLast(new ChunkedWriteHandler());
                            ch.pipeline().addLast(new HttpObjectAggregator(MAX_FRAME_PAYLOAD_LENGTH));
                            // 在协议升级前缓存真实客户端 IP，并在握手时占用并发连接额度。
                            ch.pipeline().addLast(new ClientAddressHandler(trustForwardedFor));
                            // 在 WebSocket 握手时占用额度，避免静默连接绕过并发连接上限。
                            ch.pipeline().addLast(new WebSocketIpLimitHandler(roomManager));
                            // 心跳检测：读空闲超时
                            ch.pipeline().addLast(new IdleStateHandler(
                                    idleTimeout, 0, 0, TimeUnit.SECONDS));
                            // 反向代理可把 /ws 转发到同一端口；先归一化路径再交给
                            // WebSocketServerProtocolHandler。根路径 / 继续兼容本地直连。
                            ch.pipeline().addLast(new WebSocketPathNormalizer(webSocketPath));
                            // WebSocket 协议升级（路径 "/" 支持 JSON 和 Binary）
                            ch.pipeline().addLast(new WebSocketServerProtocolHandler(
                                    "/", null, true, MAX_FRAME_PAYLOAD_LENGTH));
                            // One application request per complete WebSocket message;
                            // continuations share the same 64KB aggregate limit.
                            ch.pipeline().addLast(new WebSocketFrameAggregator(MAX_FRAME_PAYLOAD_LENGTH));
                            // 帧路由器：Text帧走JSON，Binary帧走二进制解码
                            ch.pipeline().addLast(new WebSocketFrameRouter());
                            // 二进制编码器（出站：GameMessage → BinaryWebSocketFrame）
                            ch.pipeline().addLast(binaryEncoder);
                            // 业务处理器（入站：GameMessage 或 TextWebSocketFrame）
                            ch.pipeline().addLast(gameServerHandler);
                        }
                    });

            ChannelFuture f = b.bind(port).sync();
            channel = f.channel();

            logger.info("========================================");
            logger.info(" 五子棋 Netty WebSocket 已启动 (端口: {})", port);
            logger.info(" Spring Boot Web 已启动 (端口: {})", httpPort);
            logger.info(" 前端页面: http://localhost:{}", httpPort);
            logger.info(" 心跳超时: {}s", idleTimeout);
            logger.info(" WebSocket 路径: / 和 {}", webSocketPath);
            logger.info(" 客户端 IP 识别: {}", trustForwardedFor
                    ? "X-Forwarded-For（仅限受信代理）" : "remoteAddress");
            logger.info(" 协议: JSON(Text) + Binary(ByteBuf)");
            logger.info("========================================");
        } catch (Exception e) {
            logger.error("Netty启动失败: {}", e.getMessage());
            destroy();
            throw e;
        }
    }

    public boolean isListening() { return channel != null && channel.isActive(); }

    @PreDestroy
    public void destroy() {
        if (channel != null) {
            channel.close();
        }
        if (workerGroup != null) {
            workerGroup.shutdownGracefully();
        }
        if (bossGroup != null) {
            bossGroup.shutdownGracefully();
        }
        logger.info("Netty WebSocket 服务器已关闭");
    }
}
