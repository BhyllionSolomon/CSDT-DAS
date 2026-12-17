package com.kdu.csdtdas.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kdu.csdtdas.backend.dto.CourseResultDTO;
import com.kdu.csdtdas.backend.dto.SemesterResultDTO;
import com.kdu.csdtdas.backend.entity.AcademicSession;
import com.kdu.csdtdas.backend.entity.Course;
import com.kdu.csdtdas.backend.entity.DirectEntryProfile;
import com.kdu.csdtdas.backend.entity.ExtraUnitGrant;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.AcademicSessionRepository;
import com.kdu.csdtdas.backend.repository.CourseRegistrationRepository;
import com.kdu.csdtdas.backend.repository.CourseCatalogueImportRepository;
import com.kdu.csdtdas.backend.repository.CourseRepository;
import com.kdu.csdtdas.backend.repository.RegistrationClearanceRepository;
import com.kdu.csdtdas.backend.repository.DirectEntryProfileRepository;
import com.kdu.csdtdas.backend.repository.ExtraUnitGrantRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class RegistrationRulesService {

    public record CourseOption(Long id, String code, String title, int unit, String status, String level, boolean active) {}

    public record Options(
            Long studentId, String fullName, String programme, String level,
            Long sessionId, String sessionName, String semester,
            int requiredUnits, int approvedExtra, boolean directEntry, Integer entryLevel,
            List<CourseOption> carryOvers, List<CourseOption> offered, List<CourseOption> backlog,
            List<Long> registeredIds, boolean invoiceActivated, String notice
    ) {}

    public record Checked(int totalUnits, int requiredUnits) {}

    private record Plan(List<Course> carry, List<Course> offered, List<Course> backlog, DirectEntryProfile directEntry) {}

    private final StudentRepository studentRepository;
    private final CourseRepository courseRepository;
    private final CourseCatalogueImportRepository catalogueImportRepository;
    private final ObjectMapper objectMapper;
    private final AcademicSessionRepository sessionRepository;
    private final CourseRegistrationRepository registrationRepository;
    private final DirectEntryProfileRepository directRepository;
    private final ExtraUnitGrantRepository grantRepository;
    private final ResultCalculationService calculationService;
    private final SemesterUnitLimitService unitLimitService;
    private final UserRepository userRepository;
    private final RegistrationClearanceRepository clearanceRepository;
    private final AdviserAssignmentRepository adviserAssignmentRepository;

    public RegistrationRulesService(
            StudentRepository studentRepository,
            CourseRepository courseRepository,
            CourseCatalogueImportRepository catalogueImportRepository,
            ObjectMapper objectMapper,
            AcademicSessionRepository sessionRepository,
            CourseRegistrationRepository registrationRepository,
            DirectEntryProfileRepository directRepository,
            ExtraUnitGrantRepository grantRepository,
            ResultCalculationService calculationService,
            SemesterUnitLimitService unitLimitService,
            UserRepository userRepository,
            RegistrationClearanceRepository clearanceRepository,
            AdviserAssignmentRepository adviserAssignmentRepository
    ) {
        this.studentRepository = studentRepository;
        this.courseRepository = courseRepository;
        this.catalogueImportRepository = catalogueImportRepository;
        this.objectMapper = objectMapper;
        this.sessionRepository = sessionRepository;
        this.registrationRepository = registrationRepository;
        this.directRepository = directRepository;
        this.grantRepository = grantRepository;
        this.calculationService = calculationService;
        this.unitLimitService = unitLimitService;
        this.userRepository = userRepository;
        this.clearanceRepository = clearanceRepository;
        this.adviserAssignmentRepository = adviserAssignmentRepository;
    }

    /** A student sees only their own options; the H.O.D, admin and level advisers can see any student's. */
    public Options optionsFor(String username, Long studentId, Long sessionId, String semester) {
        User user = userRepository.findByUsername(username).orElseThrow(() -> bad("User not found."));
        Set<String> roles = user.getRoles();

        if (roles.contains("STUDENT")) {
            if (user.getStudent() == null || !user.getStudent().getId().equals(studentId)) {
                throw bad("You can only see your own course options.");
            }
        } else if (roles.contains("HOD") || roles.contains("ADMIN")) {
            // Department-wide access.
        } else if (roles.contains("LEVEL_ADVISER")) {
            Student target = studentRepository.findById(studentId)
                    .orElseThrow(() -> bad("Student not found."));
            var assignments = adviserAssignmentRepository.findActiveByUser(user.getId());
            boolean assigned = assignments.stream().anyMatch(a ->
                    target.getProgramme() != null && a.getProgramme().getId().equals(target.getProgramme().getId())
                            && target.getLevel() != null && a.getLevel() != null
                            && a.getLevel().getId().equals(target.getLevel().getId()));
            if (!assigned && assignments.isEmpty()) {
                assigned = user.getProgramme() != null && user.getLevel() != null
                        && target.getProgramme() != null && target.getLevel() != null
                        && user.getProgramme().getId().equals(target.getProgramme().getId())
                        && user.getLevel().getId().equals(target.getLevel().getId());
            }
            if (!assigned) throw bad("This student is outside your assigned programme and level.");
        } else {
            throw bad("You do not have permission to see these options.");
        }
        return options(studentId, sessionId, semester);
    }

    public Options options(Long studentId, Long sessionId, String semester) {
        Student s = studentRepository.findById(studentId).orElseThrow(() -> bad("Student not found."));
        AcademicSession session = sessionRepository.findById(sessionId).orElseThrow(() -> bad("Academic session not found."));
        String sem = clean(semester);

        syncConfirmedCatalogue(s, session, sem);

        boolean invoiceActivated = clearanceRepository.findByStudentIdAndAcademicSessionId(studentId, sessionId)
                .map(c -> "APPROVED".equalsIgnoreCase(c.getStatus())).orElse(false);
        Plan plan = plan(s, sem);
        int required = requiredUnits(s, sem);
        int extra = extraUnits(s.getId(), sessionId, sem);

        String notice = null;
        if (!"ACTIVE".equalsIgnoreCase(s.getStatus())) {
            notice = "This student is not active and cannot register courses.";
        } else if (required <= 0 && !invoiceActivated) {
            notice = "Required units are not set for this programme, level and semester. The H.O.D sets them under Courses, Set Required Units.";
        }

        return new Options(
                s.getId(), s.getFullName(), s.getProgramme().getName(), s.getLevel().getName(),
                session.getId(), session.getName(), sem, required, extra,
                plan.directEntry() != null,
                plan.directEntry() == null ? null : plan.directEntry().getEntryLevelNumber(),
                plan.carry().stream().map(this::option).toList(),
                (invoiceActivated ? catalogueCourses(s, sem) : plan.offered()).stream().map(this::option).toList(),
                plan.backlog().stream().map(this::option).toList(),
                List.copyOf(registeredIds(s.getId(), sessionId, sem)),
                invoiceActivated, notice
        );
    }

    /** Throws unless these courses are allowed for this student this semester. */
    public Checked validate(Student s, AcademicSession session, String sem, List<Long> ids) {

        if (!"ACTIVE".equalsIgnoreCase(s.getStatus())) {
            throw bad("This student is not active and cannot register courses.");
        }

        boolean invoiceActivated = clearanceRepository.findByStudentIdAndAcademicSessionId(s.getId(), session.getId())
                .map(c -> "APPROVED".equalsIgnoreCase(c.getStatus())).orElse(false);
        if (invoiceActivated) {
            if (ids == null || ids.isEmpty()) throw bad("Select at least one course to register.");
            int units = 0;
            for (Long id : ids) {
                Course course = courseRepository.findById(id).orElseThrow(() -> bad("Course not found."));
                if (!Boolean.TRUE.equals(course.getActive())) throw bad(course.getCode() + " is not active.");
                if (!sem.equalsIgnoreCase(course.getSemester())) throw bad(course.getCode() + " is not offered in this semester.");
                if (course.getDepartment() == null || s.getDepartment() == null
                        || !course.getDepartment().getId().equals(s.getDepartment().getId())) {
                    throw bad(course.getCode() + " does not belong to this department.");
                }
                if (course.getProgrammes().stream().noneMatch(p -> p.getId().equals(s.getProgramme().getId()))) {
                    throw bad(course.getCode() + " is not assigned to this student's programme.");
                }
                units += unitOf(course);
            }
            return new Checked(units, 0);
        }

        int required = requiredUnits(s, sem);
        if (required <= 0) {
            throw bad("Required units are not set for this programme, level and semester. Please contact the H.O.D.");
        }

        Plan plan = plan(s, sem);
        int extra = extraUnits(s.getId(), session.getId(), sem);
        Set<Long> registered = registeredIds(s.getId(), session.getId(), sem);

        Map<Long, Course> carry = byId(plan.carry());
        Map<Long, Course> offered = byId(plan.offered());
        Map<Long, Course> backlog = byId(plan.backlog());

        int base = 0, extraUsed = 0;

        for (Long id : ids) {
            if (carry.containsKey(id)) {
                base += unitOf(carry.get(id));
            } else if (offered.containsKey(id)) {
                Course current = offered.get(id);
                if (!Boolean.TRUE.equals(current.getActive())) {
                    throw bad(current.getCode() + " is inactive. Ask the H.O.D. to activate it before registration.");
                }
                base += unitOf(current);
            } else if (backlog.containsKey(id)) {
                if (extra <= 0) {
                    throw bad(backlog.get(id).getCode() + " is a lower-level course. Ask your Level Adviser to approve extra units first.");
                }
                extraUsed += unitOf(backlog.get(id));
            } else {
                String code = courseRepository.findById(id).map(Course::getCode).orElse("A course");
                throw bad(code + " is not available to you this semester.");
            }
        }

        List<String> missing = carry.values().stream()
                .filter(c -> !ids.contains(c.getId()) && !registered.contains(c.getId()))
                .map(Course::getCode).toList();
        if (!missing.isEmpty()) {
            throw bad("Courses you failed in the " + sem.toLowerCase() + " semester must be registered first: " + String.join(", ", missing));
        }

        List<String> missingRequired = offered.values().stream()
                .filter(c -> !"E".equalsIgnoreCase(c.getStatus()))
                .filter(c -> !ids.contains(c.getId()) && !registered.contains(c.getId()))
                .map(Course::getCode).toList();
        if (!missingRequired.isEmpty()) {
            throw bad("Select all compulsory/required courses before adding electives: " + String.join(", ", missingRequired));
        }
        if (base < required) {
            throw bad("Your compulsory/current-level courses total " + base + " unit(s), but at least " + required
                    + " are required. Select additional courses.");
        }
        if (base > required + 3) {
            throw bad("You selected " + base + " current-level units. The maximum, including electives, is " + (required + 3) + " units.");
        }
        if (extraUsed > extra) {
            throw bad("You chose " + extraUsed + " extra unit(s) but only " + extra + " are approved.");
        }

        return new Checked(base + extraUsed, required);
    }

    // ---------------------------------------------------------------- helpers

    private Plan plan(Student s, String sem) {

        List<Course> carry = calculationService.getOutstandingCourses(s.getId()).stream()
                .filter(c -> c.getSemester() != null && c.getSemester().equalsIgnoreCase(sem))
                .toList();
        Set<Long> carryIds = carry.stream().map(Course::getId).collect(Collectors.toSet());

        List<Course> all = catalogueCourses(s, sem);

        List<Course> offered = all.stream()
                .filter(c -> c.getLevel().getLevelNumber() != null
                        && c.getLevel().getLevelNumber().equals(s.getLevel().getLevelNumber())
                        && !carryIds.contains(c.getId()))
                .toList();

        DirectEntryProfile direct = directRepository.findByStudentId(s.getId()).orElse(null);
        List<Course> backlog = List.of();

        if (direct != null) {
            Set<String> passed = passedCodes(s.getId());
            backlog = all.stream()
                    .filter(c -> c.getLevel().getLevelNumber() != null && c.getLevel().getLevelNumber() < direct.getEntryLevelNumber())
                    .filter(c -> !passed.contains(c.getCode()) && !carryIds.contains(c.getId()))
                    .toList();
        }

        return new Plan(carry, offered, backlog, direct);
    }


    /**
     * Read the official catalogue for this student's exact programme, department,
     * level and semester. Both ordinary and invoice-activated registration use
     * this same catalogue source so their course lists cannot diverge.
     */
    private List<Course> catalogueCourses(Student student, String semester) {
        return courseRepository.findCatalogueForProgrammeLevelSemester(
                student.getProgramme().getId(),
                student.getDepartment().getId(),
                student.getLevel().getLevelNumber(),
                semester
        );
    }

    /**
     * The confirmed departmental catalogue is the source of truth for the active
     * session. Older catalogue imports were stored as JSON only, so reconcile the
     * selected student's programme/level rows into the registration course tables
     * before building the options. This operation is idempotent and preserves
     * existing course IDs and inactive flags.
     */
    private void syncConfirmedCatalogue(Student student, AcademicSession session, String semester) {
        List<CourseCatalogueImportRepository.CatalogueView> imports =
                catalogueImportRepository.findConfirmedCatalogueForSessionSemester(session.getName(), semester);
        if (imports.isEmpty()) return;

        try {
            List<Course> changed = new java.util.ArrayList<>();
            Set<String> processedCodes = new HashSet<>();
            // The departmental catalogue may arrive in multiple confirmed documents.
            // Imports are newest first, so the newest matching row wins without
            // discarding programme/level rows from earlier documents.
            for (CourseCatalogueImportRepository.CatalogueView imported : imports) {
                List<Map<String, Object>> rows = objectMapper.readValue(
                        imported.getRowsJson(), new TypeReference<List<Map<String, Object>>>() {});
                for (Map<String, Object> row : rows) {
                String programmeCode = String.valueOf(row.getOrDefault("programme", "")).trim();
                String levelText = String.valueOf(row.getOrDefault("level", "")).trim();
                if (!student.getProgramme().getCode().equalsIgnoreCase(programmeCode)
                        || !String.valueOf(student.getLevel().getLevelNumber()).equals(levelText)) continue;

                String code = String.valueOf(row.getOrDefault("courseCode", "")).trim().toUpperCase();
                String title = String.valueOf(row.getOrDefault("courseTitle", "")).trim();
                String status = String.valueOf(row.getOrDefault("status", "C")).trim().toUpperCase();
                int units = Integer.parseInt(String.valueOf(row.get("creditUnits")));
                if (code.isBlank() || title.isBlank() || units < 1 || !Set.of("C", "R", "E").contains(status)) {
                    throw bad("The confirmed catalogue contains an invalid row for " + programmeCode + " " + levelText + " level.");
                }

                if (!processedCodes.add(code)) continue;
                String legacyCode = code.startsWith("KDU-") ? code.replaceFirst("^KDU-", "KDU") : code;
                Course course = courseRepository.findByCode(code)
                        .or(() -> courseRepository.findByCode(legacyCode))
                        .orElseGet(Course::new);
                if (course.getId() != null) {
                    // Keep the existing course identity/registrations while normalising legacy KDU codes.
                    if (!code.equals(course.getCode())) course.setCode(code);
                    boolean wrongDepartment = course.getDepartment() == null
                            || !course.getDepartment().getId().equals(student.getDepartment().getId());
                    boolean wrongLevel = course.getLevel() == null
                            || !student.getLevel().getLevelNumber().equals(course.getLevel().getLevelNumber());
                    boolean wrongSemester = course.getSemester() == null
                            || !course.getSemester().equalsIgnoreCase(semester);
                    if (wrongDepartment || wrongLevel || wrongSemester) {
                        throw bad("Catalogue course " + code + " conflicts with an existing course record. The record was not overwritten.");
                    }
                } else {
                    course.setCode(code);
                    course.setDepartment(student.getDepartment());
                    course.setLevel(student.getLevel());
                    course.setSemester(semester);
                    course.setActive(true);
                }
                course.setTitle(title);
                course.setCreditUnit(units);
                course.setStatus(status);
                course.getProgrammes().add(student.getProgramme());
                changed.add(course);
                }
            }
            if (!changed.isEmpty()) courseRepository.saveAll(changed);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw bad("The confirmed course catalogue could not be synchronised with registration: " + e.getMessage());
        }
    }

    private Set<String> passedCodes(Long studentId) {
        Set<String> passed = new HashSet<>();
        try {
            for (SemesterResultDTO h : calculationService.calculateFullAcademicHistory(studentId)) {
                for (CourseResultDTO c : h.courses()) {
                    if (c.score() != null && c.score().compareTo(BigDecimal.valueOf(40)) >= 0) passed.add(c.courseCode());
                }
            }
        } catch (RuntimeException ignored) {
            // no approved results yet
        }
        return passed;
    }

    private int requiredUnits(Student s, String sem) {
        try {
            return unitLimitService.getRequiredUnits(s.getProgramme().getId(), s.getLevel().getId(), sem);
        } catch (RuntimeException e) {
            return 0;
        }
    }

    private int extraUnits(Long studentId, Long sessionId, String sem) {
        return grantRepository.findByStudentIdAndAcademicSessionIdAndSemester(studentId, sessionId, sem)
                .map(ExtraUnitGrant::getUnits).orElse(0);
    }

    private Set<Long> registeredIds(Long studentId, Long sessionId, String sem) {
        return registrationRepository.findByStudentIdAndAcademicSessionId(studentId, sessionId).stream()
                .filter(r -> "REGISTERED".equalsIgnoreCase(r.getStatus()) && sem.equalsIgnoreCase(r.getSemester()))
                .map(r -> r.getCourse().getId())
                .collect(Collectors.toSet());
    }

    private Map<Long, Course> byId(List<Course> courses) {
        Map<Long, Course> map = new LinkedHashMap<>();
        courses.forEach(c -> map.put(c.getId(), c));
        return map;
    }

    private CourseOption option(Course c) {
        return new CourseOption(c.getId(), c.getCode(), c.getTitle(), unitOf(c), c.getStatus(), c.getLevel().getName(), Boolean.TRUE.equals(c.getActive()));
    }

    private int unitOf(Course c) {
        return c.getCreditUnit() == null ? 0 : c.getCreditUnit();
    }

    private String clean(String semester) {
        String s = semester == null ? "" : semester.trim().toUpperCase();
        if (!s.equals("FIRST") && !s.equals("SECOND")) throw bad("Semester must be FIRST or SECOND.");
        return s;
    }

    private IllegalArgumentException bad(String message) {
        return new IllegalArgumentException(message);
    }
}