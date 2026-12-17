package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.dto.BulkRegistrationRequest;
import com.kdu.csdtdas.backend.dto.BulkRegistrationResult;
import com.kdu.csdtdas.backend.dto.CourseRegistrationRequest;
import com.kdu.csdtdas.backend.dto.CourseRegistrationResponse;
import com.kdu.csdtdas.backend.dto.CourseResponse;
import com.kdu.csdtdas.backend.entity.Course;
import com.kdu.csdtdas.backend.entity.CourseRegistration;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.CourseRegistrationRepository;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import com.kdu.csdtdas.backend.service.UserService;
import com.kdu.csdtdas.backend.mapper.CourseMapper;
import com.kdu.csdtdas.backend.mapper.CourseRegistrationMapper;
import com.kdu.csdtdas.backend.service.CourseRegistrationService;
import com.kdu.csdtdas.backend.service.ResultCalculationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/course-registrations")
public class CourseRegistrationController {

    private final CourseRegistrationService courseRegistrationService;
    private final CourseRegistrationMapper courseRegistrationMapper;
    private final ResultCalculationService resultCalculationService;
    private final CourseMapper courseMapper;
    private final UserService userService;
    private final StudentRepository studentRepository;
    private final CourseAllocationRepository courseAllocationRepository;
    private final CourseRegistrationRepository courseRegistrationRepository;
    private final AdviserAssignmentRepository adviserAssignmentRepository;

    public CourseRegistrationController(
            CourseRegistrationService courseRegistrationService,
            CourseRegistrationMapper courseRegistrationMapper,
            ResultCalculationService resultCalculationService,
            CourseMapper courseMapper,
            UserService userService,
            StudentRepository studentRepository,
            CourseAllocationRepository courseAllocationRepository,
            CourseRegistrationRepository courseRegistrationRepository,
            AdviserAssignmentRepository adviserAssignmentRepository
    ) {
        this.courseRegistrationService = courseRegistrationService;
        this.courseRegistrationMapper = courseRegistrationMapper;
        this.resultCalculationService = resultCalculationService;
        this.courseMapper = courseMapper;
        this.userService = userService;
        this.studentRepository = studentRepository;
        this.courseAllocationRepository = courseAllocationRepository;
        this.courseRegistrationRepository = courseRegistrationRepository;
        this.adviserAssignmentRepository = adviserAssignmentRepository;
    }

