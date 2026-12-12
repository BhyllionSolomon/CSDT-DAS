package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.ProjectSupervision;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.jose4j.keys.HmacKey;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.jwt.consumer.JwtConsumer;
import org.jose4j.jwt.consumer.JwtConsumerBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProjectMeetingTokenServiceTest {

    @Mock private UserRepository users;
    @Mock private ProjectSupervisionRepository supervisions;

    private ProjectMeetingTokenService service;
    private User supervisor;

    private static final String API_KEY = "test-livekit-key";
    private static final String API_SECRET = "test-livekit-secret-with-enough-entropy";
    private static final Long SESSION_ID = 22L;

    @BeforeEach
    void setUp() {
        service = new ProjectMeetingTokenService(users, supervisions);
        ReflectionTestUtils.setField(service, "liveKitUrl", "wss://example.livekit.cloud");
        ReflectionTestUtils.setField(service, "apiKey", API_KEY);
        ReflectionTestUtils.setField(service, "apiSecret", API_SECRET);

        supervisor = new User();
        supervisor.setId(71L);
        supervisor.setUsername("supervisor");
        supervisor.setFullName("Project Supervisor");
        supervisor.setActive(true);

        ProjectSupervision allocation = new ProjectSupervision();
        allocation.setSupervisor(supervisor);
        org.mockito.Mockito.lenient().when(users.findByUsername("supervisor")).thenReturn(Optional.of(supervisor));
        org.mockito.Mockito.lenient().when(supervisions.findForSession(SESSION_ID)).thenReturn(List.of(allocation));
    }

    @Test
    void issuesSignedRoomScopedVideoTokenToAllocatedSupervisor() throws Exception {
        ProjectMeetingTokenService.MeetingToken token = service.createToken("supervisor", SESSION_ID, "VIDEO");

        assertEquals("wss://example.livekit.cloud", token.serverUrl());
        assertEquals("VIDEO", token.mode());
        assertTrue(token.moderator());
        assertNotNull(token.roomName());
        assertFalse(token.roomName().isBlank());
        assertEquals(token.roomName(), service.createToken("supervisor", SESSION_ID, "VIDEO").roomName());

        JwtClaims claims = verify(token.token());
        assertEquals(API_KEY, claims.getIssuer());
        assertEquals("71", claims.getSubject());
        assertEquals("Project Supervisor", claims.getClaimValue("name"));

        @SuppressWarnings("unchecked")
        Map<String, Object> video = (Map<String, Object>) claims.getClaimValue("video");
        assertEquals(Boolean.TRUE, video.get("roomJoin"));
        assertEquals(token.roomName(), video.get("room"));
        assertEquals(List.of("microphone", "camera", "screen_share", "screen_share_audio"),
                video.get("canPublishSources"));
    }

    @Test
    void audioTokenOnlyAllowsMicrophonePublishing() throws Exception {
        ProjectMeetingTokenService.MeetingToken token = service.createToken("supervisor", SESSION_ID, "AUDIO");
        JwtClaims claims = verify(token.token());

        @SuppressWarnings("unchecked")
        Map<String, Object> video = (Map<String, Object>) claims.getClaimValue("video");
        assertEquals(List.of("microphone"), video.get("canPublishSources"));
    }

    @Test
    void refusesUserWhoIsNotAllocatedToTheSession() {
        when(users.findByUsername("outsider")).thenReturn(Optional.of(supervisor));
        when(supervisions.findForSession(99L)).thenReturn(List.of());

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.createToken("outsider", 99L, "VIDEO"));
        assertEquals(403, error.getStatusCode().value());
    }


    @Test
    void refusesMuteRequestFromSomeoneWhoDoesNotHostTheRoom() {
        when(users.findByUsername("supervisor")).thenReturn(Optional.of(supervisor));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.muteParticipant("supervisor", SESSION_ID, 999L, "45", "TR_test12345"));
        assertEquals(403, error.getStatusCode().value());
    }

    private JwtClaims verify(String compactToken) throws Exception {
        JwtConsumer consumer = new JwtConsumerBuilder()
                .setRequireExpirationTime()
                .setAllowedClockSkewInSeconds(30)
                .setVerificationKey(new HmacKey(API_SECRET.getBytes(StandardCharsets.UTF_8)))
                .build();
        return consumer.processToClaims(compactToken);
    }
}
