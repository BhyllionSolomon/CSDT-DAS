package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.config.ClientIp;
import com.kdu.csdtdas.backend.service.StudentSignupService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/activation-codes")
public class ActivationCodeController {

    public record IssueRequest(Long programmeId, Long levelId, Boolean regenerate) {}

    private final StudentSignupService service;

    public ActivationCodeController(StudentSignupService service) {
        this.service = service;
    }

    @GetMapping("/mine/status")
    public StudentSignupService.Status myStatus(Authentication a) {
        return service.statusForSupervisor(name(a));
    }

    @PostMapping("/mine/fyp-issue")
    public ResponseEntity<StudentSignupService.IssueResult> issueFypModuleCodes(
            @RequestParam(defaultValue = "false") boolean regenerate, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssueResult result = service.issueFypModuleCodesForSupervisor(name(a), ClientIp.of(request), regenerate);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    @PostMapping("/mine/issue")
    public ResponseEntity<StudentSignupService.IssueResult> issueForMyStudents(
            @RequestParam(defaultValue = "false") boolean regenerate, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssueResult result = service.issueForSupervisor(name(a), ClientIp.of(request), regenerate);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    @PostMapping("/mine/{supervisionId}/issue")
    public ResponseEntity<StudentSignupService.IssuedCode> issueForAssignedStudent(
            @PathVariable Long supervisionId, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssuedCode result = service.issueForAssignedStudent(name(a), supervisionId, ClientIp.of(request));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    @GetMapping("/course/status")
    public StudentSignupService.Status courseStatus(
            @RequestParam Long courseId, @RequestParam Long sessionId, @RequestParam String semester,
            Authentication a) {
        return service.statusForCourse(name(a), courseId, sessionId, semester);
    }

    @PostMapping("/course/issue")
    public ResponseEntity<StudentSignupService.IssueResult> issueForCourse(
            @RequestBody CourseIssueRequest body, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssueResult result = service.issueForCourse(name(a), ClientIp.of(request),
                body.courseId(), body.sessionId(), body.semester(), Boolean.TRUE.equals(body.regenerate()));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    public record CourseIssueRequest(Long courseId, Long sessionId, String semester, Boolean regenerate) {}

    @PostMapping("/course/student/issue")
    public ResponseEntity<StudentSignupService.IssuedCode> issueForCourseStudent(
            @RequestBody CourseStudentIssueRequest body, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssuedCode result = service.issueForCourseStudent(name(a), ClientIp.of(request),
                body.courseId(), body.sessionId(), body.semester(), body.studentId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    public record CourseStudentIssueRequest(Long courseId, Long sessionId, String semester, Long studentId) {}

    @GetMapping("/status")
    public StudentSignupService.Status status(@RequestParam Long programmeId, @RequestParam Long levelId, Authentication a) {
        return service.status(name(a), programmeId, levelId);
    }

    @PostMapping("/issue")
    public ResponseEntity<StudentSignupService.IssueResult> issue(@RequestBody IssueRequest body, Authentication a, HttpServletRequest request) {
        StudentSignupService.IssueResult result = service.issue(
                name(a), ClientIp.of(request), body.programmeId(), body.levelId(), Boolean.TRUE.equals(body.regenerate()));
        // The codes are shown once, so nothing may keep a copy of this reply.
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be signed in.");
        }
        return authentication.getName();
    }
}