    @PostMapping
    public ResponseEntity<CourseRegistrationResponse> registerCourse(
            @RequestBody CourseRegistrationRequest request,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), request.getStudentId());

        CourseRegistration registration =
                courseRegistrationService.registerCourse(
                        request.getStudentId(),
                        request.getCourseId(),
                        request.getAcademicSessionId(),
                        request.getSemester()
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(courseRegistrationMapper.toResponse(registration));
    }

    public record QuickCourseRequest(String code, String title, Integer creditUnit, String semester) {}

    @PostMapping("/student/{studentId}/quick-course")
    public ResponseEntity<CourseResponse> createCourseForStudent(
            @PathVariable Long studentId, @RequestBody QuickCourseRequest request,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), studentId);
        Course course = courseRegistrationService.createCourseForStudent(
                studentId, request.code(), request.title(), request.creditUnit(), request.semester()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(courseMapper.toResponse(course));
    }

    @GetMapping("/student/{studentId}")
    public ResponseEntity<List<CourseRegistrationResponse>> getStudentRegistrations(
            @PathVariable Long studentId,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), studentId);

        List<CourseRegistrationResponse> registrations =
                courseRegistrationService
                        .getStudentRegistrations(studentId)
                        .stream()
                        .map(courseRegistrationMapper::toResponse)
                        .collect(Collectors.toList());

        return ResponseEntity.ok(registrations);
    }

    @GetMapping("/student/{studentId}/session/{academicSessionId}")
    public ResponseEntity<List<CourseRegistrationResponse>> getStudentRegistrationsForSession(
            @PathVariable Long studentId,
            @PathVariable Long academicSessionId,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), studentId);

        List<CourseRegistrationResponse> registrations =
                courseRegistrationService
                        .getStudentRegistrationsForSession(
                                studentId,
                                academicSessionId
                        )
                        .stream()
                        .map(courseRegistrationMapper::toResponse)
                        .collect(Collectors.toList());

        return ResponseEntity.ok(registrations);
    }

    @PutMapping("/{id}/cancel")
    public ResponseEntity<Void> cancelRegistration(
            @PathVariable Long id,
            Authentication authentication
    ) {
        User actor = currentUser(authentication);
        CourseRegistration registration = courseRegistrationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Registration not found."));
        assertStudentAccess(actor, registration.getStudent().getId());

        courseRegistrationService.cancelRegistration(id);

        return ResponseEntity.noContent().build();
    }

    @GetMapping("/course/{courseId}/session/{academicSessionId}/semester/{semester}")
    public ResponseEntity<List<CourseRegistrationResponse>> getRegistrationsForCourse(
            @PathVariable Long courseId,
            @PathVariable Long academicSessionId,
            @PathVariable String semester,
            Authentication authentication
    ) {
        assertCourseAccess(currentUser(authentication), courseId, academicSessionId, semester);
        List<CourseRegistrationResponse> registrations =
                courseRegistrationService
                        .getRegistrationsForCourse(courseId, academicSessionId, semester)
                        .stream()
                        .map(courseRegistrationMapper::toResponse)
                        .collect(Collectors.toList());

        return ResponseEntity.ok(registrations);
    }

    /** Lecturer activation is course-scoped: it registers the active cohort for this one offering only. */
    @PostMapping("/course/{courseId}/session/{academicSessionId}/semester/{semester}/lecturer-activate")
    public ResponseEntity<Integer> lecturerActivateCohort(
            @PathVariable Long courseId,
            @PathVariable Long academicSessionId,
            @PathVariable String semester,
            Authentication authentication
    ) {
        User actor = currentUser(authentication);
        assertLecturerOwnsCourse(actor, courseId, academicSessionId, semester);
        int activated = courseRegistrationService.registerAllMatching(courseId, academicSessionId, semester);
        return ResponseEntity.ok(activated);
    }

    private void assertLecturerOwnsCourse(User user, Long courseId, Long sessionId, String semester) {
        boolean lecturer = user.getRoles().stream()
                .anyMatch(role -> Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER").contains(role));
        boolean assigned = lecturer && courseAllocationRepository.findByLecturerId(user.getId()).stream().anyMatch(a ->
                a.getCourse().getId().equals(courseId)
                        && a.getAcademicSession().getId().equals(sessionId)
                        && a.getSemester().equalsIgnoreCase(semester)
                        && (a.getStatus() == null || !"INACTIVE".equalsIgnoreCase(a.getStatus())));
        if (!assigned) throw new AccessDeniedException("You may activate students only for a course allocated to you.");
    }

    @PostMapping("/course/{courseId}/session/{academicSessionId}/semester/{semester}/register-all")
    public ResponseEntity<Integer> registerAllMatching(
            @PathVariable Long courseId,
            @PathVariable Long academicSessionId,
            @PathVariable String semester,
            Authentication authentication
    ) {
        requireHodAdmin(currentUser(authentication));
        int count = courseRegistrationService.registerAllMatching(
                courseId, academicSessionId, semester
        );
        return ResponseEntity.ok(count);
    }

    @GetMapping("/student/{studentId}/outstanding-courses")
    public ResponseEntity<List<CourseResponse>> getOutstandingCourses(
            @PathVariable Long studentId,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), studentId);
        List<Course> outstanding = resultCalculationService.getOutstandingCourses(studentId);

        List<CourseResponse> response = outstanding.stream()
                .map(courseMapper::toResponse)
                .collect(Collectors.toList());

        return ResponseEntity.ok(response);
    }

    @PostMapping("/bulk")
    public ResponseEntity<BulkRegistrationResult> registerMultiple(
            @RequestBody BulkRegistrationRequest request,
            Authentication authentication
    ) {
        assertStudentAccess(currentUser(authentication), request.getStudentId());
        BulkRegistrationResult result = courseRegistrationService.registerMultiple(
                request.getStudentId(),
                request.getAcademicSessionId(),
                request.getSemester(),
                request.getCourseIds()
        );

        return ResponseEntity.ok(result);
    }

    @GetMapping("/status/programme/{programmeId}/level/{levelId}/session/{academicSessionId}/semester/{semester}")
    public ResponseEntity<List<com.kdu.csdtdas.backend.dto.RegistrationStatusRecord>> getRegistrationStatus(
            @PathVariable Long programmeId, @PathVariable Long levelId,
            @PathVariable Long academicSessionId, @PathVariable String semester,
            Authentication authentication
    ) {
        assertProgrammeLevelAccess(currentUser(authentication), programmeId, levelId, academicSessionId);
        return ResponseEntity.ok(courseRegistrationService.getRegistrationStatus(
                programmeId, levelId, academicSessionId, semester
        ));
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

    private void requireHodAdmin(User user) {
        if (!user.getRoles().contains("HOD") && !user.getRoles().contains("ADMIN")) {
            throw new AccessDeniedException("Only the HOD or Admin may perform this operation.");
        }
    }

    private void assertStudentAccess(User user, Long studentId) {
        var roles = user.getRoles();
        if (roles.contains("HOD") || roles.contains("ADMIN")) return;
        if (roles.contains("STUDENT")) {
            if (user.getStudent() != null && user.getStudent().getId().equals(studentId)) return;
            throw new AccessDeniedException("You may access only your own registration.");
        }
        if (roles.contains("LEVEL_ADVISER")) {
            Student student = studentRepository.findById(studentId)
                    .orElseThrow(() -> new IllegalArgumentException("Student not found."));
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
            if (assigned) return;
        }
        throw new AccessDeniedException("This student is outside your authorised programme and level.");
    }

    private void assertCourseAccess(User user, Long courseId, Long sessionId, String semester) {
        if (user.getRoles().contains("HOD") || user.getRoles().contains("ADMIN")) return;
        boolean assigned = user.getRoles().stream()
                .anyMatch(role -> Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER").contains(role))
                && courseAllocationRepository.findByLecturerId(user.getId()).stream().anyMatch(a ->
                        a.getCourse().getId().equals(courseId)
                                && a.getAcademicSession().getId().equals(sessionId)
                                && a.getSemester().equalsIgnoreCase(semester)
                                && (a.getStatus() == null || !"INACTIVE".equalsIgnoreCase(a.getStatus())));
        if (!assigned) throw new AccessDeniedException("You may view registrations only for courses allocated to you.");
    }

    private void assertProgrammeLevelAccess(User user, Long programmeId, Long levelId, Long academicSessionId) {
        if (user.getRoles().contains("HOD") || user.getRoles().contains("ADMIN")) return;
        if (user.getRoles().contains("LECTURER") || user.getRoles().contains("ADJUNCT")) {
            boolean teachesGroup = courseAllocationRepository.findByLecturerId(user.getId()).stream()
                    .filter(a -> a.getAcademicSession().getId().equals(academicSessionId))
                    .anyMatch(a -> a.getCourse().getLevel().getId().equals(levelId)
                            && a.getCourse().getProgrammes().stream().anyMatch(p -> p.getId().equals(programmeId)));
            if (teachesGroup) return;
        }
        if (!user.getRoles().contains("LEVEL_ADVISER")) {
            throw new AccessDeniedException("Only the HOD, Admin, assigned Level Adviser or allocated lecturer may view this registration status.");
        }
        var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
        boolean assigned = assignments.stream().anyMatch(a ->
                a.getProgramme().getId().equals(programmeId)
                        && a.getLevel() != null && a.getLevel().getId().equals(levelId));
        if (!assigned && assignments.isEmpty()) {
            assigned = user.getProgramme() != null && user.getLevel() != null
                    && user.getProgramme().getId().equals(programmeId)
                    && user.getLevel().getId().equals(levelId);
        }
        if (!assigned) throw new AccessDeniedException("This programme and level are outside your adviser assignments.");
    }

}