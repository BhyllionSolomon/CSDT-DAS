package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.ProjectSupervision;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.ProjectCoSupervisionRepository;
import org.springframework.beans.factory.annotation.Autowired;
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
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

@Service
@Transactional(readOnly = true)
public class ProjectMeetingTokenService {

    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectCoSupervisionRepository coSupervisions;

    @Value("${LIVEKIT_URL:}")
    private String liveKitUrl;

    @Value("${LIVEKIT_API_KEY:}")
    private String apiKey;

    @Value("${LIVEKIT_API_SECRET:}")
    private String apiSecret;

    public ProjectMeetingTokenService(UserRepository users, ProjectSupervisionRepository supervisions) {
        this(users, supervisions, null);
    }

    @Autowired
    public ProjectMeetingTokenService(UserRepository users, ProjectSupervisionRepository supervisions,
                                      ProjectCoSupervisionRepository coSupervisions) {
        this.users = users;
        this.supervisions = supervisions;
        this.coSupervisions = coSupervisions;
    }

    public boolean isAvailable() {
        return liveKitUrl != null && (liveKitUrl.startsWith("wss://") || liveKitUrl.startsWith("ws://"))
                && apiKey != null && !apiKey.isBlank() && apiSecret != null && !apiSecret.isBlank();
    }

    public MeetingToken createToken(String username, Long sessionId, String requestedMode) {
        return createToken(username, sessionId, requestedMode, null);
    }

    public MeetingToken createToken(String username, Long sessionId, String requestedMode, Long requestedSupervisorId) {
        if (!isAvailable()) {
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
        ProjectSupervision membership = null;
        // Accounts may hold more than one role. Prefer the caller's own student allocation,
        // then allow the same account to join groups it supervises as an additional role.
        if (actor.getStudent() != null) {
            membership = sessionRows.stream()
                    .filter(p -> p.getStudent().getId().equals(actor.getStudent().getId()))
                    .findFirst().orElse(null);
        }
        if (membership == null) {
            membership = sessionRows.stream()
                    .filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                    .findFirst().orElse(null);
        }
        if (membership == null && requestedSupervisorId == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "You are not a member of a project supervision group for this session.");
        }

        Long supervisorId;
        if (requestedSupervisorId != null) {
            supervisorId = requestedSupervisorId;
            boolean isPrimarySupervisor = sessionRows.stream().anyMatch(p ->
                    p.getSupervisor().getId().equals(supervisorId));
            boolean isOwnSupervision = actor.getId().equals(supervisorId) && isPrimarySupervisor;
            boolean isCoSupervisorHost = actor.getId().equals(supervisorId)
                    && actor.getRoles().stream().anyMatch(List.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER", "HOD", "ADMIN")::contains);
            boolean isCoSupervisedStudent = actor.getStudent() != null && coSupervisions != null
                    && coSupervisions.findByStudent_IdAndCoSupervisor_IdAndAcademicSession_Id(
                        actor.getStudent().getId(), supervisorId, sessionId)
                        .filter(row -> row.getRedeemedAt() != null).isPresent();
            if (!isOwnSupervision && !isCoSupervisorHost && !isCoSupervisedStudent) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You are not authorised to join this supervisor's meeting.");
            }
        } else {
            supervisorId = membership.getSupervisor().getId();
        }
        String roomName;
        try {
            roomName = createOpaqueRoomName(sessionId, supervisorId);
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
                    actor.getFullName(), mode, 30, actor.getId().equals(supervisorId));
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "A secure meeting token could not be created.");
        }
    }


    public void muteParticipant(String username, Long sessionId, Long requestedSupervisorId,
                                String targetIdentity, String trackSid) {
        if (!isAvailable()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Online meetings are not configured.");
        if (sessionId == null || targetIdentity == null || !targetIdentity.matches("\\d+")
                || trackSid == null || !trackSid.matches("[A-Za-z0-9_-]{5,128}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid meeting participant or microphone track.");
        }
        User actor = users.findByUsername(username)
                .filter(u -> Boolean.TRUE.equals(u.getActive()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Your account is not active."));
        List<ProjectSupervision> sessionRows = supervisions.findForSession(sessionId);
        Long supervisorId = requestedSupervisorId != null ? requestedSupervisorId
                : sessionRows.stream().filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                    .map(p -> p.getSupervisor().getId()).findFirst().orElse(null);
        boolean primaryHost = supervisorId != null && actor.getId().equals(supervisorId)
                && sessionRows.stream().anyMatch(p -> p.getSupervisor().getId().equals(supervisorId));
        boolean coSupervisorHost = supervisorId != null && actor.getId().equals(supervisorId)
                && actor.getRoles().stream().anyMatch(List.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER", "HOD", "ADMIN")::contains);
        if (!primaryHost && !coSupervisorHost) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the supervisor hosting this meeting can mute participants.");
        }
        try {
            String roomName = createOpaqueRoomName(sessionId, supervisorId);
            JwtClaims claims = new JwtClaims();
            claims.setIssuer(apiKey);
            claims.setSubject(String.valueOf(actor.getId()));
            claims.setIssuedAtToNow();
            claims.setExpirationTimeMinutesInTheFuture(1);
            Map<String, Object> grant = new LinkedHashMap<>();
            grant.put("roomAdmin", true);
            grant.put("room", roomName);
            claims.setClaim("video", grant);
            JsonWebSignature jws = new JsonWebSignature();
            jws.setPayload(claims.toJson());
            jws.setKey(new HmacKey(apiSecret.getBytes(StandardCharsets.UTF_8)));
            jws.setAlgorithmHeaderValue(AlgorithmIdentifiers.HMAC_SHA256);
            String apiBase = liveKitUrl.replaceFirst("^wss://", "https://").replaceFirst("^ws://", "http://");
            String body = "{\"room\":\"" + roomName + "\",\"identity\":\"" + targetIdentity
                    + "\",\"track_sid\":\"" + trackSid + "\",\"muted\":true}";
            HttpRequest request = HttpRequest.newBuilder(URI.create(apiBase + "/twirp/livekit.RoomService/MutePublishedTrack"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + jws.getCompactSerialization())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "LiveKit could not mute that participant. They may have left the meeting.");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The participant could not be muted right now.");
        }
    }

    private String createOpaqueRoomName(Long sessionId, Long supervisorId) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(apiSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(("csdt-das-fyp-meeting:" + sessionId + ":" + supervisorId)
                .getBytes(StandardCharsets.UTF_8));
        byte[] uuidBytes = new byte[16];
        System.arraycopy(digest, 0, uuidBytes, 0, uuidBytes.length);
        uuidBytes[6] = (byte) ((uuidBytes[6] & 0x0f) | 0x50);
        uuidBytes[8] = (byte) ((uuidBytes[8] & 0x3f) | 0x80);
        java.nio.ByteBuffer buffer = java.nio.ByteBuffer.wrap(uuidBytes);
        return new UUID(buffer.getLong(), buffer.getLong()).toString();
    }

    public record MeetingToken(String serverUrl, String token, String roomName,
                               String displayName, String mode, int expiresInMinutes, boolean moderator) {}
}
