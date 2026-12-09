package com.kdu.csdtdas.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.entity.WebPushSubscription;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.repository.WebPushSubscriptionRepository;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.apache.http.HttpResponse;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.Security;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class WebPushNotificationService {
    private final UserRepository users;
    private final WebPushSubscriptionRepository subscriptions;
    private final ObjectMapper mapper;
    private final String publicKey;
    private final String privateKey;
    private final String subject;

    public record PushKeys(String p256dh, String auth) {}
    public record SubscriptionRequest(String endpoint, PushKeys keys) {}
    public record UnsubscribeRequest(String endpoint) {}

    public WebPushNotificationService(
            UserRepository users,
            WebPushSubscriptionRepository subscriptions,
            ObjectMapper mapper,
            @Value("${app.webpush.public-key:}") String publicKey,
            @Value("${app.webpush.private-key:}") String privateKey,
            @Value("${app.webpush.subject:https://csdt-das.onrender.com}") String subject) {
        this.users = users;
        this.subscriptions = subscriptions;
        this.mapper = mapper;
        this.publicKey = publicKey == null ? "" : publicKey.trim();
        this.privateKey = privateKey == null ? "" : privateKey.trim();
        this.subject = subject;
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    public Map<String, Object> publicConfiguration() {
        return Map.of("enabled", configured(), "publicKey", configured() ? publicKey : "");
    }

    public boolean configured() {
        return !publicKey.isBlank() && !privateKey.isBlank();
    }

    public void subscribe(String username, SubscriptionRequest request) {
        if (!configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Push notifications are not configured yet.");
        if (request == null || request.keys() == null || blank(request.keys().p256dh()) || blank(request.keys().auth())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The browser subscription is incomplete.");
        }
        String endpoint = validateEndpoint(request.endpoint());
        String hash = sha256(endpoint);
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signed-in user not found."));
        if (!Boolean.TRUE.equals(user.getActive())) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This account is inactive.");

        WebPushSubscription row = subscriptions.findByEndpointHash(hash).orElseGet(WebPushSubscription::new);
        row.setUser(user);
        row.setEndpoint(endpoint);
        row.setEndpointHash(hash);
        row.setP256dh(request.keys().p256dh());
        row.setAuth(request.keys().auth());
        subscriptions.save(row);
    }

    public void unsubscribe(String username, UnsubscribeRequest request) {
        if (request == null || blank(request.endpoint())) return;
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signed-in user not found."));
        String endpoint = validateEndpoint(request.endpoint());
        subscriptions.deleteByEndpointHashAndUser_Id(sha256(endpoint), user.getId());
    }

    public void notifyUser(Long recipientId, String senderName, Long messageId) {
        notifyUser(recipientId, senderName, messageId, "/messages");
    }

    public void notifyUser(Long recipientId, String senderName, Long messageId, String targetUrl) {
        if (!configured() || recipientId == null) return;
        List<WebPushSubscription> rows = subscriptions.findAllByUser_Id(recipientId);
        if (rows.isEmpty()) return;

        try {
            Map<String, String> payload = new LinkedHashMap<>();
            payload.put("title", "New CSDT-DAS message");
            payload.put("body", "You have a new private message from " + safeName(senderName) + ". Open CSDT-DAS to read it.");
            payload.put("url", safeTargetUrl(targetUrl));
            payload.put("tag", "csdtdas-direct-message-" + messageId);
            String json = mapper.writeValueAsString(payload);
            for (WebPushSubscription row : rows) {
                try {
                    PushService push = new PushService(publicKey, privateKey, subject);
                    Notification notification = new Notification(
                            row.getEndpoint(), row.getP256dh(), row.getAuth(),
                            json.getBytes(StandardCharsets.UTF_8), 3600);
                    HttpResponse response = push.send(notification);
                    int status = response.getStatusLine().getStatusCode();
                    if (status == 404 || status == 410) subscriptions.deleteById(row.getId());
                } catch (Exception ex) {
                    // A push-provider failure must never prevent the message itself from being saved.
                }
            }
        } catch (Exception ex) {
            // Push delivery is best-effort; normal inbox polling remains available.
        }
    }

    private String validateEndpoint(String value) {
        if (blank(value) || value.length() > 4096) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid push endpoint.");
        try {
            URI uri = URI.create(value);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
            boolean allowed = "https".equalsIgnoreCase(uri.getScheme())
                    && (host.equals("fcm.googleapis.com")
                    || host.equals("updates.push.services.mozilla.com")
                    || host.endsWith(".push.apple.com")
                    || host.endsWith(".notify.windows.com"));
            if (!allowed) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported browser push endpoint.");
            return uri.toString();
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid push endpoint.");
        }
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to fingerprint push endpoint.", ex);
        }
    }

    private boolean blank(String value) { return value == null || value.isBlank(); }
    private String safeTargetUrl(String value) {
        if (value == null || value.isBlank() || !value.startsWith("/") || value.startsWith("//")) return "/messages";
        return value.replaceAll("[\\r\\n\\t]", "");
    }

    private String safeName(String value) {
        if (blank(value)) return "a CSDT-DAS user";
        return value.replaceAll("[\\r\\n\\t]", " ").trim();
    }
}
