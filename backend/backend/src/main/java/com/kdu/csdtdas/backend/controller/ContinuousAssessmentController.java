package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.dto.CaDTOs;
import com.kdu.csdtdas.backend.service.ContinuousAssessmentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class ContinuousAssessmentController {

    private final ContinuousAssessmentService service;

    public ContinuousAssessmentController(ContinuousAssessmentService service) {
        this.service = service;
    }

    @GetMapping("/ca/courses")
    public List<CaDTOs.CourseInfo> courses(@RequestParam Long sessionId, @RequestParam String semester, Authentication a) {
        return service.courses(name(a), sessionId, semester);
    }

    @GetMapping("/ca/sheet")
    public CaDTOs.Sheet sheet(@RequestParam Long courseId, @RequestParam Long sessionId, @RequestParam String semester, Authentication a) {
        return service.sheet(name(a), courseId, sessionId, semester);
    }

    @PostMapping("/ca/items")
    public ResponseEntity<CaDTOs.ItemRow> create(@RequestBody CaDTOs.ItemRequest body, Authentication a) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createItem(name(a), body));
    }

    @PutMapping("/ca/items/{id}")
    public CaDTOs.ItemRow update(@PathVariable Long id, @RequestBody CaDTOs.ItemUpdate body, Authentication a) {
        return service.updateItem(name(a), id, body);
    }

    @DeleteMapping("/ca/items/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Authentication a) {
        service.deleteItem(name(a), id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/ca/items/{id}/scores")
    public ResponseEntity<Void> saveScores(@PathVariable Long id, @RequestBody List<CaDTOs.ScoreEntry> body, Authentication a) {
        service.saveScores(name(a), id, body);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/ca/aggregate")
    public List<CaDTOs.FinalScoreRow> aggregate(@RequestBody CaDTOs.AggregateRequest body, Authentication a) {
        return service.aggregate(name(a), body);
    }

    @PostMapping("/ca/reopen")
    public ResponseEntity<Void> reopen(@RequestBody CaDTOs.AggregateRequest body, Authentication a) {
        service.reopen(name(a), body);
        return ResponseEntity.noContent().build();
    }


    @PostMapping(value = "/ca/items/{id}/brief", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<String> uploadBrief(@PathVariable Long id, @RequestParam("file") MultipartFile file, Authentication a) {
        return ResponseEntity.ok(service.uploadAssignmentBrief(name(a), id, file));
    }

    @GetMapping("/ca/items/{id}/brief")
    public ResponseEntity<ByteArrayResource> staffBrief(@PathVariable Long id, Authentication a) {
        return briefResponse(service.assignmentBriefForStaff(name(a), id));
    }

    @GetMapping("/academic-sessions/ca/items/{id}/brief")
    public ResponseEntity<ByteArrayResource> studentBrief(@PathVariable Long id, Authentication a) {
        return briefResponse(service.assignmentBriefForStudent(name(a), id));
    }

    private ResponseEntity<ByteArrayResource> briefResponse(com.kdu.csdtdas.backend.entity.CaItem item) {
        String safeName = item.getAssignmentFileName().replaceAll("[^a-zA-Z0-9._-]", "_");
        MediaType type = item.getAssignmentContentType() != null && item.getAssignmentContentType().equalsIgnoreCase("application/pdf")
                ? MediaType.APPLICATION_PDF : MediaType.APPLICATION_OCTET_STREAM;
        return ResponseEntity.ok().contentType(type)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + safeName + "\"")
                .contentLength(item.getAssignmentFileData().length)
                .body(new ByteArrayResource(item.getAssignmentFileData()));
    }

    @PostMapping(value = "/ca/items/{id}/submissions", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CaDTOs.SubmissionReceipt> submit(@PathVariable Long id,
            @RequestParam("file") MultipartFile file, Authentication a) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(name(a), id, file));
    }

    @GetMapping("/ca/items/{id}/submissions")
    public List<CaDTOs.SubmissionRow> submissions(@PathVariable Long id, Authentication a) {
        return service.submissions(name(a), id);
    }

    @PutMapping("/ca/submissions/{id}/grade")
    public ResponseEntity<Void> grade(@PathVariable Long id, @RequestBody CaDTOs.GradeRequest body, Authentication a) {
        service.grade(name(a), id, body);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/ca/submissions/{id}/file")
    public ResponseEntity<ByteArrayResource> submissionFile(@PathVariable Long id, Authentication a) {
        var sub = service.submissionFile(name(a), id);
        String safeName = sub.getFileName().replaceAll("[^a-zA-Z0-9._-]", "_");
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + safeName + "\"")
                .contentLength(sub.getFileData().length)
                .body(new ByteArrayResource(sub.getFileData()));
    }

    // Students: kept under /academic-sessions, a path students are already allowed to read.
    // The student comes from the sign-in, never from the request.
    @GetMapping("/academic-sessions/ca/mine")
    public CaDTOs.Mine mine(@RequestParam Long sessionId, @RequestParam String semester, Authentication a) {
        return service.mine(name(a), sessionId, semester);
    }

    @GetMapping("/academic-sessions/ca/presentations/mine")
    public CaDTOs.Mine myPresentations(@RequestParam Long sessionId, @RequestParam String semester, Authentication a) {
        return service.minePresentations(name(a), sessionId, semester);
    }

    private String name(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("You must be signed in.");
        }
        return authentication.getName();
    }
}