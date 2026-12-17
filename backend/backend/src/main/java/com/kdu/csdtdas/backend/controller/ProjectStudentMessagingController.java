package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectStudentMessagingService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/project-suite/student-messages")
public class ProjectStudentMessagingController {
    private final ProjectStudentMessagingService service;
    public ProjectStudentMessagingController(ProjectStudentMessagingService service) { this.service = service; }

    @GetMapping("/unread")
    public java.util.List<ProjectStudentMessagingService.MessageNotification> unread(Authentication auth) { return service.unreadMessages(name(auth)); }
    @GetMapping("/mine")
    public ProjectStudentMessagingService.ThreadView mine(@RequestParam Long sessionId, Authentication auth) { return service.studentThread(name(auth), sessionId); }
    @GetMapping("/{studentUserId}")
    public ProjectStudentMessagingService.ThreadView thread(@RequestParam Long sessionId, @PathVariable Long studentUserId, Authentication auth) {
        return service.supervisorThread(name(auth), sessionId, studentUserId);
    }
    @PutMapping("/messages/{id}")
    public ProjectStudentMessagingService.ThreadView edit(@PathVariable Long id, @RequestBody EditRequest request, Authentication auth) { return service.edit(name(auth), id, request == null ? null : request.content()); }
    public record EditRequest(String content) {}
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ProjectStudentMessagingService.ThreadView send(@RequestParam Long sessionId,
            @RequestParam(required = false) Long studentUserId, @RequestParam(required = false) String content,
            @RequestPart(required = false) MultipartFile file, Authentication auth) {
        return service.send(name(auth), sessionId, studentUserId, content, file);
    }
    @GetMapping("/messages/{id}/attachment")
    public ResponseEntity<ByteArrayResource> attachment(@PathVariable Long id, Authentication auth) {
        var a = service.attachment(name(auth), id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(a.type()))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(a.name()).build().toString())
            .body(new ByteArrayResource(a.data()));
    }
    private String name(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) throw new IllegalArgumentException("You must be signed in.");
        return auth.getName();
    }
}