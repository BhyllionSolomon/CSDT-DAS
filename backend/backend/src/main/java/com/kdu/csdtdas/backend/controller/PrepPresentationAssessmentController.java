package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.PrepPresentationAssessmentService;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import java.util.List;

@RestController
@RequestMapping("/api/project-suite/cases/{supervisionId}/prep-presentations")
public class PrepPresentationAssessmentController {
    private final PrepPresentationAssessmentService service;

    public PrepPresentationAssessmentController(PrepPresentationAssessmentService service) {
        this.service = service;
    }

    @GetMapping
    public List<PrepPresentationAssessmentService.AssessmentView> list(
            @PathVariable Long supervisionId, Authentication auth) {
        return service.list(name(auth), supervisionId);
    }

    @PostMapping
    public PrepPresentationAssessmentService.AssessmentView save(
            @PathVariable Long supervisionId,
            @RequestBody PrepPresentationAssessmentService.AssessmentInput body,
            Authentication auth) {
        return service.save(name(auth), supervisionId, body);
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal()))
            throw new IllegalArgumentException("You must be signed in.");
        return authentication.getName();
    }
}