package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.dto.CaDTOs;
import com.kdu.csdtdas.backend.entity.AcademicSession;
import com.kdu.csdtdas.backend.entity.CaItem;
import com.kdu.csdtdas.backend.entity.CaFinalScore;
import com.kdu.csdtdas.backend.entity.CaScore;
import com.kdu.csdtdas.backend.entity.CaSubmission;
import com.kdu.csdtdas.backend.entity.Course;
import com.kdu.csdtdas.backend.entity.CourseAllocation;
import com.kdu.csdtdas.backend.entity.CourseRegistration;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.AcademicSessionRepository;
import com.kdu.csdtdas.backend.repository.CaItemRepository;
import com.kdu.csdtdas.backend.repository.CaFinalScoreRepository;
import com.kdu.csdtdas.backend.repository.CaScoreRepository;
import com.kdu.csdtdas.backend.repository.CaSubmissionRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.CourseRegistrationRepository;
import com.kdu.csdtdas.backend.repository.CourseRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class ContinuousAssessmentService {

    /** Continuous assessment is out of 30; the exam is out of 70. */
    public static final BigDecimal CAP = BigDecimal.valueOf(30);

    private static final Set<String> CATEGORIES = Set.of("PRACTICAL", "ASSIGNMENT", "PRESENTATION", "TEST");
    private static final Set<String> STAFF = Set.of("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER");

    private final CaItemRepository itemRepository;
    private final CaScoreRepository scoreRepository;
    private final CaSubmissionRepository submissionRepository;
    private final CaFinalScoreRepository finalScoreRepository;
    private final CourseRepository courseRepository;
    private final AcademicSessionRepository sessionRepository;
    private final CourseAllocationRepository allocationRepository;
    private final CourseRegistrationRepository registrationRepository;
    private final TeachingAccessService accessService;
    private final UserRepository userRepository;
    private final StudentRepository studentRepository;

    public ContinuousAssessmentService(
            CaItemRepository itemRepository,
            CaScoreRepository scoreRepository,
            CaSubmissionRepository submissionRepository,
            CaFinalScoreRepository finalScoreRepository,
            CourseRepository courseRepository,
            AcademicSessionRepository sessionRepository,
            CourseAllocationRepository allocationRepository,
            CourseRegistrationRepository registrationRepository,
            TeachingAccessService accessService,
            UserRepository userRepository,
            StudentRepository studentRepository
    ) {
        this.itemRepository = itemRepository;
        this.scoreRepository = scoreRepository;
        this.submissionRepository = submissionRepository;
        this.finalScoreRepository = finalScoreRepository;
        this.courseRepository = courseRepository;
        this.sessionRepository = sessionRepository;
        this.allocationRepository = allocationRepository;
        this.registrationRepository = registrationRepository;
        this.accessService = accessService;
        this.userRepository = userRepository;
        this.studentRepository = studentRepository;
    }

    // ------------------------------------------------------------------ staff

    @Transactional(readOnly = true)
    public List<CaDTOs.CourseInfo> courses(String username, Long sessionId, String semester) {
        User user = staff(username);
        String sem = clean(semester);
        boolean hod = isHod(user);

        Map<Long, Course> found = new LinkedHashMap<>();
        for (CourseAllocation a : allocationRepository.findByAcademicSessionIdAndSemester(sessionId, sem)) {
            if (!hod && (a.getLecturer() == null || !a.getLecturer().getId().equals(user.getId()))) continue;
            found.putIfAbsent(a.getCourse().getId(), a.getCourse());
        }

        List<CaDTOs.CourseInfo> out = new ArrayList<>();
        for (Course c : found.values()) {
            out.add(new CaDTOs.CourseInfo(c.getId(), c.getCode(), c.getTitle(),
                    roster(c.getId(), sessionId, sem).size(), allocated(c.getId(), sessionId, sem, null).doubleValue()));
        }
        out.sort(Comparator.comparing(CaDTOs.CourseInfo::code));
        return out;
    }

    @Transactional(readOnly = true)
    public CaDTOs.Sheet sheet(String username, Long courseId, Long sessionId, String semester) {
        String sem = clean(semester);
        authorize(staff(username), courseId, sessionId, sem);

        List<CaItem> items = itemRepository.findByCourseIdAndAcademicSessionIdAndSemesterOrderByIdAsc(courseId, sessionId, sem);

        Map<Long, Map<Long, BigDecimal>> byStudent = new HashMap<>();
        Map<Long, Map<Long, LocalDateTime>> recordedAtByStudent = new HashMap<>();
        Map<Long, Map<Long, String>> submissionStatusByStudent = new HashMap<>();
        Map<Long, Map<Long, LocalDateTime>> submittedAtByStudent = new HashMap<>();
        Map<Long, Integer> marked = new HashMap<>();
        for (CaScore s : scoreRepository.findForCourse(courseId, sessionId, sem)) {
            byStudent.computeIfAbsent(s.getStudent().getId(), k -> new HashMap<>()).put(s.getItem().getId(), s.getScore());
            recordedAtByStudent.computeIfAbsent(s.getStudent().getId(), k -> new HashMap<>()).put(s.getItem().getId(), s.getRecordedAt());
            marked.merge(s.getItem().getId(), 1, Integer::sum);
        }
        for (CaSubmission submission : submissionRepository.findForCourse(courseId, sessionId, sem)) {
            Long studentId = submission.getStudent().getId();
            Long itemId = submission.getItem().getId();
            String status = submission.getGradedAt() == null ? "SUBMITTED" : "GRADED";
            submissionStatusByStudent.computeIfAbsent(studentId, k -> new HashMap<>()).put(itemId, status);
            submittedAtByStudent.computeIfAbsent(studentId, k -> new HashMap<>()).put(itemId, submission.getSubmittedAt());
        }

        List<CaDTOs.ItemRow> itemRows = items.stream()
                .map(i -> new CaDTOs.ItemRow(i.getId(), i.getCategory(), i.getTitle(), i.getMaxMark().doubleValue(),
                        i.isReleased(), marked.getOrDefault(i.getId(), 0), i.getInstructions(), i.getDueAt(),
                        submissionRepository.findByItemIdOrderBySubmittedAtAsc(i.getId()).size(), i.getAssignmentFileName()))
                .toList();

        List<CaDTOs.StudentRow> rows = new ArrayList<>();
        for (Student s : roster(courseId, sessionId, sem)) {
            Map<Long, BigDecimal> mine = byStudent.getOrDefault(s.getId(), Map.of());
            Map<Long, Double> scores = new LinkedHashMap<>();
            BigDecimal total = BigDecimal.ZERO;
            for (Map.Entry<Long, BigDecimal> e : mine.entrySet()) {
                scores.put(e.getKey(), e.getValue().doubleValue());
                total = total.add(e.getValue());
            }
            BigDecimal raw = total.setScale(2, RoundingMode.HALF_UP);
            BigDecimal allocatedMarks = allocated(courseId, sessionId, sem, null);
            BigDecimal normalized = allocatedMarks.signum() == 0 ? BigDecimal.ZERO
                    : raw.multiply(CAP).divide(allocatedMarks, 2, RoundingMode.HALF_UP);
            Map<Long, LocalDateTime> recordedAt = recordedAtByStudent.getOrDefault(s.getId(), Map.of());
            Map<Long, String> submissionStatus = submissionStatusByStudent.getOrDefault(s.getId(), Map.of());
            Map<Long, LocalDateTime> submittedAt = submittedAtByStudent.getOrDefault(s.getId(), Map.of());
            rows.add(new CaDTOs.StudentRow(s.getId(), s.getMatricNumber(), s.getFullName(), scores,
                    recordedAt, submissionStatus, submittedAt, normalized.doubleValue(), raw.doubleValue()));
        }

        List<CaFinalScore> finalRecords = finalScoreRepository.findByCourseIdAndAcademicSessionIdAndSemester(courseId, sessionId, sem);
        boolean finalised = !finalRecords.isEmpty();
        LocalDateTime finalisedAt = finalRecords.stream().map(CaFinalScore::getAggregatedAt).filter(java.util.Objects::nonNull)
                .max(LocalDateTime::compareTo).orElse(null);
        return new CaDTOs.Sheet(CAP.doubleValue(), allocated(courseId, sessionId, sem, null).doubleValue(),
                itemRows, rows, finalised, finalisedAt);
    }

    public CaDTOs.ItemRow createItem(String username, CaDTOs.ItemRequest req) {
        User user = staff(username);
        String sem = clean(req.semester());
        authorize(user, req.courseId(), req.sessionId(), sem);
        ensureOpen(req.courseId(), req.sessionId(), sem);

        String category = req.category() == null ? "" : req.category().trim().toUpperCase();
        if (!CATEGORIES.contains(category)) throw bad("Choose Practical, Assignment, Class presentation or Test.");

        String title = title(req.title());
        BigDecimal max = max(req.maxMark());
        checkRoom(req.courseId(), req.sessionId(), sem, null, max);

        Course course = courseRepository.findById(req.courseId()).orElseThrow(() -> bad("Course not found."));
        AcademicSession session = sessionRepository.findById(req.sessionId()).orElseThrow(() -> bad("Academic session not found."));

        CaItem item = new CaItem();
        item.setCourse(course);
        item.setAcademicSession(session);
        item.setSemester(sem);
        item.setCategory(category);
        item.setTitle(title);
        item.setMaxMark(max);
        item.setInstructions(cleanInstructions(req.instructions()));
        if (req.dueAt() != null) item.setDueAt(validateDue(req.dueAt()));
        else if ("ASSIGNMENT".equals(category)) throw bad("Set a submission deadline date and time.");
        item.setCreatedBy(user.getUsername());
        CaItem saved = itemRepository.save(item);

        return new CaDTOs.ItemRow(saved.getId(), category, title, max.doubleValue(), false, 0,
                saved.getInstructions(), saved.getDueAt(), 0, saved.getAssignmentFileName());
    }


    public String uploadAssignmentBrief(String username, Long itemId, MultipartFile file) {
        CaItem item = item(itemId);
        authorize(staff(username), item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        if (!"ASSIGNMENT".equals(item.getCategory())) throw bad("Only assignments can have an assignment brief.");
        if (file == null || file.isEmpty() || file.getSize() > 15L * 1024 * 1024) throw bad("Choose a PDF or Word file no larger than 15 MB.");
        String name = file.getOriginalFilename() == null ? "assignment" : file.getOriginalFilename();
        String lower = name.toLowerCase();
        if (!(lower.endsWith(".pdf") || lower.endsWith(".doc") || lower.endsWith(".docx"))) throw bad("Assignment brief must be a PDF, DOC or DOCX file.");
        try {
            item.setAssignmentFileName(name);
            item.setAssignmentContentType(file.getContentType() == null ? "application/octet-stream" : file.getContentType());
            item.setAssignmentFileData(file.getBytes());
            return name;
        } catch (java.io.IOException e) { throw bad("Could not read the assignment brief."); }
    }

    @Transactional(readOnly = true)
    public CaItem assignmentBriefForStaff(String username, Long itemId) {
        CaItem item = item(itemId);
        authorize(staff(username), item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        if (item.getAssignmentFileData() == null) throw bad("No assignment brief has been attached.");
        return item;
    }

    @Transactional(readOnly = true)
    public CaItem assignmentBriefForStudent(String username, Long itemId) {
        Student student = userRepository.findByUsername(username).map(User::getStudent).orElse(null);
        if (student == null) throw bad("Your account is not linked to a student record.");
        CaItem item = item(itemId);
        boolean registered = registrationRepository.findByCourseIdAndAcademicSessionIdAndSemester(
                item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester()).stream()
                .anyMatch(r -> r.getStudent().getId().equals(student.getId()) && "REGISTERED".equalsIgnoreCase(r.getStatus()));
        if (!registered || !item.isReleased()) throw bad("This assignment is not available to your account.");
        if (item.getAssignmentFileData() == null) throw bad("No assignment brief has been attached.");
        return item;
    }

    public CaDTOs.ItemRow updateItem(String username, Long id, CaDTOs.ItemUpdate req) {
        CaItem item = item(id);
        authorize(staff(username), item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        ensureOpen(item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());

        if (req.title() != null) item.setTitle(title(req.title()));
        if (req.instructions() != null) item.setInstructions(cleanInstructions(req.instructions()));
        if (req.dueAt() != null) item.setDueAt(validateDue(req.dueAt()));

        if (req.maxMark() != null) {
            BigDecimal max = max(req.maxMark());
            checkRoom(item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester(), item.getId(), max);

            boolean someoneAbove = scoreRepository.findByItemId(id).stream().anyMatch(s -> s.getScore().compareTo(max) > 0);
            if (someoneAbove) throw bad("Some students already have more than " + max.stripTrailingZeros().toPlainString() + " here. Correct their scores first.");
            item.setMaxMark(max);
        }

        if (req.released() != null) item.setReleased(req.released());
        itemRepository.save(item);

        return new CaDTOs.ItemRow(item.getId(), item.getCategory(), item.getTitle(), item.getMaxMark().doubleValue(),
                item.isReleased(), scoreRepository.findByItemId(id).size(), item.getInstructions(), item.getDueAt(),
                submissionRepository.findByItemIdOrderBySubmittedAtAsc(id).size(), item.getAssignmentFileName());
    }

    public void deleteItem(String username, Long id) {
        CaItem item = item(id);
        authorize(staff(username), item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        ensureOpen(item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        scoreRepository.deleteByItemId(id);
        submissionRepository.deleteByItemId(id);
        itemRepository.delete(item);
    }

    /** Saves one column of the grid. An empty score clears that student's mark. */
    public void saveScores(String username, Long itemId, List<CaDTOs.ScoreEntry> entries) {
        User user = staff(username);
        CaItem item = item(itemId);
        Long courseId = item.getCourse().getId();
        authorize(user, courseId, item.getAcademicSession().getId(), item.getSemester());
        ensureOpen(courseId, item.getAcademicSession().getId(), item.getSemester());

        if (entries == null || entries.isEmpty()) return;

        Map<Long, Student> onRoster = roster(courseId, item.getAcademicSession().getId(), item.getSemester()).stream()
                .collect(Collectors.toMap(Student::getId, s -> s));
        Map<Long, CaScore> current = scoreRepository.findByItemId(itemId).stream()
                .collect(Collectors.toMap(s -> s.getStudent().getId(), s -> s));

        Set<Long> seen = new HashSet<>();
        for (CaDTOs.ScoreEntry e : entries) {
            Student student = onRoster.get(e.studentId());
            if (student == null) throw bad("This student is not in the course cohort.");
            boolean registered = registrationRepository.findByCourseIdAndAcademicSessionIdAndSemester(
                    courseId, item.getAcademicSession().getId(), item.getSemester()).stream()
                    .anyMatch(r -> r.getStudent().getId().equals(student.getId()) && "REGISTERED".equalsIgnoreCase(r.getStatus()));
            if (!registered && !"PRESENTATION".equalsIgnoreCase(item.getCategory()))
                throw bad("Students must register for the course before receiving marks for this assessment type.");
            if (!seen.add(student.getId())) throw bad("A student appears twice in this list.");

            CaScore existing = current.get(student.getId());

            if (e.score() == null) {
                if (existing != null) scoreRepository.delete(existing);
                continue;
            }

            BigDecimal value = e.score().setScale(2, RoundingMode.HALF_UP);
            if (value.signum() < 0) throw bad("A score cannot be negative.");
            if (value.compareTo(item.getMaxMark()) > 0) {
                throw bad(student.getFullName() + " has " + value.stripTrailingZeros().toPlainString()
                        + ", but " + item.getTitle() + " is out of " + item.getMaxMark().stripTrailingZeros().toPlainString() + ".");
            }

            CaScore s = existing != null ? existing : new CaScore();
            s.setItem(item);
            s.setStudent(student);
            s.setScore(value);
            s.setRecordedBy(user.getUsername());
            s.setRecordedAt(LocalDateTime.now(ZoneId.of("Africa/Lagos")));
            scoreRepository.save(s);
        }
    }

    public List<CaDTOs.FinalScoreRow> aggregate(String username, CaDTOs.AggregateRequest request) {
        User lecturer = staff(username);
        String sem = clean(request.semester());
        authorize(lecturer, request.courseId(), request.sessionId(), sem);
        ensureOpen(request.courseId(), request.sessionId(), sem);
        BigDecimal rawAvailable = allocated(request.courseId(), request.sessionId(), sem, null);
        if (rawAvailable.signum() <= 0) throw bad("Create at least one CA activity before aggregation.");
        Course course = courseRepository.findById(request.courseId()).orElseThrow(() -> bad("Course not found."));
        AcademicSession session = sessionRepository.findById(request.sessionId()).orElseThrow(() -> bad("Academic session not found."));
        Map<Long, BigDecimal> rawByStudent = new HashMap<>();
        for (CaScore score : scoreRepository.findForCourse(request.courseId(), request.sessionId(), sem)) {
            rawByStudent.merge(score.getStudent().getId(), score.getScore(), BigDecimal::add);
        }
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Africa/Lagos"));
        List<CaDTOs.FinalScoreRow> rows = new ArrayList<>();
        for (Student student : roster(request.courseId(), request.sessionId(), sem)) {
            BigDecimal raw = rawByStudent.getOrDefault(student.getId(), BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal finalMark = raw.multiply(CAP).divide(rawAvailable, 2, RoundingMode.HALF_UP)
                    .min(CAP).max(BigDecimal.ZERO);
            CaFinalScore record = finalScoreRepository.findByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                    student.getId(), course.getId(), session.getId(), sem).orElseGet(CaFinalScore::new);
            record.setStudent(student); record.setCourse(course); record.setAcademicSession(session);
            record.setSemester(sem); record.setRawTotal(raw); record.setFinalScore(finalMark);
            record.setAggregatedBy(lecturer.getUsername()); record.setAggregatedAt(now);
            finalScoreRepository.save(record);
            rows.add(new CaDTOs.FinalScoreRow(student.getId(), student.getMatricNumber(),
                    student.getFullName(), raw.doubleValue(), finalMark.doubleValue()));
        }
        return rows;
    }

    /** Reopens a finalised CA for authorised corrections without deleting assessment marks. */
    public void reopen(String username, CaDTOs.AggregateRequest request) {
        User lecturer = staff(username);
        String sem = clean(request.semester());
        authorize(lecturer, request.courseId(), request.sessionId(), sem);
        if (!finalScoreRepository.existsByCourseIdAndAcademicSessionIdAndSemester(
                request.courseId(), request.sessionId(), sem)) {
            throw bad("This CA has not been finalised.");
        }
        finalScoreRepository.deleteByCourseIdAndAcademicSessionIdAndSemester(
                request.courseId(), request.sessionId(), sem);
    }

    // --------------------------------------------------------- student uploads / lecturer marking

    public CaDTOs.SubmissionReceipt submit(String username, Long itemId, MultipartFile file) {
        Student student = userRepository.findByUsername(username).map(User::getStudent).orElse(null);
        if (student == null) throw bad("Your account is not linked to a student record.");
        CaItem item = item(itemId);
        boolean registered = registrationRepository.findByCourseIdAndAcademicSessionIdAndSemester(
                item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester()).stream()
                .anyMatch(r -> r.getStudent().getId().equals(student.getId()) && "REGISTERED".equalsIgnoreCase(r.getStatus()));
        if (!registered) throw bad("You are not registered for this course.");
        if (!item.isReleased()) throw bad("This assessment is not open to students yet.");
        if (item.getDueAt() != null && LocalDateTime.now(ZoneId.of("Africa/Lagos")).isAfter(item.getDueAt()))
            throw bad("The submission deadline has passed. Late submissions are closed.");
        if (file == null || file.isEmpty() || file.getSize() > 20L * 1024 * 1024)
            throw bad("Choose a file no larger than 20 MB.");
        String fileName = file.getOriginalFilename() == null ? "submission" : file.getOriginalFilename();
        String lower = fileName.toLowerCase();
        if (!(lower.endsWith(".pdf") || lower.endsWith(".doc") || lower.endsWith(".docx")
                || lower.endsWith(".ppt") || lower.endsWith(".pptx") || lower.endsWith(".xls")
                || lower.endsWith(".xlsx") || lower.endsWith(".zip") || lower.endsWith(".jpg")
                || lower.endsWith(".jpeg") || lower.endsWith(".png")))
            throw bad("Upload PDF, Word, PowerPoint, Excel, ZIP or image files only.");
        try {
            CaSubmission sub = submissionRepository.findByItemIdAndStudentId(itemId, student.getId()).orElseGet(CaSubmission::new);
            sub.setItem(item);
            sub.setStudent(student);
            sub.setFileName(fileName);
            sub.setContentType(file.getContentType() == null ? "application/octet-stream" : file.getContentType());
            sub.setFileData(file.getBytes());
            sub.setSubmittedAt(LocalDateTime.now(ZoneId.of("Africa/Lagos")));
            sub.setFeedback(null);
            sub.setGradedAt(null);
            sub.setGradedBy(null);
            CaSubmission saved = submissionRepository.save(sub);
            return new CaDTOs.SubmissionReceipt(saved.getId(), saved.getFileName(), saved.getSubmittedAt(),
                    "SUBMITTED", null, null);
        } catch (java.io.IOException ex) {
            throw bad("Could not read the uploaded file.");
        }
    }

    @Transactional(readOnly = true)
    public List<CaDTOs.SubmissionRow> submissions(String username, Long itemId) {
        CaItem item = item(itemId);
        authorize(staff(username), item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        Map<Long, CaSubmission> submitted = submissionRepository.findByItemIdOrderBySubmittedAtAsc(itemId).stream()
                .collect(Collectors.toMap(s -> s.getStudent().getId(), s -> s));
        Map<Long, CaScore> marks = scoreRepository.findByItemId(itemId).stream()
                .collect(Collectors.toMap(s -> s.getStudent().getId(), s -> s));
        return roster(item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester()).stream().map(student -> {
            CaSubmission sub = submitted.get(student.getId());
            CaScore mark = marks.get(student.getId());
            return new CaDTOs.SubmissionRow(sub == null ? null : sub.getId(), student.getId(),
                    student.getMatricNumber(), student.getFullName(), sub == null ? null : sub.getFileName(),
                    sub == null ? null : sub.getSubmittedAt(), mark == null ? null : mark.getScore().doubleValue(),
                    sub == null ? null : sub.getFeedback(), sub == null ? null : sub.getGradedAt());
        }).toList();
    }

    public void grade(String username, Long submissionId, CaDTOs.GradeRequest request) {
        CaSubmission sub = submissionRepository.findById(submissionId)
                .orElseThrow(() -> bad("Submission not found."));
        User lecturer = staff(username);
        CaItem item = sub.getItem();
        authorize(lecturer, item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        ensureOpen(item.getCourse().getId(), item.getAcademicSession().getId(), item.getSemester());
        if (request == null || request.score() == null || request.score().signum() < 0
                || request.score().compareTo(item.getMaxMark()) > 0)
            throw bad("Enter a score between zero and " + item.getMaxMark() + ".");
        CaScore score = scoreRepository.findByItemId(item.getId()).stream()
                .filter(s -> s.getStudent().getId().equals(sub.getStudent().getId()))
                .findFirst().orElseGet(CaScore::new);
        score.setItem(item);
        score.setStudent(sub.getStudent());
        score.setScore(request.score().setScale(2, RoundingMode.HALF_UP));
        score.setRecordedBy(lecturer.getUsername());
        score.setRecordedAt(LocalDateTime.now(ZoneId.of("Africa/Lagos")));
        scoreRepository.save(score);
        sub.setFeedback(request.feedback() == null ? null : request.feedback().trim());
        sub.setGradedBy(lecturer.getUsername());
        sub.setGradedAt(LocalDateTime.now(ZoneId.of("Africa/Lagos")));
        submissionRepository.save(sub);
    }

    @Transactional(readOnly = true)
    public CaSubmission submissionFile(String username, Long submissionId) {
        CaSubmission sub = submissionRepository.findById(submissionId)
                .orElseThrow(() -> bad("Submission not found."));
        Student student = userRepository.findByUsername(username).map(User::getStudent).orElse(null);
        if (student != null) {
            if (!student.getId().equals(sub.getStudent().getId())) throw bad("You cannot access another student's submission.");
        } else {
            User lecturer = staff(username);
            authorize(lecturer, sub.getItem().getCourse().getId(),
                    sub.getItem().getAcademicSession().getId(), sub.getItem().getSemester());
        }
        return sub;
    }

    private String cleanInstructions(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.length() > 3000) throw bad("Instructions must be 3,000 characters or fewer.");
        return value.isEmpty() ? null : value;
    }

    private LocalDateTime validateDue(LocalDateTime dueAt) {
        if (dueAt != null && !dueAt.isAfter(LocalDateTime.now(ZoneId.of("Africa/Lagos"))))
            throw bad("The submission deadline must be in the future.");
        return dueAt;
    }

    // ---------------------------------------------------------------- student

    /** A student sees only their own released assessments. */
    @Transactional(readOnly = true)
    public CaDTOs.Mine mine(String username, Long sessionId, String semester) {
        Student student = userRepository.findByUsername(username).map(User::getStudent).orElse(null);
        if (student == null) throw bad("Your account is not linked to a student record.");
        String sem = clean(semester);

        Map<Long, BigDecimal> scores = new HashMap<>();
        for (CaScore s : scoreRepository.findForStudent(student.getId(), sessionId, sem)) scores.put(s.getItem().getId(), s.getScore());

        List<CaDTOs.MyCourse> courses = new ArrayList<>();
        for (CourseRegistration reg : registrationRepository.findByStudentIdAndAcademicSessionId(student.getId(), sessionId)) {
            if (!"REGISTERED".equalsIgnoreCase(reg.getStatus()) || !sem.equalsIgnoreCase(reg.getSemester())) continue;
            Course c = reg.getCourse();

            List<CaDTOs.MyItem> items = new ArrayList<>();
            BigDecimal earned = BigDecimal.ZERO;
            BigDecimal releasedMax = BigDecimal.ZERO;

            for (CaItem i : itemRepository.findByCourseIdAndAcademicSessionIdAndSemesterOrderByIdAsc(c.getId(), sessionId, sem)) {
                if (!i.isReleased()) continue;
                BigDecimal score = scores.get(i.getId());
                CaSubmission submission = submissionRepository.findByItemIdAndStudentId(i.getId(), student.getId()).orElse(null);
                String submissionStatus = submission == null ? "NOT_SUBMITTED"
                        : submission.getGradedAt() == null ? "SUBMITTED" : "GRADED";
                items.add(new CaDTOs.MyItem(i.getId(), i.getCategory(), i.getTitle(), i.getMaxMark().doubleValue(),
                        score == null ? null : score.doubleValue(), i.getInstructions(), i.getDueAt(), i.getAssignmentFileName(), submissionStatus,
                        submission == null ? null : submission.getFileName(), submission == null ? null : submission.getSubmittedAt(),
                        submission == null ? null : submission.getFeedback()));
                releasedMax = releasedMax.add(i.getMaxMark());
                if (score != null) earned = earned.add(score);
            }
            BigDecimal normalizedEarned = releasedMax.signum() == 0 ? BigDecimal.ZERO
                    : earned.multiply(CAP).divide(releasedMax, 2, RoundingMode.HALF_UP);
            CaFinalScore finalRecord = finalScoreRepository.findByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                    student.getId(), c.getId(), sessionId, sem).orElse(null);
            courses.add(new CaDTOs.MyCourse(c.getId(), c.getCode(), c.getTitle(), items,
                    normalizedEarned.doubleValue(), releasedMax.doubleValue(), finalRecord != null,
                    finalRecord == null ? null : finalRecord.getFinalScore().doubleValue(),
                    finalRecord == null ? null : finalRecord.getAggregatedAt()));
        }
        courses.sort(Comparator.comparing(CaDTOs.MyCourse::code));
        return new CaDTOs.Mine(CAP.doubleValue(), courses);
    }

    /** Students can view only released class-presentation marks for their own course cohort.
     * This read-only view does not require Level Adviser activation or course registration.
     */
    @Transactional(readOnly = true)
    public CaDTOs.Mine minePresentations(String username, Long sessionId, String semester) {
        Student student = userRepository.findByUsername(username).map(User::getStudent).orElse(null);
        if (student == null) throw bad("Your account is not linked to a student record.");
        String sem = clean(semester);
        List<CaDTOs.MyCourse> courses = new ArrayList<>();
        List<Course> cohortCourses = courseRepository.findCatalogueForProgrammeLevelSemester(
                student.getProgramme().getId(), student.getDepartment().getId(),
                student.getLevel().getLevelNumber(), sem);
        for (Course course : cohortCourses) {
            boolean inCohort = roster(course.getId(), sessionId, sem).stream()
                    .anyMatch(s -> s.getId().equals(student.getId()));
            if (!inCohort) continue;
            List<CaDTOs.MyItem> items = new ArrayList<>();
            BigDecimal earned = BigDecimal.ZERO;
            BigDecimal available = BigDecimal.ZERO;
            for (CaItem item : itemRepository.findByCourseIdAndAcademicSessionIdAndSemesterOrderByIdAsc(
                    course.getId(), sessionId, sem)) {
                if (!"PRESENTATION".equalsIgnoreCase(item.getCategory()) || !item.isReleased()) continue;
                CaScore score = scoreRepository.findByItemId(item.getId()).stream()
                        .filter(mark -> mark.getStudent().getId().equals(student.getId())).findFirst().orElse(null);
                items.add(new CaDTOs.MyItem(item.getId(), item.getCategory(), item.getTitle(),
                        item.getMaxMark().doubleValue(), score == null ? null : score.getScore().doubleValue(),
                        item.getInstructions(), item.getDueAt(), item.getAssignmentFileName(),
                        "NOT_SUBMITTED", null, null, null));
                available = available.add(item.getMaxMark());
                if (score != null) earned = earned.add(score.getScore());
            }
            if (!items.isEmpty()) {
                courses.add(new CaDTOs.MyCourse(course.getId(), course.getCode(), course.getTitle(), items,
                        earned.doubleValue(), available.doubleValue(), false, null, null));
            }
        }
        courses.sort(Comparator.comparing(CaDTOs.MyCourse::code));
        return new CaDTOs.Mine(CAP.doubleValue(), courses);
    }

    private void ensureOpen(Long courseId, Long sessionId, String semester) {
        if (finalScoreRepository.existsByCourseIdAndAcademicSessionIdAndSemester(courseId, sessionId, semester)) {
            throw bad("This CA has been finalised. Reopen it before making further changes.");
        }
    }

    // ---------------------------------------------------------------- helpers

    /** Marks already given out to assessments in this course and semester, leaving one item out. */
    private BigDecimal allocated(Long courseId, Long sessionId, String sem, Long exceptItemId) {
        return itemRepository.findByCourseIdAndAcademicSessionIdAndSemesterOrderByIdAsc(courseId, sessionId, sem).stream()
                .filter(i -> exceptItemId == null || !i.getId().equals(exceptItemId))
                .map(CaItem::getMaxMark)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void checkRoom(Long courseId, Long sessionId, String sem, Long exceptItemId, BigDecimal max) {
        // Activity marks are raw marks. The final course total is normalised to 30.
    }

    private BigDecimal max(BigDecimal v) {
        if (v == null || v.signum() <= 0) throw bad("Enter the maximum mark, greater than zero.");
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private String title(String raw) {
        String t = raw == null ? "" : raw.trim();
        if (t.isEmpty() || t.length() > 80) throw bad("Give the assessment a title of up to 80 characters.");
        return t;
    }

    private List<Student> roster(Long courseId, Long sessionId, String sem) {
        Map<Long, Student> students = new LinkedHashMap<>();

        // Keep every officially registered student on the course roster.
        registrationRepository.findByCourseIdAndAcademicSessionIdAndSemester(courseId, sessionId, sem).stream()
                .filter(r -> "REGISTERED".equalsIgnoreCase(r.getStatus()))
                .map(CourseRegistration::getStudent)
                .forEach(s -> students.putIfAbsent(s.getId(), s));

        // Also include active students in the course's level/programmes so lecturers
        // can grade in-class presentations before students complete course registration.
        Course course = courseRepository.findById(courseId).orElse(null);
        if (course != null && course.getProgrammes() != null && !course.getProgrammes().isEmpty()) {
            List<Long> programmeIds = course.getProgrammes().stream().map(p -> p.getId()).toList();
            studentRepository.findActiveCourseCohort(
                    course.getDepartment().getId(), course.getLevel().getId(), sessionId, programmeIds
            ).forEach(s -> students.putIfAbsent(s.getId(), s));
        }

        return students.values().stream()
                .sorted(Comparator.comparing(Student::getMatricNumber))
                .toList();
    }

    private CaItem item(Long id) {
        return itemRepository.findById(id).orElseThrow(() -> bad("Assessment not found."));
    }

    private void authorize(User user, Long courseId, Long sessionId, String sem) {
        if (!accessService.canTeach(user, courseId, sessionId, sem)) {
            throw bad("You are not assigned to teach this course for this session and semester.");
        }
    }

    private String clean(String semester) {
        String s = semester == null ? "" : semester.trim().toUpperCase();
        if (!s.equals("FIRST") && !s.equals("SECOND")) throw bad("Semester must be FIRST or SECOND.");
        return s;
    }

    private boolean isHod(User user) {
        return user.getRoles().contains("HOD") || user.getRoles().contains("ADMIN");
    }

    private User staff(String username) {
        User user = userRepository.findByUsername(username).orElseThrow(() -> bad("User not found."));
        if (user.getRoles().stream().noneMatch(STAFF::contains)) throw bad("You do not have permission to do this.");
        return user;
    }

    private IllegalArgumentException bad(String message) {
        return new IllegalArgumentException(message);
    }
}