package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectMeetingTokenService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/project-meetings")
public class ProjectMeetingController {

    private final ProjectMeetingTokenService service;

    public ProjectMeetingController(ProjectMeetingTokenService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public MeetingStatus status(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        return new MeetingStatus(service.isAvailable());
    }

    public record MeetingStatus(boolean available) {}


    @PostMapping("/invite")
    public ProjectMeetingTokenService.MeetingInvitation invite(@RequestBody InviteRequest request,
                                                               Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        return service.createInvitation(authentication.getName(), request.sessionId());
    }

    @PostMapping("/join")
    public ProjectMeetingTokenService.MeetingToken join(@RequestBody JoinRequest request,
                                                        Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        return service.joinInvitation(authentication.getName(), request.invitationCode(), request.mode());
    }

    public record InviteRequest(Long sessionId) {}
    public record JoinRequest(String invitationCode, String mode) {}

    @PostMapping("/mute")
    public void mute(@RequestBody MuteRequest request, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        service.muteParticipant(authentication.getName(), request.sessionId(), request.supervisorId(),
                request.identity(), request.trackSid());
    }

    public record MuteRequest(Long sessionId, Long supervisorId, String identity, String trackSid) {}

    @PostMapping("/token")
    public ProjectMeetingTokenService.MeetingToken token(@RequestBody TokenRequest request,
                                                         Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        return service.createToken(authentication.getName(), request.sessionId(), request.mode(), request.supervisorId());
    }

    public record TokenRequest(Long sessionId, String mode, Long supervisorId) {}
}
