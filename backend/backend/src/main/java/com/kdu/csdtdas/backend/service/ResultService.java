package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.AcademicSession;
import com.kdu.csdtdas.backend.entity.Course;
import com.kdu.csdtdas.backend.entity.Result;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.repository.AcademicSessionRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.entity.User;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import com.kdu.csdtdas.backend.repository.CourseRepository;
import com.kdu.csdtdas.backend.repository.ResultRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.util.GradeUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@Transactional
public class ResultService {

    private final ResultRepository resultRepository;
    private final StudentRepository studentRepository;
    private final CourseRepository courseRepository;
    private final AcademicSessionRepository academicSessionRepository;
    private final CourseAllocationRepository courseAllocationRepository;
    private final UserRepository userRepository;

    public ResultService(
            ResultRepository resultRepository,
            StudentRepository studentRepository,
            CourseRepository courseRepository,
            AcademicSessionRepository academicSessionRepository,
            CourseAllocationRepository courseAllocationRepository,
            UserRepository userRepository
    ) {
        this.resultRepository = resultRepository;
        this.studentRepository = studentRepository;
        this.courseRepository = courseRepository;
        this.academicSessionRepository = academicSessionRepository;
        this.courseAllocationRepository = courseAllocationRepository;
        this.userRepository = userRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Result createResult(
            Long studentId,
            Long courseId,
            Long academicSessionId,
            String semester,
            Double caScore,
            Double examScore
    ) {

        validateScores(caScore, examScore);

        if (semester == null || semester.isBlank()) {
            throw new IllegalArgumentException("Semester is required.");
        }

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new IllegalArgumentException("Student not found."));

        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new IllegalArgumentException("Course not found."));

        AcademicSession academicSession =
                academicSessionRepository.findById(academicSessionId)
                        .orElseThrow(() -> new IllegalArgumentException("Academic session not found."));

        String cleanSemester = semester.trim().toUpperCase();
        requireCourseAssignment(courseId, academicSessionId, cleanSemester);

