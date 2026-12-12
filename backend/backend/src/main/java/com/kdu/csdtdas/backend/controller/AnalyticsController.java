package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.dto.AnalyticsDTOs;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.service.PerformanceAnalyticsService;
import com.kdu.csdtdas.backend.service.UserService;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private final PerformanceAnalyticsService performanceService;
    private final UserService userService;
    private final AdviserAssignmentRepository adviserAssignmentRepository;

    public AnalyticsController(PerformanceAnalyticsService performanceService, UserService userService,
                                AdviserAssignmentRepository adviserAssignmentRepository) {
        this.performanceService = performanceService;
        this.userService = userService;
        this.adviserAssignmentRepository = adviserAssignmentRepository;
    }

    @GetMapping("/performance")
    public AnalyticsDTOs.Cohort performance(
            @RequestParam Long sessionId,
            @RequestParam(required = false) Long programmeId,
            @RequestParam(required = false) Long levelId,
            Authentication authentication
    ) {
        User user = userService.getByUsername(name(authentication));
        java.util.Set<String> roles = user.getRoles().stream()
                .filter(java.util.Objects::nonNull)
                .map(value -> value.trim().toUpperCase())
                .collect(java.util.stream.Collectors.toSet());

        if (roles.contains("HOD") || roles.contains("ADMIN")) {
            return performanceService.cohort(sessionId, programmeId, levelId);
        }

        if (roles.contains("LEVEL_ADVISER")) {
            var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
            if (!assignments.isEmpty()) {
                var selected = assignments.stream()
                        .filter(a -> programmeId == null || a.getProgramme().getId().equals(programmeId))
                        .filter(a -> levelId == null || a.getLevel() == null || a.getLevel().getId().equals(levelId))
                        .findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("You can only view analytics for your assigned programme and level."));
                return performanceService.cohort(sessionId, selected.getProgramme().getId(),
                        selected.getLevel() != null ? selected.getLevel().getId() : levelId);
            }
            if (user.getProgramme() != null) {
                Long myProgramme = user.getProgramme().getId();
                if (programmeId != null && !programmeId.equals(myProgramme)) {
                    throw new IllegalArgumentException("You can only view analytics for your own programme.");
                }
                Long myLevel = user.getLevel() != null ? user.getLevel().getId() : levelId;
                return performanceService.cohort(sessionId, myProgramme, myLevel);
            }
        }

        throw new IllegalArgumentException("You do not have permission to view these analytics.");
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be signed in.");
        }
        return authentication.getName();
    }
}