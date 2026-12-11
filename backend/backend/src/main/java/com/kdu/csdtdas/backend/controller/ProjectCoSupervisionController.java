package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectCoSupervisionService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/project-co-supervision")
public class ProjectCoSupervisionController {
    private final ProjectCoSupervisionService service;
    public ProjectCoSupervisionController(ProjectCoSupervisionService service) { this.service = service; }

    @PostMapping("/invitations")
    public ProjectCoSupervisionService.Invitation issue(@RequestBody IssueRequest body,
            Authentication auth, HttpServletResponse response) {
        requireAuth(auth);
        response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        response.setHeader("Pragma", "no-cache");
        return service.issue(auth.getName(), body.matricNumber(), body.sessionId());
    }
    @PostMapping("/redeem")
    public ProjectCoSupervisionService.Message redeem(@RequestBody RedeemRequest body, Authentication auth) {
        requireAuth(auth);
        return service.redeem(auth.getName(), body.code());
    }
    @GetMapping("/mine/student")
    public java.util.List<ProjectCoSupervisionService.SupervisorRow> mySupervisors(Authentication auth) {
        requireAuth(auth);
        return service.mySupervisors(auth.getName());
    }
    @GetMapping("/mine")
    public java.util.List<ProjectCoSupervisionService.StudentRow> mine(@RequestParam Long sessionId, Authentication auth) {
        requireAuth(auth);
        return service.mine(auth.getName(), sessionId);
    }
    private void requireAuth(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal()))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "You must be signed in.");
    }
    public record IssueRequest(String matricNumber, Long sessionId) {}
    public record RedeemRequest(String code) {}
}