        boolean exists = resultRepository
                .existsByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                        studentId, courseId, academicSessionId, cleanSemester
                );

        if (exists) {
            throw new IllegalArgumentException(
                    "A result already exists for this student, course, session and semester."
            );
        }

        Result result = new Result();
        result.setStudent(student);
        result.setCourse(course);
        result.setAcademicSession(academicSession);
        result.setSemester(cleanSemester);
        result.setCaScore(caScore);
        result.setExamScore(examScore);

        calculateGrade(result);

        result.setStatus("PENDING");

        return resultRepository.save(result);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Result updateResult(
            Long resultId,
            Double caScore,
            Double examScore
    ) {

        validateScores(caScore, examScore);

        Result result = getResult(resultId);
        requireCourseAssignment(result.getCourse().getId(), result.getAcademicSession().getId(), result.getSemester());

        result.setCaScore(caScore);
        result.setExamScore(examScore);

        calculateGrade(result);

        result.setStatus("PENDING");

        return resultRepository.save(result);
    }

    @Transactional(readOnly = true)
    public Result getResult(Long resultId) {
        Result result = resultRepository.findByIdWithDetails(resultId)
                .orElseThrow(() -> new IllegalArgumentException("Result not found."));
        requireCourseAssignment(result.getCourse().getId(),
                result.getAcademicSession().getId(), result.getSemester());
        return result;
    }

    @Transactional(readOnly = true)
    public List<Result> getStudentResults(Long studentId) {
        if (!studentRepository.existsById(studentId)) {
            throw new IllegalArgumentException("Student not found.");
        }
        return filterStudentResultsForActor(resultRepository.findByStudentIdWithDetails(studentId), studentId);
    }

    @Transactional(readOnly = true)
    public List<Result> getStudentResultsForSession(
            Long studentId,
            Long academicSessionId
    ) {
        if (!studentRepository.existsById(studentId)) {
            throw new IllegalArgumentException("Student not found.");
        }
        if (!academicSessionRepository.existsById(academicSessionId)) {
            throw new IllegalArgumentException("Academic session not found.");
        }
        return filterStudentResultsForActor(
                resultRepository.findByStudentIdAndAcademicSessionIdWithDetails(studentId, academicSessionId),
                studentId
        );
    }

    public Result approveResult(Long resultId) {
        Result result = getResult(resultId);
        result.setStatus("APPROVED");
        return resultRepository.save(result);
    }

    public Result rejectResult(Long resultId) {
        Result result = getResult(resultId);
        result.setStatus("REJECTED");
        return resultRepository.save(result);
    }

    public int approveAllPending(Long courseId, Long academicSessionId, String semester) {
        List<Result> pending = resultRepository
                .findByCourseIdAndAcademicSessionIdAndSemesterAndStatus(
                        courseId, academicSessionId, semester.trim().toUpperCase(), "PENDING"
                );
        for (Result result : pending) {
            result.setStatus("APPROVED");
        }
        resultRepository.saveAll(pending);
        return pending.size();
    }

    public int deleteAllForCourseSessionSemester(
            Long courseId,
            Long academicSessionId,
            String semester
    ) {
        List<Result> results = resultRepository
                .findByCourseIdAndAcademicSessionIdAndSemester(
                        courseId, academicSessionId, semester.trim().toUpperCase()
                );
        resultRepository.deleteAll(results);
        return results.size();
    }



    private void calculateGrade(Result result) {

        double ca = result.getCaScore() == null ? 0.0 : result.getCaScore();
        double exam = result.getExamScore() == null ? 0.0 : result.getExamScore();
        double total = ca + exam;

        result.setTotalScore(total);

        BigDecimal score = BigDecimal.valueOf(total);

        result.setGrade(GradeUtil.getLetterGrade(score));
        result.setGradePoint(GradeUtil.getGradePoint(score));
        result.setRemark(getGradeRemark(GradeUtil.getLetterGrade(score)));
    }

    private String getGradeRemark(String grade) {
        return switch (grade) {
            case "A" -> "Excellent";
            case "B" -> "Very Good";
            case "C" -> "Good";
            case "D" -> "Fair";
            case "E" -> "Pass";
            case "F" -> "Fail";
            default -> "Unknown";
        };
    }

    public ResultCsvService.CsvUploadResult bulkSave(
            Long courseId,
            Long academicSessionId,
            String semester,
            java.util.List<com.kdu.csdtdas.backend.dto.BulkResultEntry> entries
    ) {
        String cleanSemester = semester.trim().toUpperCase();
        java.util.List<String> errors = new java.util.ArrayList<>();
        int created = 0;
        int updated = 0;

        for (com.kdu.csdtdas.backend.dto.BulkResultEntry entry : entries) {

            if (entry.getStudentId() == null
                    || entry.getCaScore() == null
                    || entry.getExamScore() == null) {
                continue;
            }

            try {
                java.util.Optional<Result> existing =
                        resultRepository.findByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                                entry.getStudentId(), courseId, academicSessionId, cleanSemester
                        );

                if (existing.isPresent()) {
                    updateResult(existing.get().getId(), entry.getCaScore(), entry.getExamScore());
                    updated++;
                } else {
                    createResult(
                            entry.getStudentId(), courseId, academicSessionId, cleanSemester,
                            entry.getCaScore(), entry.getExamScore()
                    );
                    created++;
                }

            } catch (IllegalArgumentException e) {
                errors.add("Student ID " + entry.getStudentId() + ": " + e.getMessage());
            }
        }

        return new ResultCsvService.CsvUploadResult(created, updated, errors);
    }



    /**
     * Limit student-result listings to the student's own account or to courses
     * allocated to the signed-in staff member. HOD/Admin retain department-wide access.
     */
    private List<Result> filterStudentResultsForActor(List<Result> results, Long studentId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication.getName() == null || "anonymousUser".equals(authentication.getName())) {
            throw new org.springframework.security.access.AccessDeniedException("Authentication is required.");
        }

        User actor = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new org.springframework.security.access.AccessDeniedException("Account not found."));
        if (!Boolean.TRUE.equals(actor.getActive())) {
            throw new org.springframework.security.access.AccessDeniedException("Account is inactive.");
        }

        java.util.Set<String> roles = actor.getRoles().stream()
                .filter(java.util.Objects::nonNull)
                .map(String::trim).map(String::toUpperCase)
                .collect(java.util.stream.Collectors.toSet());

        if (roles.contains("ADMIN") || roles.contains("HOD")) return results;
        if (roles.contains("STUDENT")) {
            if (actor.getStudent() == null || !studentId.equals(actor.getStudent().getId())) {
                throw new org.springframework.security.access.AccessDeniedException("You may view only your own results.");
            }
            return results;
        }

        if (!(roles.contains("LECTURER") || roles.contains("ADJUNCT") || roles.contains("LEVEL_ADVISER"))) {
            throw new org.springframework.security.access.AccessDeniedException("You are not authorised to view these results.");
        }

        List<com.kdu.csdtdas.backend.entity.CourseAllocation> allocations =
                courseAllocationRepository.findByLecturerId(actor.getId());
        return results.stream().filter(result -> allocations.stream().anyMatch(allocation ->
                allocation.getCourse() != null && allocation.getAcademicSession() != null
                        && allocation.getCourse().getId().equals(result.getCourse().getId())
                        && allocation.getAcademicSession().getId().equals(result.getAcademicSession().getId())
                        && allocation.getSemester() != null
                        && allocation.getSemester().equalsIgnoreCase(result.getSemester())
                        && (allocation.getStatus() == null || !"INACTIVE".equalsIgnoreCase(allocation.getStatus()))
        )).toList();
    }

    /**
     * HOD/Admin may manage departmental results. Lecturers, adjuncts and level
     * advisers may enter or amend results only for courses allocated to them
     * in the exact session and semester. This check also covers CSV/DOCX and
     * bulk paths because they delegate to createResult/updateResult.
     */
    public void assertCourseAssignment(Long courseId, Long sessionId, String semester) {
        requireCourseAssignment(courseId, sessionId, semester);
    }

    private void requireCourseAssignment(Long courseId, Long sessionId, String semester) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication.getName() == null || "anonymousUser".equals(authentication.getName())) {
            throw new org.springframework.security.access.AccessDeniedException("Authentication is required.");
        }

        User actor = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new org.springframework.security.access.AccessDeniedException("Active staff account not found."));
        if (!Boolean.TRUE.equals(actor.getActive())) {
            throw new org.springframework.security.access.AccessDeniedException("Account is inactive.");
        }

        java.util.Set<String> roles = actor.getRoles().stream()
                .filter(java.util.Objects::nonNull)
                .map(String::trim).map(String::toUpperCase)
                .collect(java.util.stream.Collectors.toSet());

        if (roles.contains("ADMIN") || roles.contains("HOD")) return;

        boolean mayEnter = roles.contains("LECTURER") || roles.contains("ADJUNCT") || roles.contains("LEVEL_ADVISER");
        if (!mayEnter) {
            throw new org.springframework.security.access.AccessDeniedException("You are not authorised to enter results.");
        }

        boolean assigned = courseAllocationRepository.findByLecturerId(actor.getId()).stream()
                .anyMatch(allocation -> allocation.getCourse() != null
                        && allocation.getAcademicSession() != null
                        && allocation.getCourse().getId().equals(courseId)
                        && allocation.getAcademicSession().getId().equals(sessionId)
                        && allocation.getSemester() != null
                        && allocation.getSemester().equalsIgnoreCase(semester)
                        && (allocation.getStatus() == null || !"INACTIVE".equalsIgnoreCase(allocation.getStatus())));
        if (!assigned) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "You may enter or amend results only for a course allocated to you in this session and semester.");
        }
    }

    private void validateScores(Double caScore, Double examScore) {

        if (caScore == null) throw new IllegalArgumentException("CA score is required.");
        if (examScore == null) throw new IllegalArgumentException("Exam score is required.");
        if (caScore < 0) throw new IllegalArgumentException("CA score cannot be negative.");
        if (examScore < 0) throw new IllegalArgumentException("Exam score cannot be negative.");

        if (caScore > 30) {
            throw new IllegalArgumentException("CA score cannot exceed 30.");
        }

        if (examScore > 70) {
            throw new IllegalArgumentException("Exam score cannot exceed 70.");
        }

        double total = caScore + examScore;

        if (total > 100) {
            throw new IllegalArgumentException("CA score plus Exam score cannot exceed 100.");
        }

        if (isBlockedBorderlineTotal(total)) {
            throw new IllegalArgumentException(
                    "Total score of " + total + " is a blocked borderline value. "
                            + "Please review and re-enter scores that clearly place the student "
                            + "above or below this boundary."
            );
        }
    }

    private boolean isBlockedBorderlineTotal(double total) {
        int rounded = (int) Math.round(total);
        return rounded == 34 || rounded == 44 || rounded == 49
                || rounded == 59 || rounded == 69 || rounded == 79;
    }



    @Transactional(readOnly = true)
    public List<Result> getResultsForCourseSessionSemester(
            Long courseId, Long academicSessionId, String semester
    ) {
        requireCourseAssignment(courseId, academicSessionId, semester);
        return resultRepository.findByCourseIdAndAcademicSessionIdAndSemester(
                courseId, academicSessionId, semester.trim().toUpperCase()
        );
    }
}