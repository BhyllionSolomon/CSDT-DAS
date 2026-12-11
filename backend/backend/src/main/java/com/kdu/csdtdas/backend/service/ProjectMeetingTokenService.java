package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.ProjectSupervision;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.jose4j.jws.AlgorithmIdentifiers;
import org.jose4j.jws.JsonWebSignature;
import org.jose4j.keys.HmacKey;
import org.jose4j.jwt.JwtClaims;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ProjectMeetingTokenService {

    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;

    @Value("${LIVEKIT_URL:}")
    private String liveKitUrl;

    @Value("${LIVEKIT_API_KEY:}")
    private String apiKey;

    @Value("${LIVEKIT_API_SECRET:}")
    private String apiSecret;

    public ProjectMeetingTokenService(UserRepository users, ProjectSupervisionRepository supervisions) {
        this.users = users;
        this.supervisions = supervisions;
    }

    public MeetingToken createToken(String username, Long sessionId, String requestedMode) {
        if (liveKitUrl == null || liveKitUrl.isBlank() || apiKey == null || apiKey.isBlank()
                || apiSecret == null || apiSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Online meetings are not configured. Please contact the administrator.");
        }
        if (!liveKitUrl.startsWith("wss://") && !liveKitUrl.startsWith("ws://")) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The online meeting service URL is invalid.");
        }
        if (sessionId == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an academic session.");

        String mode = requestedMode == null ? "VIDEO" : requestedMode.trim().toUpperCase();
        if (!List.of("AUDIO", "VIDEO").contains(mode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Meeting mode must be AUDIO or VIDEO.");
        }

        User actor = users.findByUsername(username)
                .filter(u -> Boolean.TRUE.equals(u.getActive()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Your account is not active."));

        List<ProjectSupervision> sessionRows = supervisions.findForSession(sessionId);
        ProjectSupervision membership = sessionRows.stream()
                .filter(p -> actor.getStudent() != null
                        ? p.getStudent().getId().equals(actor.getStudent().getId())
                        : p.getSupervisor().getId().equals(actor.getId()))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You are not a member of a project supervision group for this session."));

        Long supervisorId = membership.getSupervisor().getId();
        String roomName = UUID.nameUUIDFromBytes(
                ("csdt-das-fyp-meeting:" + sessionId + ":" + supervisorId).getBytes(StandardCharsets.UTF_8)
        ).toString();

        try {
            JwtClaims claims = new JwtClaims();
            claims.setIssuer(apiKey);
            claims.setSubject(String.valueOf(actor.getId()));
            claims.setIssuedAtToNow();
            claims.setExpirationTimeMinutesInTheFuture(30);
            claims.setClaim("name", actor.getFullName());

            Map<String, Object> videoGrant = new LinkedHashMap<>();
            videoGrant.put("roomJoin", true);
            videoGrant.put("room", roomName);
            videoGrant.put("canPublish", true);
            videoGrant.put("canSubscribe", true);
            videoGrant.put("canPublishData", true);
            videoGrant.put("canPublishSources", mode.equals("AUDIO")
                    ? List.of("microphone")
                    : List.of("microphone", "camera", "screen_share", "screen_share_audio"));
            claims.setClaim("video", videoGrant);

            JsonWebSignature jws = new JsonWebSignature();
            jws.setPayload(claims.toJson());
            jws.setKey(new HmacKey(apiSecret.getBytes(StandardCharsets.UTF_8)));
            jws.setAlgorithmHeaderValue(AlgorithmIdentifiers.HMAC_SHA256);

            return new MeetingToken(liveKitUrl, jws.getCompactSerialization(), roomName,
                    actor.getFullName(), mode, 30);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "A secure meeting token could not be created.");
        }
    }

    public record MeetingToken(String serverUrl, String token, String roomName,
                               String displayName, String mode, int expiresInMinutes) {}
}
