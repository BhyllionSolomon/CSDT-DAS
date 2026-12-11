package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;

@Service
public class ProjectCoSupervisionService {
    private static final Set<String> STAFF_ROLES = Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER", "HOD", "ADMIN");
    private static final char[] ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private final SecureRandom random = new SecureRandom();
    private final UserRepository users;
    private final StudentRepository students;
    private final AcademicSessionRepository sessions;
    private final ProjectSupervisionRepository primary;
    private final ProjectCoSupervisionRepository coSupervisions;

    public ProjectCoSupervisionService(UserRepository users, StudentRepository students,
            AcademicSessionRepository sessions, ProjectSupervisionRepository primary,
            ProjectCoSupervisionRepository coSupervisions) {
        this.users = users; this.students = students; this.sessions = sessions;
        this.primary = primary; this.coSupervisions = coSupervisions;
    }

    @Transactional
    public Invitation issue(String username, String matricNumber, Long sessionId) {
        User supervisor = activeUser(username);
        requireStaff(supervisor);
        AcademicSession session = session(sessionId);
        String matric = matricNumber == null ? "" : matricNumber.trim().toUpperCase();
        if (matric.isBlank()) throw bad(HttpStatus.BAD_REQUEST, "Enter a matriculation number.");
        Student student = students.findByMatricNumber(matric)
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus()))
                .orElseThrow(() -> bad(HttpStatus.NOT_FOUND, "No active student was found for that matriculation number."));
        boolean allocated = primary.findForSession(session.getId()).stream()
                .anyMatch(p -> p.getStudent().getId().equals(student.getId()));
        if (!allocated) throw bad(HttpStatus.FORBIDDEN, "Only a student with an official primary FYP allocation in this session can be co-supervised.");
        ProjectCoSupervision row = coSupervisions.findByStudent_IdAndCoSupervisor_IdAndAcademicSession_Id(
                student.getId(), supervisor.getId(), session.getId()).orElseGet(ProjectCoSupervision::new);
        if (row.getRedeemedAt() != null) throw bad(HttpStatus.CONFLICT, "You already co-supervise this student in the selected session.");
        String code = generateCode();
        row.setStudent(student); row.setCoSupervisor(supervisor); row.setAcademicSession(session);
        row.setInvitationCodeHash(hash(code)); row.setIssuedAt(LocalDateTime.now());
        row.setExpiresAt(LocalDateTime.now().plusHours(48)); row.setFailedAttempts(0);
        coSupervisions.save(row);
        return new Invitation(student.getFullName(), student.getMatricNumber(), code, row.getExpiresAt());
    }

    @Transactional
    public Message redeem(String username, String rawCode) {
        User actor = activeUser(username);
        Student student = actor.getStudent();
        if (!actor.getRoles().contains("STUDENT") || student == null)
            throw bad(HttpStatus.FORBIDDEN, "Sign in with your existing student account to redeem this invitation.");
        String code = rawCode == null ? "" : rawCode.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        if (code.length() != 10) throw bad(HttpStatus.BAD_REQUEST, "Enter the 10-character invitation code.");
        ProjectCoSupervision invite = coSupervisions.findByInvitationCodeHashAndRedeemedAtIsNull(hash(code))
                .orElseThrow(() -> bad(HttpStatus.NOT_FOUND, "The invitation code is invalid, already used or expired."));
        if (invite.getFailedAttempts() >= 5 || invite.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw bad(HttpStatus.GONE, "The invitation code has expired. Ask the co-supervisor to issue a new one.");
        }
        if (!invite.getStudent().getId().equals(student.getId())) {
            throw bad(HttpStatus.FORBIDDEN, "This invitation was issued for a different student's account.");
        }
        invite.setRedeemedAt(LocalDateTime.now());
        coSupervisions.save(invite);
        return new Message("Co-supervision activated. You may now join meetings hosted by this co-supervisor. Your primary supervisor and existing project access are unchanged.");
    }

    @Transactional(readOnly = true)
    public List<StudentRow> mine(String username, Long sessionId) {
        User supervisor = activeUser(username); requireStaff(supervisor);
        AcademicSession session = session(sessionId);
        return coSupervisions.findByCoSupervisor_IdAndAcademicSession_IdAndRedeemedAtIsNotNullOrderByStudent_FullName(
                supervisor.getId(), session.getId()).stream().map(r -> new StudentRow(
                r.getStudent().getFullName(), r.getStudent().getMatricNumber(),
                r.getStudent().getProgramme() == null ? "" : r.getStudent().getProgramme().getName(),
                r.getAcademicSession().getId(), r.getCoSupervisor().getId())).toList();
    }

    public boolean isCoSupervised(Long studentId, Long supervisorId, Long sessionId) {
        return coSupervisions.findByStudent_IdAndCoSupervisor_IdAndAcademicSession_Id(studentId, supervisorId, sessionId)
                .filter(r -> r.getRedeemedAt() != null).isPresent();
    }

    @Transactional(readOnly = true)
    public List<SupervisorRow> mySupervisors(String username) {
        User actor = activeUser(username);
        if (!actor.getRoles().contains("STUDENT") || actor.getStudent() == null)
            throw bad(HttpStatus.FORBIDDEN, "This list is available only to a linked student account.");
        return coSupervisions.findByStudent_IdAndRedeemedAtIsNotNull(actor.getStudent().getId()).stream()
                .map(r -> new SupervisorRow(r.getCoSupervisor().getFullName(), r.getCoSupervisor().getId(),
                        r.getAcademicSession().getId(), r.getAcademicSession().getName()))
                .toList();
    }

    private User activeUser(String username) {
        return users.findByUsername(username).filter(u -> Boolean.TRUE.equals(u.getActive()))
                .orElseThrow(() -> bad(HttpStatus.UNAUTHORIZED, "Your account is not active."));
    }
    private void requireStaff(User u) {
        if (u.getRoles().stream().noneMatch(STAFF_ROLES::contains))
            throw bad(HttpStatus.FORBIDDEN, "Only authorised academic staff can issue or view co-supervision invitations.");
    }
    private AcademicSession session(Long id) {
        if (id == null) throw bad(HttpStatus.BAD_REQUEST, "Select an academic session.");
        return sessions.findById(id).orElseThrow(() -> bad(HttpStatus.NOT_FOUND, "Academic session not found."));
    }
    private String generateCode() {
        StringBuilder b = new StringBuilder(10);
        for (int i = 0; i < 10; i++) b.append(ALPHABET[random.nextInt(ALPHABET.length)]);
        return b.toString();
    }
    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException("Secure invitation hashing is unavailable."); }
    }
    private ResponseStatusException bad(HttpStatus status, String message) { return new ResponseStatusException(status, message); }
    public record Invitation(String studentName, String matricNumber, String code, LocalDateTime expiresAt) {}
    public record StudentRow(String fullName, String matricNumber, String programme, Long sessionId, Long coSupervisorId) {}
    public record SupervisorRow(String fullName, Long supervisorId, Long sessionId, String sessionName) {}
    public record Message(String message) {}
}
