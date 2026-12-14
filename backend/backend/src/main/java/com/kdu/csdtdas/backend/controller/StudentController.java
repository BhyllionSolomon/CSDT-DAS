package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.dto.StudentRequest;
import com.kdu.csdtdas.backend.dto.StudentResponse;
import com.kdu.csdtdas.backend.dto.StudentSessionRecord;
import com.kdu.csdtdas.backend.entity.AcademicSession;
import com.kdu.csdtdas.backend.entity.CourseAllocation;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.StaffProfileRepository;
import com.kdu.csdtdas.backend.service.UserService;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.AccessDeniedException;
import com.kdu.csdtdas.backend.mapper.StudentMapper;
import com.kdu.csdtdas.backend.repository.AcademicSessionRepository;
import com.kdu.csdtdas.backend.service.StudentLevelHistoryService;
import com.kdu.csdtdas.backend.service.StudentLevelProgressionService;
import com.kdu.csdtdas.backend.service.StudentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/students")
public class StudentController {

    private final StudentService studentService;
    private final StudentMapper studentMapper;
    private final StudentLevelProgressionService progressionService;
    private final StudentLevelHistoryService studentLevelHistoryService;
    private final AcademicSessionRepository academicSessionRepository;
    private final UserService userService;
    private final AdviserAssignmentRepository adviserAssignmentRepository;
    private final CourseAllocationRepository courseAllocationRepository;
    private final StaffProfileRepository staffProfileRepository;

    public StudentController(
            StudentService studentService,
            StudentMapper studentMapper,
            StudentLevelProgressionService progressionService,
            StudentLevelHistoryService studentLevelHistoryService,
            AcademicSessionRepository academicSessionRepository,
            UserService userService,
            AdviserAssignmentRepository adviserAssignmentRepository,
            StaffProfileRepository staffProfileRepository,
            CourseAllocationRepository courseAllocationRepository
    ) {
        this.studentService = studentService;
        this.studentMapper = studentMapper;
        this.progressionService = progressionService;
        this.studentLevelHistoryService = studentLevelHistoryService;
        this.academicSessionRepository = academicSessionRepository;
        this.userService = userService;
        this.adviserAssignmentRepository = adviserAssignmentRepository;
        this.staffProfileRepository = staffProfileRepository;
        this.courseAllocationRepository = courseAllocationRepository;
    }

    @PostMapping
    public ResponseEntity<StudentResponse> createStudent(
            @RequestBody StudentRequest request
    ) {

        Student student = studentService.createStudent(
                request.getMatricNumber(),
                request.getFullName(),
                request.getPhoneNumber(),
                request.getDepartmentId(),
                request.getProgrammeId(),
                request.getLevelId(),
                request.getAcademicSessionId()
        );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(studentMapper.toResponse(student));
    }

    @GetMapping("/{id}")
    public ResponseEntity<StudentResponse> getStudent(
            @PathVariable Long id,
            Authentication authentication
    ) {

        Student student = studentService.getStudent(id);
        authorizeStudentAccess(currentUser(authentication), student);

        return ResponseEntity.ok(studentMapper.toResponse(student));
    }

    @GetMapping("/matric/{matricNumber}")
    public ResponseEntity<StudentResponse> getStudentByMatricNumber(
            @PathVariable String matricNumber,
            Authentication authentication
    ) {

        Student student = studentService.getStudentByMatricNumber(matricNumber);
        authorizeStaffStudentAccess(currentUser(authentication), student);

        return ResponseEntity.ok(studentMapper.toResponse(student));
    }

