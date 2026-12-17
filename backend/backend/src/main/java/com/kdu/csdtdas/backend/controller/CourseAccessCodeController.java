package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.entity.CourseAccessCode;
import com.kdu.csdtdas.backend.entity.CourseAccessConnection;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.CourseAccessCodeRepository;
import com.kdu.csdtdas.backend.repository.CourseAccessConnectionRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.service.CourseRegistrationService;
import com.kdu.csdtdas.backend.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import java.security.SecureRandom;
import java.util.Set;

@RestController
@RequestMapping("/api/course-access-codes")
public class CourseAccessCodeController {
    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private final CourseAccessCodeRepository codes;
    private final CourseAccessConnectionRepository connections;
    private final CourseAllocationRepository allocations;
    private final StudentRepository students;
    private final CourseRegistrationService registrations;
    private final UserService users;
    private final PasswordEncoder encoder;
    private final SecureRandom random = new SecureRandom();

    public CourseAccessCodeController(CourseAccessCodeRepository codes, CourseAccessConnectionRepository connections,
            CourseAllocationRepository allocations, StudentRepository students,
            CourseRegistrationService registrations, UserService users, PasswordEncoder encoder) {
        this.codes=codes; this.connections=connections; this.allocations=allocations; this.students=students;
        this.registrations=registrations; this.users=users; this.encoder=encoder;
    }

    public record CodeResponse(String code, String message) {}
    public record RedeemRequest(String code) {}
    public record RedeemResponse(String message, String courseAccess) {}
    public record ConnectionRecord(Long studentId, java.time.LocalDateTime connectedAt) {}

    @GetMapping("/course/{courseId}/session/{sessionId}/semester/{semester}/connections")
    public ResponseEntity<java.util.List<ConnectionRecord>> connections(
            @PathVariable Long courseId, @PathVariable Long sessionId, @PathVariable String semester,
            Authentication auth) {
        User actor = currentUser(auth);
        boolean allowed = actor.getRoles().stream().anyMatch(Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER")::contains)
                && allocations.findByLecturerId(actor.getId()).stream().anyMatch(a ->
                    a.getCourse().getId().equals(courseId) && a.getAcademicSession().getId().equals(sessionId)
                    && a.getSemester().equalsIgnoreCase(semester)
                    && (a.getStatus() == null || !"INACTIVE".equalsIgnoreCase(a.getStatus())));
        if (!allowed) throw new AccessDeniedException("You may view connections only for a course allocated to you.");
        var result = connections.findByCourseIdAndAcademicSessionIdAndSemester(
                courseId, sessionId, semester.toUpperCase()).stream()
                .map(c -> new ConnectionRecord(c.getStudentId(), c.getConnectedAt())).toList();
        return ResponseEntity.ok(result);
    }

    @PostMapping("/course/{courseId}/session/{sessionId}/semester/{semester}")
    public ResponseEntity<CodeResponse> issue(@PathVariable Long courseId, @PathVariable Long sessionId,
            @PathVariable String semester, Authentication auth) {
        User actor = currentUser(auth);
        boolean allowed = actor.getRoles().stream().anyMatch(Set.of("LECTURER","ADJUNCT","LEVEL_ADVISER")::contains)
                && allocations.findByLecturerId(actor.getId()).stream().anyMatch(a ->
                    a.getCourse().getId().equals(courseId) && a.getAcademicSession().getId().equals(sessionId)
                    && a.getSemester().equalsIgnoreCase(semester)
                    && (a.getStatus()==null || !"INACTIVE".equalsIgnoreCase(a.getStatus())));
        if (!allowed) throw new AccessDeniedException("You can issue a code only for a course allocated to you.");
        String code = newCode();
        CourseAccessCode record = codes.findByCourseIdAndAcademicSessionIdAndSemester(courseId,sessionId,semester.toUpperCase())
                .orElseGet(CourseAccessCode::new);
        record.setCourseId(courseId); record.setAcademicSessionId(sessionId);
        record.setSemester(semester.toUpperCase()); record.setIssuedBy(actor.getId());
        record.setCodeHash(encoder.encode(code)); record.setActive(true);
        codes.save(record);
        return ResponseEntity.ok(new CodeResponse(code, "Share this reusable code with students enrolled in this course offering. It does not activate other courses or the full application."));
    }

    @PostMapping("/redeem")
    public ResponseEntity<RedeemResponse> redeem(@RequestBody RedeemRequest request, Authentication auth) {
        User actor = currentUser(auth);
        if (!actor.getRoles().contains("STUDENT") || actor.getStudent()==null)
            throw new AccessDeniedException("Only a student account can redeem a course access code.");
        String submitted = request==null || request.code()==null ? "" : request.code().replaceAll("[^A-Za-z0-9]","").toUpperCase();
        if (submitted.isBlank()) throw new IllegalArgumentException("Enter the course access code supplied by your lecturer.");
        Student student = students.findById(actor.getStudent().getId())
                .orElseThrow(() -> new IllegalArgumentException("Student record not found."));
        CourseAccessCode match = codes.findAll().stream().filter(c -> Boolean.TRUE.equals(c.getActive()) && encoder.matches(submitted,c.getCodeHash())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("That course code is invalid or has been replaced."));
        if (!students.existsActiveStudentInCourseCohort(student.getId(),match.getCourseId(),match.getAcademicSessionId()))
            throw new AccessDeniedException("This code is not for a course assigned to your student programme, level and session.");
        if (!match.getSemester().equalsIgnoreCase(student.getLevel()==null ? "" : match.getSemester()))
            throw new AccessDeniedException("This course offering is not available to your cohort.");
        try {
            registrations.registerCourse(student.getId(),match.getCourseId(),match.getAcademicSessionId(),match.getSemester());
        } catch (IllegalArgumentException already) {
            if (already.getMessage()==null || !already.getMessage().toLowerCase().contains("already registered")) throw already;
        }
        CourseAccessConnection connection = connections
                .findByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                        student.getId(), match.getCourseId(), match.getAcademicSessionId(), match.getSemester())
                .orElseGet(CourseAccessConnection::new);
        connection.setStudentId(student.getId());
        connection.setCourseId(match.getCourseId());
        connection.setAcademicSessionId(match.getAcademicSessionId());
        connection.setSemester(match.getSemester());
        connections.save(connection);
        return ResponseEntity.ok(new RedeemResponse("You have joined the course successfully.", "COURSE_ONLY"));
    }

    private User currentUser(Authentication auth) {
        if(auth==null || !auth.isAuthenticated()) throw new AccessDeniedException("Sign in first.");
        User user=users.getByUsername(auth.getName());
        if(!Boolean.TRUE.equals(user.getActive())) throw new AccessDeniedException("Account is inactive.");
        return user;
    }
    private String newCode() {
        StringBuilder b=new StringBuilder("CRS-");
        for(int i=0;i<10;i++) b.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return b.toString();
    }
}