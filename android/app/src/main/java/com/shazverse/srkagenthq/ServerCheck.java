package com.shazverse.srkagenthq;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Talks to the AgentHQ server's /api/health endpoint and finds it on the local network. */
final class ServerCheck {
    static final int DEFAULT_PORT = 3100;

    private ServerCheck() {}

    /** Turns "192.168.1.5" or "192.168.1.5:3100/" into "http://192.168.1.5:3100". */
    static String normalize(String input) {
        String s = input == null ? "" : input.trim();
        if (s.isEmpty()) return "";
        if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        try {
            URL u = new URL(s);
            if (u.getPort() == -1 && "http".equals(u.getProtocol())) {
                s = u.getProtocol() + "://" + u.getHost() + ":" + DEFAULT_PORT + u.getPath();
            }
        } catch (Exception ignored) {
        }
        return s;
    }

    /** True when the address answers like an AgentHQ server. */
    static boolean isAgentHq(String base, int timeoutMs) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/health").openConnection();
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs);
            if (c.getResponseCode() != 200) return false;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()))) {
                String line;
                while ((line = r.readLine()) != null && sb.length() < 4000) sb.append(line);
            }
            String body = sb.toString();
            return body.contains("\"status\":\"ok\"") && body.contains("deploymentMode");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** The phone's own Wi-Fi IPv4 addresses. */
    static List<String> localIpv4() {
        List<String> out = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) out.add(a.getHostAddress());
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** Scans each local /24 network for an AgentHQ server on port 3100. Returns its address or null. */
    static String scan() {
        AtomicReference<String> found = new AtomicReference<>(null);
        ExecutorService pool = Executors.newFixedThreadPool(48);
        for (String ip : localIpv4()) {
            String prefix = ip.substring(0, ip.lastIndexOf('.') + 1);
            for (int i = 1; i < 255; i++) {
                final String candidate = "http://" + prefix + i + ":" + DEFAULT_PORT;
                pool.submit(() -> {
                    if (found.get() == null && isAgentHq(candidate, 700)) found.compareAndSet(null, candidate);
                });
            }
        }
        pool.shutdown();
        try {
            pool.awaitTermination(25, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
        }
        pool.shutdownNow();
        return found.get();
    }
}
