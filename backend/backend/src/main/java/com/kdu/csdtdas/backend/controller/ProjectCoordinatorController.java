package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectCoordinatorService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/project-suite")
public class ProjectCoordinatorController {
    private final ProjectCoordinatorService service;

    public ProjectCoordinatorController(ProjectCoordinatorService service) { this.service = service; }

    @GetMapping("/coordinator-access")
    public ProjectCoordinatorService.AccessView access(Authentication auth) {
        return service.access(name(auth));
    }

    @GetMapping("/coordinator-dashboard")
    public ProjectCoordinatorService.DashboardView dashboard(
            @RequestParam Long sessionId, Authentication auth) {
        return service.dashboard(name(auth), sessionId);
    }

    @GetMapping("/coordinator-ratings/{supervisionId}")
    public ProjectCoordinatorService.CoordinatorRatingView coordinatorRating(
            @PathVariable Long supervisionId, Authentication auth) {
        return service.coordinatorRating(name(auth), supervisionId);
    }

    @PutMapping("/coordinator-ratings/{supervisionId}")
    public ProjectCoordinatorService.CoordinatorRatingView saveCoordinatorRating(
            @PathVariable Long supervisionId,
            @RequestBody ProjectCoordinatorService.CoordinatorRatingRequest request,
            Authentication auth) {
        return service.saveCoordinatorRating(name(auth), supervisionId, request);
    }

    @GetMapping("/messages/inbox")
    public java.util.List<ProjectCoordinatorService.InboxMessage> inboxMessages(Authentication auth) {
        return service.inboxMessages(name(auth));
    }

    @GetMapping("/messages/unread")
    public java.util.List<ProjectCoordinatorService.MessageNotification> unreadMessages(Authentication auth) {
        return service.unreadMessages(name(auth));
    }

    @GetMapping("/messages")
    public ProjectCoordinatorService.ConversationView conversation(
            @RequestParam Long sessionId, @RequestParam(required = false) Long supervisorId,
            Authentication auth) {
        return service.conversation(name(auth), sessionId, supervisorId);
    }

    @PutMapping("/messages/{id}")
    public ProjectCoordinatorService.ConversationView edit(@PathVariable Long id, @RequestBody EditRequest request, Authentication auth) {
        return service.edit(name(auth), id, request == null ? null : request.content());
    }
    public record EditRequest(String content) {}

    @PostMapping("/messages")
    public ProjectCoordinatorService.ConversationView send(
            @RequestBody ProjectCoordinatorService.MessageRequest request, Authentication auth) {
        return service.send(name(auth), request);
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be signed in.");
        }
        return authentication.getName();
    }
}