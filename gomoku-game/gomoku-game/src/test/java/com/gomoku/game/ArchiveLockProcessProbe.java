package com.gomoku.game;

import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.concurrent.TimeUnit;

/** 独立 JVM 锁探针：用于验证 OS 文件锁而非同进程 Java 锁。 */
public final class ArchiveLockProcessProbe {
    private ArchiveLockProcessProbe() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 3) throw new IllegalArgumentException("lockPath readyPath releasePath");
        Path lockPath = Path.of(args[0]);
        Path readyPath = Path.of(args[1]);
        Path releasePath = Path.of(args[2]);
        Files.createDirectories(lockPath.getParent());
        try (FileChannel channel = FileChannel.open(lockPath, StandardOpenOption.CREATE, StandardOpenOption.WRITE);
             FileLock ignored = channel.lock()) {
            Files.writeString(readyPath, "ready");
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(60);
            while (!Files.exists(releasePath)) {
                if (System.nanoTime() >= deadline) throw new IllegalStateException("Parent did not release archive lock");
                Thread.sleep(10);
            }
        }
    }
}
