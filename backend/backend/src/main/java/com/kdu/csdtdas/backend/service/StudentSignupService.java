package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.dto.LoginResponse;
import com.kdu.csdtdas.backend.entity.AdviserAssignment;
import com.kdu.csdtdas.backend.entity.PendingSignup;
import com.kdu.csdtdas.backend.entity.CourseAllocation;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.StudentActivationCode;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.LevelRepository;
import com.kdu.csdtdas.backend.repository.PendingSignupRepository;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.StudentActivationCodeRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.util.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Student sign-up accepts either the Level Adviser full-application code or the separate supervisor-issued FYP account-creation code.
 * The code is tied to the official matriculation record and creates the student login immediately.
 */
@Service
public class StudentSignupService {

    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 8;
    private static final int PENDING_MINUTES = 15;
    private static final int MAX_VERIFY_ATTEMPTS = 5;
    private static final int MAX_CODE_FAILS = 5;
    private static final int LOCK_MINUTES = 15;
    private static final int MAX_SENDS = 3;
    private static final int RESEND_SECONDS = 60;

    private static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9._-]{3,40}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private static final String WRONG_CODE =
            "The matric number or activation code is not correct. Ask your Level Adviser, assigned course lecturer or the H.O.D. for your activation code.";
    private static final String BAD_EMAIL_CODE = "That code is incorrect or has expired. Go back and request a new one.";

    public record Started(boolean verificationRequired, String maskedEmail, String message) {}

    public record IssuedCode(String matricNumber, String fullName, String code) {}

    public record IssueResult(int issued, int alreadyHadCode, int hasAccount, List<IssuedCode> codes) {}

    public record Status(int students, int withAccount, int withUnusedCode, int withoutCode) {}

    private final StudentRepository studentRepository;
    private final CourseAllocationRepository courseAllocationRepository;
    private final TeachingAccessService teachingAccessService;
    private final UserRepository userRepository;
    private final StudentActivationCodeRepository codeRepository;
    private final PendingSignupRepository pendingRepository;
    private final AdviserAssignmentRepository adviserAssignments;
    private final LevelRepository levelRepository;
    private final ProjectSupervisionRepository supervisionRepository;
    private final RegistrationClearanceService clearanceService;
    private final PasswordEncoder passwordEncoder;
    private final MailService mail;
    private final JwtUtil jwtUtil;
    private final SecurityAuditService audit;
    private final SecureRandom random = new SecureRandom();
    private final byte[] key;

    public StudentSignupService(
            StudentRepository studentRepository,
            CourseAllocationRepository courseAllocationRepository,
            TeachingAccessService teachingAccessService,
            UserRepository userRepository,
            StudentActivationCodeRepository codeRepository,
            PendingSignupRepository pendingRepository,
            AdviserAssignmentRepository adviserAssignments,
            LevelRepository levelRepository,
            ProjectSupervisionRepository supervisionRepository,
            RegistrationClearanceService clearanceService,
            PasswordEncoder passwordEncoder,
            MailService mail,
            JwtUtil jwtUtil,
            SecurityAuditService audit,
            @Value("${app.verification.secret:${jwt.secret:}}") String secret
    ) {
        this.studentRepository = studentRepository;
        this.courseAllocationRepository = courseAllocationRepository;
        this.teachingAccessService = teachingAccessService;
        this.userRepository = userRepository;
        this.codeRepository = codeRepository;
        this.pendingRepository = pendingRepository;
        this.adviserAssignments = adviserAssignments;
        this.levelRepository = levelRepository;
        this.supervisionRepository = supervisionRepository;
        this.clearanceService = clearanceService;
        this.passwordEncoder = passwordEncoder;
        this.mail = mail;
        this.jwtUtil = jwtUtil;
        this.audit = audit;
        this.key = secret.getBytes(StandardCharsets.UTF_8);
    }

    // ============================================================ the student's side

    /**
     * One-step FYP registration: the Level Adviser code proves the matric number.
     * The official student record is attached in both directions so supervisor
     * messaging can resolve the student's login immediately.
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public LoginResponse register(String idNumber, String username, String password,
                                  String activationCode, String email, String ip) {
        LocalDateTime now = LocalDateTime.now();
        String matric = clean(idNumber);
        Student student = studentRepository.findByMatricNumber(matric).orElse(null);
        if (student == null || !"ACTIVE".equalsIgnoreCase(student.getStatus())) throw bad(WRONG_CODE);
        if (hasAccount(student)) throw bad("An account already exists for this matric number. Please sign in.");

        StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
        boolean legacyFypCodeMatches = code != null && code.getUsedAt() == null
                && same(hash("activation", student.getId(), normalise(activationCode)), code.getCodeHash());
        boolean fullApplicationSignup = !legacyFypCodeMatches;
        if (fullApplicationSignup) {
            clearanceService.activateForSignup(matric, activationCode);
        }
        // Codes issued by a project supervisor remain valid only while that supervisor
        // is still the student's allocated supervisor for the current project session.
        User issuer = code == null ? null : userRepository.findByUsername(code.getIssuedBy()).orElse(null);
        if (!fullApplicationSignup && code != null && !"COURSE".equalsIgnoreCase(code.getIssuedFor())
                && issuer != null && issuer.getRoles().stream().anyMatch(Set.of("LECTURER", "ADJUNCT")::contains)) {
            com.kdu.csdtdas.backend.entity.AcademicSession current = clearanceService.currentSession();
            boolean stillAllocated = current != null && supervisionRepository.findForSession(current.getId()).stream()
                    .anyMatch(p -> p.getStudent().getId().equals(student.getId())
                            && p.getSupervisor().getId().equals(issuer.getId()));
            if (!stillAllocated) throw bad("This activation code is no longer valid. Ask your currently allocated project supervisor for a new code.");
        }
        if (!fullApplicationSignup) {
            if (code.getLockedUntil() != null && code.getLockedUntil().isAfter(now)) {
                throw bad("Too many wrong codes. Please wait about 15 minutes and try again.");
            }
            if (!same(hash("activation", student.getId(), normalise(activationCode)), code.getCodeHash())) {
                int fails = code.getFailedAttempts() + 1;
                if (fails >= MAX_CODE_FAILS) {
                    code.setLockedUntil(now.plusMinutes(LOCK_MINUTES));
                    fails = 0;
                }
                code.setFailedAttempts(fails);
                codeRepository.save(code);
                audit.record(matric, "STUDENT", ip, "SIGNUP_WRONG_CODE", "wrong activation code for " + matric);
                throw bad(WRONG_CODE);
            }
        }

        String cleanUser = username == null ? "" : username.trim();
        if (!USERNAME.matcher(cleanUser).matches()) {
            throw bad("Choose a username of 3 to 40 letters, numbers, dots, dashes or underscores.");
        }
        if (userRepository.existsByUsername(cleanUser)) throw bad("That username is taken. Choose another.");

        String cleanEmail = email == null || email.isBlank() ? null : email.trim().toLowerCase();
        if (cleanEmail != null) {
            if (cleanEmail.length() > 150 || !EMAIL.matcher(cleanEmail).matches()) throw bad("Enter a valid email address or leave it blank.");
            if (userRepository.findAll().stream().anyMatch(u -> u.getEmail() != null && u.getEmail().equalsIgnoreCase(cleanEmail))) {
                throw bad("That email address is already used by another account.");
            }
        }
        checkPassword(password, cleanUser);

        User user = new User();
        user.setUsername(cleanUser);
        user.setPassword(passwordEncoder.encode(password));
        user.setFullName(student.getFullName());
        user.setEmail(cleanEmail);
        user.setRole("STUDENT");
        user.setActive(true);
        user.setStudent(student);
        userRepository.save(user);

        student.setUser(user);
        studentRepository.save(student);
        if (!fullApplicationSignup && code != null) {
            code.setFailedAttempts(0);
            code.setUsedAt(now);
            codeRepository.save(code);
        }
        pendingRepository.findByStudentId(student.getId()).ifPresent(pendingRepository::delete);

        audit.record(user.getUsername(), "STUDENT", ip, "SIGNUP_COMPLETED",
                fullApplicationSignup ? "full CSDT-DAS activation for " + matric : "FYP activation registration for " + matric);
        return new LoginResponse(jwtUtil.generateToken(user.getUsername(), "STUDENT"),
                user.getUsername(), user.getFullName(), "STUDENT");
    }

    /** Step 1: checks the activation code and details, then emails a 6-digit code. Creates nothing but a pending sign-up. */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public Started begin(String idNumber, String fullName, String email, String username, String password,
                         String activationCode, String ip) {

        LocalDateTime now = LocalDateTime.now();
        pendingRepository.deleteExpired(now);

        String matric = clean(idNumber);
        Student student = studentRepository.findByMatricNumber(matric).orElse(null);
        if (student == null || !"ACTIVE".equalsIgnoreCase(student.getStatus())) throw bad(WRONG_CODE);

        if (hasAccount(student)) {
            throw bad("An account already exists for this matric number. If you cannot sign in, use Forgot password.");
        }

        StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
        if (code == null || code.getUsedAt() != null) throw bad(WRONG_CODE);

        if (code.getLockedUntil() != null && code.getLockedUntil().isAfter(now)) {
            throw bad("Too many wrong codes. Please wait about 15 minutes and try again.");
        }

        if (!same(hash("activation", student.getId(), normalise(activationCode)), code.getCodeHash())) {
            int fails = code.getFailedAttempts() + 1;
            if (fails >= MAX_CODE_FAILS) {
                code.setLockedUntil(now.plusMinutes(LOCK_MINUTES));
                fails = 0;
            }
            code.setFailedAttempts(fails);
            codeRepository.save(code);
            audit.record(matric, "STUDENT", ip, "SIGNUP_WRONG_CODE", "wrong activation code for " + matric);
            throw bad(WRONG_CODE);
        }

        String cleanName = fullName == null ? "" : fullName.trim();
        if (cleanName.isEmpty() || cleanName.length() > 150) throw bad("Enter your full name.");

        String cleanUser = username == null ? "" : username.trim();
        if (!USERNAME.matcher(cleanUser).matches()) {
            throw bad("Choose a username of 3 to 40 letters, numbers, dots, dashes or underscores.");
        }
        if (userRepository.existsByUsername(cleanUser) || pendingRepository.existsByUsernameAndStudentIdNot(cleanUser, student.getId())) {
            throw bad("That username is taken. Choose another.");
        }

        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        if (cleanEmail.length() > 150 || !EMAIL.matcher(cleanEmail).matches()) throw bad("Enter a valid email address.");
        if (userRepository.findAll().stream().anyMatch(u -> u.getEmail() != null && u.getEmail().equalsIgnoreCase(cleanEmail))) {
            throw bad("That email address is already used by another account.");
        }

        checkPassword(password, cleanUser);

        String otp = newOtp();
        PendingSignup p = pendingRepository.findByStudentId(student.getId()).orElseGet(PendingSignup::new);
        p.setStudent(student);
        p.setUsername(cleanUser);
        p.setPasswordHash(passwordEncoder.encode(password));
        p.setFullName(cleanName);
        p.setEmail(cleanEmail);
        p.setCodeHash(hash("signup", student.getId(), otp));
        p.setAttempts(0);
        p.setSends(1);
        p.setLastSentAt(now);
        p.setExpiresAt(now.plusMinutes(PENDING_MINUTES));
        pendingRepository.save(p);

        code.setFailedAttempts(0);
        codeRepository.save(code);

        sendOtp(p, otp);
        return started(p);
    }

    /** Step 2: the emailed code is right, so the account is created and the student is signed in. */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public LoginResponse verify(String idNumber, String submitted, String ip) {

        LocalDateTime now = LocalDateTime.now();
        String matric = clean(idNumber);
        Student student = studentRepository.findByMatricNumber(matric).orElse(null);
        PendingSignup p = student == null ? null : pendingRepository.findByStudentId(student.getId()).orElse(null);

        if (p == null || p.getExpiresAt().isBefore(now)) {
            if (p != null) pendingRepository.delete(p);
            throw bad(BAD_EMAIL_CODE);
        }

        if (p.getAttempts() >= MAX_VERIFY_ATTEMPTS) {
            pendingRepository.delete(p);
            throw bad("Too many wrong attempts. Please start again.");
        }

        String candidate = submitted == null ? "" : submitted.trim();
        if (!same(hash("signup", student.getId(), candidate), p.getCodeHash())) {
            p.setAttempts(p.getAttempts() + 1);
            if (p.getAttempts() >= MAX_VERIFY_ATTEMPTS) pendingRepository.delete(p);
            else pendingRepository.save(p);
            throw bad(BAD_EMAIL_CODE);
        }

        if (hasAccount(student)) {
            pendingRepository.delete(p);
            throw bad("An account already exists for this matric number.");
        }
        if (userRepository.existsByUsername(p.getUsername())) {
            pendingRepository.delete(p);
            throw bad("That username was taken a moment ago. Please start again with another one.");
        }

        User user = new User();
        user.setUsername(p.getUsername());
        user.setPassword(p.getPasswordHash());
        user.setFullName(p.getFullName());
        user.setEmail(p.getEmail());
        user.setRole("STUDENT");
        user.setActive(true);
        user.setStudent(student);
        userRepository.save(user);
        student.setUser(user);
        studentRepository.save(student);

        codeRepository.findByStudentId(student.getId()).ifPresent(c -> {
            c.setUsedAt(now);
            codeRepository.save(c);
        });
        pendingRepository.delete(p);

        audit.record(user.getUsername(), "STUDENT", ip, "SIGNUP_COMPLETED", "account created for " + matric);
        return new LoginResponse(jwtUtil.generateToken(user.getUsername(), "STUDENT"), user.getUsername(), user.getFullName(), "STUDENT");
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public Started resend(String idNumber) {

        LocalDateTime now = LocalDateTime.now();
        Student student = studentRepository.findByMatricNumber(clean(idNumber)).orElse(null);
        PendingSignup p = student == null ? null : pendingRepository.findByStudentId(student.getId()).orElse(null);

        if (p == null || p.getExpiresAt().isBefore(now)) {
            if (p != null) pendingRepository.delete(p);
            throw bad("This sign-up has expired. Please start again.");
        }
        if (p.getSends() >= MAX_SENDS) throw bad("The code has already been sent three times. Please wait a few minutes and start again.");
        if (p.getLastSentAt() != null && p.getLastSentAt().plusSeconds(RESEND_SECONDS).isAfter(now)) {
            throw bad("Please wait a minute before asking for another code.");
        }

        String otp = newOtp();
        p.setCodeHash(hash("signup", student.getId(), otp));
        p.setAttempts(0);
        p.setSends(p.getSends() + 1);
        p.setLastSentAt(now);
        p.setExpiresAt(now.plusMinutes(PENDING_MINUTES));
        pendingRepository.save(p);

        sendOtp(p, otp);
        return started(p);
    }

    // =================================================== the department's side

    /** Makes activation codes for the students of one programme and level who have no account yet. */
    @Transactional
    public IssueResult issue(String actorUsername, String ip, Long programmeId, Long levelId, boolean regenerate) {

        User actor = requireIssuer(actorUsername, programmeId, levelId);
        LocalDateTime now = LocalDateTime.now();

        Set<Long> linked = linkedStudentIds();
        Map<Long, StudentActivationCode> existing = new HashMap<>();
        for (StudentActivationCode c : codeRepository.findAll()) existing.put(c.getStudent().getId(), c);

        int issued = 0, had = 0, accounts = 0;
        List<IssuedCode> out = new ArrayList<>();

        for (Student s : group(programmeId, levelId)) {
            if (linked.contains(s.getId())) { accounts++; continue; }

            StudentActivationCode c = existing.get(s.getId());
            if (c != null && c.getUsedAt() == null && !regenerate) { had++; continue; }

            String plain = newActivationCode();
            if (c == null) c = new StudentActivationCode();
            c.setStudent(s);
            c.setCodeHash(hash("activation", s.getId(), plain));
            c.setIssuedBy(actor.getUsername());
            c.setIssuedAt(now);
            c.setUsedAt(null);
            c.setFailedAttempts(0);
            c.setLockedUntil(null);
            codeRepository.save(c);

            out.add(new IssuedCode(s.getMatricNumber(), s.getFullName(), plain.substring(0, 4) + "-" + plain.substring(4)));
            issued++;
        }

        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(), ip, "ACTIVATION_CODES_ISSUED",
                issued + " code(s) for programme " + programmeId + ", level " + levelId);
        return new IssueResult(issued, had, accounts, out);
    }

    /** Issue one-time codes only to students allocated to the signed-in supervisor in the current session. */
    @Transactional
    public IssueResult issueForSupervisor(String actorUsername, String ip, boolean regenerate) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        if (actor.getRoles().stream().noneMatch(Set.of("LECTURER", "ADJUNCT")::contains)) {
            throw bad("Only a project supervisor can issue codes to their allocated students.");
        }
        com.kdu.csdtdas.backend.entity.AcademicSession current = clearanceService.currentSession();
        if (current == null) throw bad("There is no current academic session.");
        List<Student> allocated = supervisionRepository.findForSession(current.getId()).stream()
                .filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                .map(com.kdu.csdtdas.backend.entity.ProjectSupervision::getStudent)
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus()))
                .distinct()
                .sorted(Comparator.comparing(Student::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        Set<Long> linked = linkedStudentIds();
        int issued = 0, had = 0, accounts = 0;
        List<IssuedCode> out = new ArrayList<>();
        for (Student student : allocated) {
            if (linked.contains(student.getId())) { accounts++; continue; }
            StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
            if (code != null && code.getUsedAt() == null && !regenerate
                    && actor.getUsername().equals(code.getIssuedBy())) { had++; continue; }
            String plain = newActivationCode();
            if (code == null) code = new StudentActivationCode();
            code.setStudent(student);
            code.setCodeHash(hash("activation", student.getId(), plain));
            code.setIssuedBy(actor.getUsername());
            code.setIssuedAt(LocalDateTime.now());
            code.setUsedAt(null);
            code.setFailedAttempts(0);
            code.setLockedUntil(null);
            codeRepository.save(code);
            out.add(new IssuedCode(student.getMatricNumber(), student.getFullName(),
                    plain.substring(0, 4) + "-" + plain.substring(4)));
            issued++;
        }
        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(), ip,
                "SUPERVISOR_ACTIVATION_CODES_ISSUED", issued + " code(s) for current allocated supervisees");
        return new IssueResult(issued, had, accounts, out);
    }

    /** Issue separate FYP-module codes to existing accounts on the signed-in supervisor's allocation list. */
    @Transactional
    public IssueResult issueFypModuleCodesForSupervisor(String actorUsername, String ip, boolean regenerate) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        if (actor.getRoles().stream().noneMatch(Set.of("LECTURER", "ADJUNCT")::contains)) {
            throw bad("Only a project supervisor can issue FYP activation codes.");
        }
        var current = clearanceService.currentSession();
        if (current == null) throw bad("There is no current academic session.");
        List<Student> allocated = supervisionRepository.findForSession(current.getId()).stream()
                .filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                .map(com.kdu.csdtdas.backend.entity.ProjectSupervision::getStudent)
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus()))
                .distinct().toList();
        Set<Long> linked = linkedStudentIds();
        int issued = 0, already = 0, skipped = 0;
        List<IssuedCode> out = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        for (Student student : allocated) {
            if (student.getLevel() == null || !Integer.valueOf(400).equals(student.getLevel().getLevelNumber())) { skipped++; continue; }
            if (!linked.contains(student.getId())) { skipped++; continue; }
            if (!clearanceService.isFullActivationApproved(student.getId())) { skipped++; continue; }
            StudentActivationCode row = codeRepository.findByStudentId(student.getId()).orElse(null);
            if (row != null && (row.getUsedAt() != null || row.getFypModuleUsedAt() != null)) { already++; continue; }
            if (row != null && row.getFypModuleCodeHash() != null
                    && !regenerate && actor.getUsername().equals(row.getFypModuleIssuedBy())) { already++; continue; }
            String plain = newActivationCode();
            if (row == null) {
                row = new StudentActivationCode();
                row.setStudent(student);
                row.setCodeHash(hash("activation", student.getId(), newActivationCode()));
                row.setIssuedBy(actor.getUsername());
                row.setIssuedAt(now);
                row.setFailedAttempts(0);
            }
            row.setFypModuleCodeHash(hash("fyp-module", student.getId(), normalise(plain)));
            row.setFypModuleIssuedBy(actor.getUsername());
            row.setFypModuleIssuedAt(now);
            row.setFypModuleUsedAt(null);
            row.setFailedAttempts(0);
            row.setLockedUntil(null);
            codeRepository.save(row);
            out.add(new IssuedCode(student.getMatricNumber(), student.getFullName(),
                    plain.substring(0, 4) + "-" + plain.substring(4)));
            issued++;
        }
        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(), ip,
                "FYP_MODULE_CODES_ISSUED", issued + " FYP module code(s) issued for existing student accounts");
        return new IssueResult(issued, already, skipped, out);
    }

    /** Validate a supervisor-issued FYP module code for an already authenticated student. */
    @Transactional
    public void activateFypModuleCode(String username, String suppliedCode, String ip) {
        User user = userRepository.findByUsername(username).orElseThrow(() -> bad("User not found."));
        Student student = user.getStudent();
        if (student == null) throw bad("This account is not linked to a student record.");
        if (student.getLevel() == null || !Integer.valueOf(400).equals(student.getLevel().getLevelNumber())) {
            throw bad("FYP activation codes are currently limited to 400 Level students.");
        }
        StudentActivationCode row = codeRepository.findByStudentId(student.getId())
                .orElseThrow(() -> bad("Your project supervisor has not issued an FYP activation code yet."));
        if (row.getFypModuleUsedAt() != null || row.getUsedAt() != null) return;
        if (!clearanceService.isFullActivationApproved(student.getId())) {
            throw bad("Activate your full CSDT-DAS application with your Level Adviser code before using an FYP module code.");
        }
        LocalDateTime now = LocalDateTime.now();
        if (row.getFypModuleCodeHash() == null) throw bad("Your project supervisor has not issued an FYP activation code yet.");
        if (row.getLockedUntil() != null && row.getLockedUntil().isAfter(now)) {
            throw bad("Too many incorrect attempts. Please wait about 15 minutes and try again.");
        }
        if (!same(hash("fyp-module", student.getId(), normalise(suppliedCode)), row.getFypModuleCodeHash())) {
            int attempts = row.getFailedAttempts() + 1;
            if (attempts >= MAX_CODE_FAILS) {
                row.setLockedUntil(now.plusMinutes(LOCK_MINUTES));
                attempts = 0;
            }
            row.setFailedAttempts(attempts);
            codeRepository.save(row);
            audit.record(username, "STUDENT", ip, "FYP_MODULE_WRONG_CODE", "incorrect FYP module code for " + student.getMatricNumber());
            throw bad("That FYP activation code is incorrect. Ask your allocated project supervisor to confirm it.");
        }
        var current = clearanceService.currentSession();
        boolean allocated = current != null && supervisionRepository.findForSession(current.getId()).stream()
                .anyMatch(p -> p.getStudent().getId().equals(student.getId())
                        && p.getSupervisor().getUsername().equals(row.getFypModuleIssuedBy()));
        if (!allocated) throw bad("This code is no longer valid. Ask your currently allocated project supervisor for a new FYP activation code.");
        row.setFypModuleUsedAt(now);
        row.setFailedAttempts(0);
        codeRepository.save(row);
        audit.record(username, "STUDENT", ip, "FYP_MODULE_ACTIVATED", "FYP module activated for " + student.getMatricNumber());
    }

    /** Generate a one-time activation code for one student on the signed-in supervisor's allocation list. */
    @Transactional
    public IssuedCode issueForAssignedStudent(String actorUsername, Long supervisionId, String ip) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        com.kdu.csdtdas.backend.entity.ProjectSupervision allocation = supervisionRepository.findById(supervisionId)
                .orElseThrow(() -> bad("Project allocation not found."));
        if (!allocation.getSupervisor().getId().equals(actor.getId())) {
            throw bad("You can only activate students assigned to you.");
        }
        Student student = allocation.getStudent();
        if (!"ACTIVE".equalsIgnoreCase(student.getStatus())) throw bad("This student record is not active.");
        if (linkedStudentIds().contains(student.getId())) throw bad("This student already has an activated account.");

        String plain = newActivationCode();
        StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElseGet(StudentActivationCode::new);
        code.setStudent(student);
        code.setCodeHash(hash("activation", student.getId(), plain));
        code.setIssuedBy(actor.getUsername());
        code.setIssuedAt(LocalDateTime.now());
        code.setUsedAt(null);
        code.setFailedAttempts(0);
        code.setLockedUntil(null);
        codeRepository.save(code);

        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(), ip,
                "SUPERVISOR_CODE_ISSUED", "activation code issued for allocated student " + student.getMatricNumber());
        return new IssuedCode(student.getMatricNumber(), student.getFullName(),
                plain.substring(0, 4) + "-" + plain.substring(4));
    }

    @Transactional(readOnly = true)
    public Status statusForSupervisor(String actorUsername) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        if (actor.getRoles().stream().noneMatch(Set.of("LECTURER", "ADJUNCT")::contains)) {
            throw bad("Only a project supervisor can view their activation-code status.");
        }
        com.kdu.csdtdas.backend.entity.AcademicSession current = clearanceService.currentSession();
        if (current == null) return new Status(0, 0, 0, 0);
        List<Student> allocated = supervisionRepository.findForSession(current.getId()).stream()
                .filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                .map(com.kdu.csdtdas.backend.entity.ProjectSupervision::getStudent).distinct().toList();
        int accounts = 0, unused = 0, none = 0;
        for (Student student : allocated) {
            if (linkedStudentIds().contains(student.getId())) { accounts++; continue; }
            StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
            if (code != null && code.getUsedAt() == null && actor.getUsername().equals(code.getIssuedBy())) unused++;
            else none++;
        }
        return new Status(allocated.size(), accounts, unused, none);
    }

    /** Full application activation codes for the active cohort of a course assigned to this lecturer. */
    @Transactional(readOnly = true)
    public Status statusForCourse(String actorUsername, Long courseId, Long sessionId, String semester) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        requireCourseLecturer(actor, courseId, sessionId, semester);
        List<Student> students = courseCohort(courseId, sessionId, semester);
        Set<Long> linked = linkedStudentIds();
        int accounts = 0, unused = 0, none = 0;
        for (Student student : students) {
            if (linked.contains(student.getId())) { accounts++; continue; }
            StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
            if (code != null && code.getUsedAt() == null) unused++; else none++;
        }
        return new Status(students.size(), accounts, unused, none);
    }

    /** Issue full CSDT-DAS activation codes for the lecturer's own course cohort, never FYP-only codes. */
    @Transactional
    public IssueResult issueForCourse(String actorUsername, String ip, Long courseId, Long sessionId,
                                      String semester, boolean regenerate) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        requireCourseLecturer(actor, courseId, sessionId, semester);
        LocalDateTime now = LocalDateTime.now();
        Set<Long> linked = linkedStudentIds();
        int issued = 0, had = 0, accounts = 0;
        List<IssuedCode> out = new ArrayList<>();
        for (Student student : courseCohort(courseId, sessionId, semester)) {
            if (linked.contains(student.getId())) { accounts++; continue; }
            StudentActivationCode code = codeRepository.findByStudentId(student.getId()).orElse(null);
            if (code != null && code.getUsedAt() == null && !regenerate) { had++; continue; }
            String plain = newActivationCode();
            if (code == null) code = new StudentActivationCode();
            code.setStudent(student);
            code.setCodeHash(hash("activation", student.getId(), plain));
            code.setIssuedBy(actor.getUsername());
            code.setIssuedFor("COURSE");
            code.setIssuedAt(now);
            code.setUsedAt(null);
            code.setFailedAttempts(0);
            code.setLockedUntil(null);
            codeRepository.save(code);
            out.add(new IssuedCode(student.getMatricNumber(), student.getFullName(),
                    plain.substring(0, 4) + "-" + plain.substring(4)));
            issued++;
        }
        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(),
                ip, "LECTURER_COURSE_ACTIVATION_CODES_ISSUED",
                issued + " full activation code(s) for course " + courseId + ", session " + sessionId + ", " + semester);
        return new IssueResult(issued, had, accounts, out);
    }

    /** Issue a full CSDT-DAS code for exactly one student in the lecturer's allocated course cohort. */
    @Transactional
    public IssuedCode issueForCourseStudent(String actorUsername, String ip, Long courseId, Long sessionId,
                                            String semester, Long studentId) {
        User actor = userRepository.findByUsername(actorUsername).orElseThrow(() -> bad("User not found."));
        requireCourseLecturer(actor, courseId, sessionId, semester);
        if (studentId == null) throw bad("Choose a student to activate.");
        Student student = courseCohort(courseId, sessionId, semester).stream()
                .filter(candidate -> candidate.getId().equals(studentId))
                .findFirst().orElseThrow(() -> bad("This student is not in the selected course cohort."));
        if (!"ACTIVE".equalsIgnoreCase(student.getStatus())) throw bad("This student record is not active.");
        if (linkedStudentIds().contains(student.getId())) throw bad("This student already has a CSDT-DAS account.");
        StudentActivationCode existing = codeRepository.findByStudentId(student.getId()).orElse(null);
        if (existing != null && existing.getUsedAt() == null) {
            throw bad("An unused activation code already exists for this student. Use the Full Activation Codes page to replace it if necessary.");
        }

        String plain = newActivationCode();
        StudentActivationCode code = existing == null ? new StudentActivationCode() : existing;
        code.setStudent(student);
        code.setCodeHash(hash("activation", student.getId(), plain));
        code.setIssuedBy(actor.getUsername());
        code.setIssuedFor("COURSE");
        code.setIssuedAt(LocalDateTime.now());
        code.setUsedAt(null);
        code.setFailedAttempts(0);
        code.setLockedUntil(null);
        codeRepository.save(code);

        audit.record(actor.getUsername(), String.valueOf(actor.getRole()).toUpperCase(), ip,
                "LECTURER_STUDENT_ACTIVATION_CODE_ISSUED",
                "full activation code issued for " + student.getMatricNumber() + " in course " + courseId);
        return new IssuedCode(student.getMatricNumber(), student.getFullName(),
                plain.substring(0, 4) + "-" + plain.substring(4));
    }

    private CourseAllocation requireCourseLecturer(User actor, Long courseId, Long sessionId, String semester) {
        if (courseId == null || sessionId == null || semester == null || semester.isBlank()) {
            throw bad("Choose an allocated course, session and semester.");
        }
        if (actor.getRoles().stream().noneMatch(Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER")::contains)) {
            throw bad("Only an assigned lecturer can issue full activation codes for a course.");
        }
        String sem = semester.trim().toUpperCase();
        if (!teachingAccessService.canTeach(actor, courseId, sessionId, sem)) {
            throw bad("You are not assigned to teach this course for the selected session and semester.");
        }
        return courseAllocationRepository.findForCourse(courseId, sessionId, sem).stream()
                .filter(a -> a.getLecturer() != null && a.getLecturer().getId().equals(actor.getId()))
                .findFirst().orElseThrow(() -> bad("Your lecturer allocation for this course could not be verified."));
    }

    private List<Student> courseCohort(Long courseId, Long sessionId, String semester) {
        CourseAllocation allocation = courseAllocationRepository.findForCourse(
                courseId, sessionId, semester.trim().toUpperCase()).stream().findFirst()
                .orElseThrow(() -> bad("Course allocation was not found."));
        var course = allocation.getCourse();
        if (course.getProgrammes() == null || course.getProgrammes().isEmpty()) {
            throw bad("This course has no programme cohort linked. Ask the H.O.D to check the course setup.");
        }
        List<Long> programmeIds = course.getProgrammes().stream().map(p -> p.getId()).toList();
        return studentRepository.findActiveCourseCohort(course.getDepartment().getId(),
                course.getLevel().getId(), sessionId, programmeIds).stream()
                .sorted(Comparator.comparing(Student::getFullName, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    @Transactional(readOnly = true)
    public Status status(String actorUsername, Long programmeId, Long levelId) {

        requireIssuer(actorUsername, programmeId, levelId);

        Set<Long> linked = linkedStudentIds();
        Map<Long, StudentActivationCode> existing = new HashMap<>();
        for (StudentActivationCode c : codeRepository.findAll()) existing.put(c.getStudent().getId(), c);

        int total = 0, accounts = 0, unused = 0, none = 0;
        for (Student s : group(programmeId, levelId)) {
            total++;
            if (linked.contains(s.getId())) { accounts++; continue; }
            StudentActivationCode c = existing.get(s.getId());
            if (c != null && c.getUsedAt() == null) unused++; else none++;
        }
        return new Status(total, accounts, unused, none);
    }

    // ================================================================== helpers

    private List<Student> group(Long programmeId, Long levelId) {
        return studentRepository.findAllWithDetails().stream()
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus()))
                .filter(s -> s.getProgramme() != null && s.getProgramme().getId().equals(programmeId))
                .filter(s -> s.getLevel() != null && s.getLevel().getId().equals(levelId))
                .sorted(Comparator.comparing(Student::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private Set<Long> linkedStudentIds() {
        Set<Long> ids = new HashSet<>();
        for (User u : userRepository.findAll()) if (u.getStudent() != null) ids.add(u.getStudent().getId());
        // Include legacy records linked only from Student -> User, so supervisors never
        // issue a second activation code for a student who already has a login.
        for (Student s : studentRepository.findAllWithDetails()) if (s.getUser() != null) ids.add(s.getId());
        return ids;
    }

    private boolean hasAccount(Student student) {
        return linkedStudentIds().contains(student.getId());
    }

    /** The H.O.D and admin may issue for anyone; a Level Adviser only for their own programme and level. */
    private User requireIssuer(String username, Long programmeId, Long levelId) {
        User actor = userRepository.findByUsername(username).orElseThrow(() -> bad("User not found."));
        if (programmeId == null || levelId == null) throw bad("Choose a programme and a level.");
        com.kdu.csdtdas.backend.entity.Level selectedLevel = levelRepository.findById(levelId)
                .orElseThrow(() -> bad("Level not found."));
        if (!"400".equalsIgnoreCase(selectedLevel.getCode())) {
            throw bad("FYP activation codes are currently issued to 400 Level students only.");
        }

        Set<String> roles = actor.getRoles();
        if (roles.contains("HOD") || roles.contains("ADMIN")) return actor;

        if (!roles.contains("LEVEL_ADVISER")) {
            throw bad("Only the H.O.D, an admin or a Level Adviser can issue activation codes.");
        }
        List<AdviserAssignment> activeAssignments = adviserAssignments.findActiveByUser(actor.getId());
        boolean assignedGroup = activeAssignments.stream()
                .anyMatch(a -> a.getProgramme().getId().equals(programmeId)
                        && a.getLevel() != null && a.getLevel().getId().equals(levelId));
        // Preserve access for legacy advisers only when no assignment-history rows exist.
        if (activeAssignments.isEmpty() && actor.getProgramme() != null && actor.getLevel() != null) {
            assignedGroup = actor.getProgramme().getId().equals(programmeId)
                    && actor.getLevel().getId().equals(levelId);
        }
        if (!assignedGroup) throw bad("You can only issue codes for a programme and level assigned to you.");
        return actor;
    }

    private void sendOtp(PendingSignup p, String otp) {
        try {
            mail.send(p.getEmail(), "Your CSDT-DAS verification code",
                    "Hello " + p.getFullName().trim().split("\\s+")[0] + ",\n\n"
                            + "Your CSDT-DAS verification code is: " + otp + "\n\n"
                            + "It expires in " + PENDING_MINUTES + " minutes. If you did not try to create an account, you can ignore this email.\n");
        } catch (RuntimeException e) {
            pendingRepository.delete(p);
            throw bad("We could not send the verification email right now. Please try again in a few minutes.");
        }
    }

    private Started started(PendingSignup p) {
        String masked = mask(p.getEmail());
        return new Started(true, masked, "We sent a 6-digit code to " + masked + ". Type it below. It expires in " + PENDING_MINUTES + " minutes.");
    }

    private String mask(String email) {
        int at = email.indexOf('@');
        if (at < 2) return "***" + email.substring(Math.max(at, 0));
        return email.charAt(0) + "***" + email.substring(at);
    }

    private void checkPassword(String password, String username) {
        if (password == null || password.length() < 8 || password.length() > 100) {
            throw bad("Choose a password of at least 8 characters.");
        }
        boolean letter = password.chars().anyMatch(Character::isLetter);
        boolean digit = password.chars().anyMatch(Character::isDigit);
        if (!letter || !digit) throw bad("Your password must contain at least one letter and one number.");
        if (password.equalsIgnoreCase(username)) throw bad("Your password cannot be the same as your username.");
    }

    private String newOtp() {
        return String.format("%06d", random.nextInt(1_000_000));
    }

    private String newActivationCode() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < CODE_LENGTH; i++) sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return sb.toString();
    }

    private String clean(String value) {
        return value == null ? "" : value.trim().toUpperCase();
    }

    private String normalise(String code) {
        return code == null ? "" : code.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
    }

    private boolean same(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private String hash(String kind, Long studentId, String code) {
        if (key.length < 16) throw new IllegalStateException("The verification secret is not configured on this server.");
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] out = mac.doFinal((kind + ":" + studentId + ":" + code).getBytes(StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(out);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not process the code.", e);
        }
    }

    private IllegalArgumentException bad(String message) {
        return new IllegalArgumentException(message);
    }
}