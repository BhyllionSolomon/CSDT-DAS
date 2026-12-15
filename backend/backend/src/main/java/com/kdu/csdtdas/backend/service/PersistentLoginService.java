package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.PersistentLoginSession;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.PersistentLoginSessionRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.util.JwtUtil;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;

@Service
@Transactional
public class PersistentLoginService {
    public static final int SESSION_DAYS = 30;
    private final PersistentLoginSessionRepository sessions;
    private final UserRepository users;
    private final JwtUtil jwt;
    private final SecureRandom random = new SecureRandom();

    public PersistentLoginService(PersistentLoginSessionRepository sessions, UserRepository users, JwtUtil jwt) {
        this.sessions = sessions; this.users = users; this.jwt = jwt;
    }

    public record SessionTokens(String refreshToken, String accessToken, User user) {}

    public SessionTokens create(User user) {
        byte[] bytes = new byte[48]; random.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        PersistentLoginSession session = new PersistentLoginSession();
        session.setUser(user); session.setTokenHash(hash(raw));
        session.setExpiresAt(LocalDateTime.now().plusDays(SESSION_DAYS));
        sessions.save(session);
        return new SessionTokens(raw, jwt.generateToken(user.getUsername(), user.getRole(), user.getRoles()), user);
    }

    public SessionTokens rotate(String raw) {
        if (raw == null || raw.isBlank()) throw new AuthenticationCredentialsNotFoundException("Session expired.");
        PersistentLoginSession old = sessions.findByTokenHashAndRevokedAtIsNull(hash(raw))
            .orElseThrow(() -> new AuthenticationCredentialsNotFoundException("Session expired. Please sign in again."));
        if (old.getExpiresAt().isBefore(LocalDateTime.now()) || !Boolean.TRUE.equals(old.getUser().getActive())) {
            old.setRevokedAt(LocalDateTime.now()); sessions.save(old);
            throw new AuthenticationCredentialsNotFoundException("Session expired. Please sign in again.");
        }
        User user = users.findById(old.getUser().getId())
            .orElseThrow(() -> new AuthenticationCredentialsNotFoundException("Account is unavailable."));
        old.setRevokedAt(LocalDateTime.now()); sessions.save(old);
        return create(user);
    }

    public void revoke(String raw) {
        if (raw == null || raw.isBlank()) return;
        sessions.findByTokenHashAndRevokedAtIsNull(hash(raw)).ifPresent(s -> {
            s.setRevokedAt(LocalDateTime.now()); sessions.save(s);
        });
    }

    private String hash(String raw) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException("Unable to secure login session.", e); }
    }
}
