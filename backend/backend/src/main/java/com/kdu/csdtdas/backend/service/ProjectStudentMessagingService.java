package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.ProjectCoordinatorMessage;
import com.kdu.csdtdas.backend.entity.ProjectSupervision;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.ProjectCoordinatorMessageRepository;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class ProjectStudentMessagingService {
    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectCoordinatorMessageRepository messages;

    public ProjectStudentMessagingService(UserRepository users, ProjectSupervisionRepository supervisions,
            ProjectCoordinatorMessageRepository messages) {
        this.users = users;
        this.supervisions = supervisions;
        this.messages = messages;
    }

    public record SendRequest(Long sessionId, Long studentUserId, String content) {}
    public record MessageDto(Long id, Long senderId, String sender, Long recipientId, String content,
            String createdAt, String readAt, boolean mine) {}
    public record ThreadView(Long sessionId, Long studentUserId, String student, Long supervisorId,
            String supervisor, List<MessageDto> messages) {}

    @Transactional(readOnly = true)
    public ThreadView studentThread(String username, Long sessionId) {
        User actor = user(username);
        if (actor.getStudent() == null) throw bad("This account is not linked to a student.");
        ProjectSupervision p = supervisionForStudent(actor.getStudent().getId(), sessionId);
        return thread(actor, p, actor);
    }

    @Transactional(readOnly = true)
    public ThreadView supervisorThread(String username, Long sessionId, Long studentUserId) {
        User actor = user(username);
        User student = users.findById(studentUserId).orElseThrow(() -> bad("Student account not found."));
        if (student.getStudent() == null) throw bad("This account is not linked to a student.");
        ProjectSupervision p = supervisionForStudent(student.getStudent().getId(), sessionId);
        if (!p.getSupervisor().getId().equals(actor.getId()))
            throw bad("You can only view messages with students assigned to you.");
        return thread(actor, p, student);
    }

    public ThreadView send(String username, SendRequest request) {
        User actor = user(username);
        if (request == null || request.sessionId() == null) throw bad("Select an academic session.");
        String content = request.content() == null ? "" : request.content().trim();
        if (content.isBlank() || content.length() > 2000)
            throw bad("Write a message of 1 to 2,000 characters.");

        ProjectSupervision p;
        User student;
        boolean isStudent = actor.getStudent() != null;
        if (isStudent) {
            student = actor;
            p = supervisionForStudent(actor.getStudent().getId(), request.sessionId());
            if (request.studentUserId() != null && !request.studentUserId().equals(actor.getId()))
                throw bad("You can only message your own supervisor.");
        } else {
            if (request.studentUserId() == null) throw bad("Select a student.");
            student = users.findById(request.studentUserId()).orElseThrow(() -> bad("Student account not found."));
            if (student.getStudent() == null) throw bad("This account is not linked to a student.");
            p = supervisionForStudent(student.getStudent().getId(), request.sessionId());
            if (!p.getSupervisor().getId().equals(actor.getId()))
                throw bad("You can only message your own assigned supervisees.");
        }

        ProjectCoordinatorMessage message = new ProjectCoordinatorMessage();
        message.setAcademicSession(p.getAcademicSession());
        message.setSupervisor(p.getSupervisor());
        // Existing message table supports a private student-supervisor thread using coordinator_id
        // as the student account reference; coordinator conversations remain unchanged.
        message.setCoordinator(student);
        message.setSender(actor);
        message.setRecipient(isStudent ? p.getSupervisor() : student);
        message.setContent(content);
        messages.save(message);
        return thread(actor, p, student);
    }

    private ThreadView thread(User viewer, ProjectSupervision p, User student) {
        List<ProjectCoordinatorMessage> rows = messages
                .findByAcademicSessionIdAndSupervisorIdAndCoordinatorIdOrderByCreatedAtAsc(
                        p.getAcademicSession().getId(), p.getSupervisor().getId(), student.getId());
        LocalDateTime now = LocalDateTime.now();
        for (ProjectCoordinatorMessage m : rows) {
            if (m.getRecipient().getId().equals(viewer.getId()) && m.getReadAt() == null) m.setReadAt(now);
        }
        return new ThreadView(p.getAcademicSession().getId(), student.getId(), student.getFullName(),
                p.getSupervisor().getId(), p.getSupervisor().getFullName(),
                rows.stream().map(m -> new MessageDto(m.getId(), m.getSender().getId(),
                        m.getSender().getFullName(), m.getRecipient().getId(), m.getContent(),
                        m.getCreatedAt().toString(), m.getReadAt() == null ? null : m.getReadAt().toString(),
                        m.getSender().getId().equals(viewer.getId()))).toList());
    }

    private ProjectSupervision supervisionForStudent(Long studentId, Long sessionId) {
        return supervisions.findForStudent(studentId).stream()
                .filter(p -> p.getAcademicSession().getId().equals(sessionId))
                .findFirst().orElseThrow(() -> bad("No project supervision exists for this student in the selected session."));
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> bad("User not found."));
    }

    private IllegalArgumentException bad(String message) { return new IllegalArgumentException(message); }
}