    @GetMapping
    public ResponseEntity<List<StudentResponse>> getAllStudents(Authentication authentication) {
        User actor = currentUser(authentication);
        boolean coordinator = isCoordinator(actor);
        if (!canViewStudentDirectory(actor, coordinator)) {
            throw new AccessDeniedException("You do not have permission to view the student directory.");
        }
        List<CourseAllocation> lecturerAllocations =
                actor.getRoles().contains("LECTURER") || actor.getRoles().contains("ADJUNCT")
                        ? courseAllocationRepository.findByLecturerId(actor.getId()) : List.of();
        List<Student> visible = studentService.getAllStudents().stream()
                .filter(student -> canViewStudent(actor, student, coordinator, lecturerAllocations))
                .toList();
        List<StudentResponse> students = visible.stream()
                .map(studentMapper::toResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(students);
    }

    @PutMapping("/{id}/level/{levelId}")
    public ResponseEntity<StudentResponse> updateStudentLevel(
            @PathVariable Long id,
            @PathVariable Long levelId
    ) {

        Student student = studentService.updateStudentLevel(id, levelId);

        return ResponseEntity.ok(
                studentMapper.toResponse(student)
        );
    }

    @PutMapping("/{id}/programme/{programmeId}")
    public ResponseEntity<StudentResponse> updateStudentProgramme(
            @PathVariable Long id,
            @PathVariable Long programmeId
    ) {

        Student student = studentService.updateStudentProgramme(id, programmeId);

        return ResponseEntity.ok(
                studentMapper.toResponse(student)
        );
    }

    @PutMapping("/{id}/admission-session/{academicSessionId}")
    public ResponseEntity<StudentResponse> setAdmissionSession(
            @PathVariable Long id,
            @PathVariable Long academicSessionId
    ) {

        Student student = studentService.setAdmissionSession(id, academicSessionId);

        return ResponseEntity.ok(
                studentMapper.toResponse(student)
        );
    }

    @PostMapping("/advance-levels/session/{currentSessionId}")
    public ResponseEntity<Integer> advanceAllLevels(
            @PathVariable Long currentSessionId
    ) {

        AcademicSession currentSession =
                academicSessionRepository.findById(currentSessionId)
                        .orElseThrow(() ->
                                new IllegalArgumentException("Session not found.")
                        );

        int advanced = progressionService.advanceAllStudents(currentSession);

        return ResponseEntity.ok(advanced);
    }

    @PostMapping("/advance-one-level/session/{newSessionId}")
    public ResponseEntity<Integer> advanceAllStudentsByOneLevel(
            @PathVariable Long newSessionId
    ) {

        AcademicSession newSession =
                academicSessionRepository.findById(newSessionId)
                        .orElseThrow(() ->
                                new IllegalArgumentException("Session not found.")
                        );

        int advanced = progressionService.advanceAllStudentsByOneLevel(newSession);

        return ResponseEntity.ok(advanced);
    }

    @PostMapping("/history/backfill")
    public ResponseEntity<Integer> backfillHistory() {
        return ResponseEntity.ok(studentLevelHistoryService.backfillFromCurrentState());
    }

    @GetMapping("/session/{academicSessionId}/history")
    public ResponseEntity<List<StudentSessionRecord>> getStudentsForSession(
            @PathVariable Long academicSessionId,
            Authentication authentication
    ) {
        User actor = currentUser(authentication);
        boolean coordinator = isCoordinator(actor);
        if (!canViewStudentDirectory(actor, coordinator)) {
            throw new AccessDeniedException("You do not have permission to view session student records.");
        }
        return ResponseEntity.ok(studentLevelHistoryService.getForSession(academicSessionId).stream()
                .filter(row -> canViewStudentRecord(actor, row.getProgrammeCode(), row.getLevelCode(), coordinator))
                .toList());
    }

    private User currentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || authentication.getName() == null || "anonymousUser".equals(authentication.getName())) {
            throw new AccessDeniedException("Authentication is required.");
        }
        User user = userService.getByUsername(authentication.getName());
        if (!Boolean.TRUE.equals(user.getActive())) throw new AccessDeniedException("Account is inactive.");
        return user;
    }

    private boolean isCoordinator(User user) {
        return staffProfileRepository.findByUserId(user.getId())
                .map(profile -> profile.isProjectCoordinator() || profile.isAssistantCoordinator())
                .orElse(false);
    }

    private boolean canViewStudentDirectory(User user, boolean coordinator) {
        var roles = user.getRoles();
        return roles.contains("HOD") || roles.contains("ADMIN")
                || roles.contains("LEVEL_ADVISER") || roles.contains("LECTURER")
                || roles.contains("ADJUNCT") || coordinator;
    }

    private boolean canViewStudent(User user, Student student) {
        return canViewStudent(user, student, isCoordinator(user));
    }

    private boolean canViewStudent(User user, Student student, boolean coordinator) {
        return canViewStudent(user, student, coordinator, null);
    }

    private boolean canViewStudent(
            User user, Student student, boolean coordinator, List<CourseAllocation> lecturerAllocations
    ) {
        var roles = user.getRoles();
        if (roles.contains("HOD") || roles.contains("ADMIN") || coordinator) return true;
        if (roles.contains("STUDENT")) {
            return user.getStudent() != null && user.getStudent().getId().equals(student.getId());
        }
        if (roles.contains("LECTURER") || roles.contains("ADJUNCT")) {
            List<CourseAllocation> allocations = lecturerAllocations != null
                    ? lecturerAllocations : courseAllocationRepository.findByLecturerId(user.getId());
            boolean teachesGroup = allocations.stream()
                    .anyMatch(a -> student.getProgramme() != null && student.getLevel() != null
                            && a.getCourse().getLevel().getId().equals(student.getLevel().getId())
                            && a.getCourse().getProgrammes().stream()
                            .anyMatch(p -> p.getId().equals(student.getProgramme().getId())));
            if (teachesGroup) return true;
        }
        if (roles.contains("LEVEL_ADVISER")) {
            var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
            boolean assigned = assignments.stream().anyMatch(a ->
                    student.getProgramme() != null && a.getProgramme().getId().equals(student.getProgramme().getId())
                            && student.getLevel() != null && a.getLevel() != null
                            && a.getLevel().getId().equals(student.getLevel().getId()));
            if (!assigned && assignments.isEmpty()) {
                assigned = user.getProgramme() != null && user.getLevel() != null
                        && student.getProgramme() != null && student.getLevel() != null
                        && user.getProgramme().getId().equals(student.getProgramme().getId())
                        && user.getLevel().getId().equals(student.getLevel().getId());
            }
            return assigned;
        }
        return false;
    }

    private void authorizeStudentAccess(User user, Student student) {
        if (!canViewStudent(user, student)) {
            throw new AccessDeniedException("You may view only students within your authorised scope.");
        }
    }

    private void authorizeStaffStudentAccess(User user, Student student) {
        if (!canViewStudentDirectory(user, isCoordinator(user)) || !canViewStudent(user, student)) {
            throw new AccessDeniedException("You may view only students within your authorised scope.");
        }
    }

    private boolean canViewStudentRecord(User user, String programmeCode, String levelCode) {
        return canViewStudentRecord(user, programmeCode, levelCode, isCoordinator(user));
    }

    private boolean canViewStudentRecord(User user, String programmeCode, String levelCode, boolean coordinator) {
        var roles = user.getRoles();
        if (roles.contains("HOD") || roles.contains("ADMIN") || coordinator) return true;
        if (!roles.contains("LEVEL_ADVISER")) return false;
        var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
        boolean assigned = assignments.stream().anyMatch(a ->
                a.getProgramme() != null && a.getProgramme().getCode().equalsIgnoreCase(programmeCode)
                        && (a.getLevel() == null || a.getLevel().getCode().equalsIgnoreCase(levelCode)));
        if (!assigned && assignments.isEmpty()) {
            return user.getProgramme() != null && user.getLevel() != null
                    && user.getProgramme().getCode().equalsIgnoreCase(programmeCode)
                    && user.getLevel().getCode().equalsIgnoreCase(levelCode);
        }
        return assigned;
    }

    @PostMapping("/{id}/unlink-account")
    public ResponseEntity<String> unlinkStudentAccount(
            @PathVariable Long id,
            Authentication authentication
    ) {
        User actor = currentUser(authentication);
        if (!actor.getRoles().contains("ADMIN")) {
            throw new AccessDeniedException("Only an administrator can unlink a student login.");
        }
        return ResponseEntity.ok(studentService.unlinkStudentAccount(id));
    }

    @PutMapping("/{id}/deactivate")
    public ResponseEntity<StudentResponse> deactivateStudent(
            @PathVariable Long id
    ) {

        Student student = studentService.deactivateStudent(id);

        return ResponseEntity.ok(
                studentMapper.toResponse(student)
        );
    }

    @PutMapping("/{id}/activate")
    public ResponseEntity<StudentResponse> activateStudent(
            @PathVariable Long id
    ) {

        Student student = studentService.activateStudent(id);

        return ResponseEntity.ok(
                studentMapper.toResponse(student)
        );
    }
}