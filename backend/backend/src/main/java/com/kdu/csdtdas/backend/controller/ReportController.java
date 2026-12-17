package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.dto.ReportDTOs;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.service.ReportService;
import com.kdu.csdtdas.backend.service.UserService;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;
    private final UserService userService;
    private final AdviserAssignmentRepository adviserAssignmentRepository;

    public ReportController(ReportService reportService, UserService userService,
                            AdviserAssignmentRepository adviserAssignmentRepository) {
        this.reportService = reportService;
        this.userService = userService;
        this.adviserAssignmentRepository = adviserAssignmentRepository;
    }

    @GetMapping("/broadsheet")
    public ReportDTOs.Broadsheet broadsheet(
            @RequestParam Long programmeId,
            @RequestParam Long levelId,
            @RequestParam Long sessionId,
            @RequestParam String semester,
            Authentication authentication
    ) {
        authorize(authentication, programmeId, levelId);
        return reportService.broadsheet(programmeId, levelId, sessionId, semester);
    }

    @GetMapping("/standing")
    public ReportDTOs.Standing standing(
            @RequestParam Long programmeId,
            @RequestParam Long levelId,
            @RequestParam Long sessionId,
            Authentication authentication
    ) {
        authorize(authentication, programmeId, levelId);
        return reportService.standing(programmeId, levelId, sessionId);
    }

    private void authorize(Authentication authentication, Long programmeId, Long levelId) {

        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be logged in.");
        }

        User user = userService.getByUsername(authentication.getName());
        java.util.Set<String> roles = user.getRoles().stream()
                .filter(java.util.Objects::nonNull)
                .map(value -> value.trim().toUpperCase())
                .collect(java.util.stream.Collectors.toSet());

        if (roles.contains("HOD") || roles.contains("ADMIN")) {
            return;
        }

        if (roles.contains("LEVEL_ADVISER")) {
            var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
            boolean assigned = assignments.stream().anyMatch(a ->
                    a.getProgramme().getId().equals(programmeId)
                            && (a.getLevel() == null || a.getLevel().getId().equals(levelId)));
            if (!assigned && assignments.isEmpty()) {
                boolean sameProgramme = user.getProgramme() != null
                        && user.getProgramme().getId().equals(programmeId);
                boolean sameLevel = user.getLevel() == null
                        || user.getLevel().getId().equals(levelId);
                assigned = sameProgramme && sameLevel;
            }
            if (assigned) return;
            throw new IllegalArgumentException("You can only view reports for your assigned programme and level.");
        }

        throw new IllegalArgumentException("You do not have permission to view reports.");
    }
}