package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectStudentMessagingService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/project-suite/student-messages")
public class ProjectStudentMessagingController {
    private final ProjectStudentMessagingService service;

    public ProjectStudentMessagingController(ProjectStudentMessagingService service) { this.service = service; }

    @GetMapping("/unread")
    public java.util.List<ProjectStudentMessagingService.MessageNotification> unread(Authentication auth) {
        return service.unreadMessages(name(auth));
    }

    @GetMapping("/mine")
    public ProjectStudentMessagingService.ThreadView mine(@RequestParam Long sessionId, Authentication auth) {
        return service.studentThread(name(auth), sessionId);
    }

    @GetMapping("/{studentUserId}")
    public ProjectStudentMessagingService.ThreadView thread(@RequestParam Long sessionId,
            @PathVariable Long studentUserId, Authentication auth) {
        return service.supervisorThread(name(auth), sessionId, studentUserId);
    }

    @PostMapping
    public ProjectStudentMessagingService.ThreadView send(
            @RequestBody ProjectStudentMessagingService.SendRequest request, Authentication auth) {
        return service.send(name(auth), request);
    }

    private String name(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal()))
            throw new IllegalArgumentException("You must be signed in.");
        return auth.getName();
    }
}
