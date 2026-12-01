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

    @GetMapping("/messages")
    public ProjectCoordinatorService.ConversationView conversation(
            @RequestParam Long sessionId, @RequestParam(required = false) Long supervisorId,
            Authentication auth) {
        return service.conversation(name(auth), sessionId, supervisorId);
    }

    @PostMapping("/messages")
    public ProjectCoordinatorService.ConversationView send(
            @RequestBody ProjectCoordinatorService.MessageRequest request, Authentication auth) {
        return service.send(name(auth), request);
    }

    @GetMapping("/messages/unread")
    public java.util.List<ProjectCoordinatorService.UnreadMessagePreview> unreadPreviews(Authentication auth) {
        return service.unreadMessagePreviews(name(auth));
    }

    @GetMapping("/messages/unread-count")
    public java.util.Map<String, Long> unreadCount(Authentication auth) {
        return java.util.Map.of("count", service.unreadMessageCount(name(auth)));
    }

    @GetMapping("/student-messages/mine")
    public java.util.List<ProjectCoordinatorService.ConversationView> myStudentConversations(Authentication auth) {
        return service.studentMessageInbox(name(auth), null);
    }

    @GetMapping("/student-messages")
    public java.util.List<ProjectCoordinatorService.ConversationView> studentInbox(
            @RequestParam(required = false) Long sessionId, Authentication auth) {
        return service.studentMessageInbox(name(auth), sessionId);
    }

    @GetMapping("/student-messages/{studentUserId}")
    public ProjectCoordinatorService.ConversationView studentConversation(
            @RequestParam Long sessionId, @PathVariable Long studentUserId, Authentication auth) {
        return service.studentConversation(name(auth), sessionId, studentUserId);
    }

    @PostMapping("/student-messages")
    public ProjectCoordinatorService.ConversationView sendStudentMessage(
            @RequestBody ProjectCoordinatorService.StudentMessageRequest request, Authentication auth) {
        return service.sendStudentMessage(name(auth), request);
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be signed in.");
        }
        return authentication.getName();
    }
}