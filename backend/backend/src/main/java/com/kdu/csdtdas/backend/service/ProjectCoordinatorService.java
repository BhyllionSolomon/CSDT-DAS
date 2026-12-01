package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class ProjectCoordinatorService {
    private static final int STAGES_TOTAL = 10;

    private final UserRepository users;
    private final StaffProfileRepository profiles;
    private final AcademicSessionRepository sessions;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectStageRepository stages;
    private final ProjectMeetingRepository meetings;
    private final ProjectAssessmentRepository assessments;
    private final ProjectPresentationRepository presentations;
    private final ProjectCoordinatorMessageRepository messages;
    private final ProjectCoordinatorStudentRatingRepository coordinatorRatings;

    public ProjectCoordinatorService(UserRepository users, StaffProfileRepository profiles,
            AcademicSessionRepository sessions, ProjectSupervisionRepository supervisions,
            ProjectStageRepository stages, ProjectMeetingRepository meetings,
            ProjectAssessmentRepository assessments, ProjectPresentationRepository presentations,
            ProjectCoordinatorMessageRepository messages, ProjectCoordinatorStudentRatingRepository coordinatorRatings) {
        this.users = users; this.profiles = profiles; this.sessions = sessions;
        this.supervisions = supervisions; this.stages = stages; this.meetings = meetings;
        this.assessments = assessments; this.presentations = presentations; this.messages = messages; this.coordinatorRatings = coordinatorRatings;
    }

    public record AccessView(boolean allowed) {}
    public record StudentMetric(Long supervisionId, Long studentId, String student, String matric,
            String programme, Long supervisorId, String supervisor, int approvedStages, int stagesTotal,
            int progressPercent, int meetings, int attended, int missed, boolean noMeetingRecorded,
            String lastMeeting, String latestActivity, String latestOutcome, String severity,
            Integer diligence, Integer communication, Integer initiative, Integer conduct, Double studentRating,
            Integer coordinatorDiligence, Integer coordinatorCommunication, Integer coordinatorInitiative,
            Integer coordinatorConduct, Double coordinatorRating) {}
    public record SupervisorMetric(Long supervisorId, String supervisor, String designation,
            int students, int studentsWithMeetings, int studentsWithoutMeetings, int meetings,
            int attended, int missed, int studentsAtRisk, int approvedStages, int possibleStages,
            int progressPercent, Double meetingsPerStudent, int studentsRated, Double averageDiligence,
            Double averageCommunication, Double averageInitiative, Double averageConduct, Double averageStudentRating) {}
    public record DashboardView(Long sessionId, String sessionName, int totalStudents,
            int totalSupervisors, int totalMeetings, int attendedMeetings, int missedMeetings,
            int studentsAtRisk, int studentsWithoutMeetings, int approvedStages, int possibleStages,
            int progressPercent, List<SupervisorMetric> supervisors, List<StudentMetric> students) {}
    public record CoordinatorRatingRequest(Integer diligence, Integer communication, Integer initiative, Integer conduct, String comment) {}
    public record CoordinatorRatingView(Integer diligence, Integer communication, Integer initiative, Integer conduct, Double average, String comment, String updatedAt) {}
    public record MessageRequest(Long sessionId, Long supervisorId, String content) {}
    public record MessageDto(Long id, Long senderId, String sender, Long recipientId,
            String content, String createdAt, String readAt, boolean mine) {}
    public record ConversationView(Long sessionId, Long supervisorId, String supervisor,
            Long coordinatorId, String coordinator, List<MessageDto> messages) {}

    @Transactional(readOnly = true)
    public AccessView access(String username) {
        User actor = user(username);
        return new AccessView(isHod(actor) || isCoordinator(actor) || isSiwesCoordinator(actor));
    }

    @Transactional(readOnly = true)
    public DashboardView dashboard(String username, Long sessionId) {
        User actor = user(username);
        requireCoordinator(actor);
        AcademicSession session = sessions.findById(sessionId)
                .orElseThrow(() -> bad("Academic session not found."));
        List<ProjectSupervision> assigned = supervisions.findForSession(session.getId());

        Map<Long, List<ProjectSupervision>> bySupervisor = assigned.stream()
                .collect(Collectors.groupingBy(p -> p.getSupervisor().getId(), LinkedHashMap::new, Collectors.toList()));
        Map<Long, StaffProfile> supervisorProfiles = profiles.findAll().stream()
                .filter(StaffProfile::isSupervisionEligible)
                .collect(Collectors.toMap(p -> p.getUser().getId(), p -> p, (a,b) -> a));
        Map<Long, User> supervisorUsers = new HashMap<>();
        supervisorProfiles.values().forEach(p -> supervisorUsers.put(p.getUser().getId(), p.getUser()));
        assigned.forEach(p -> supervisorUsers.put(p.getSupervisor().getId(), p.getSupervisor()));

        List<StudentMetric> studentRows = new ArrayList<>();
        for (ProjectSupervision p : assigned) studentRows.add(studentMetric(p, actor.getId()));

        List<SupervisorMetric> supervisorRows = new ArrayList<>();
        for (User supervisor : supervisorUsers.values()) {
            List<StudentMetric> rows = studentRows.stream()
                    .filter(s -> s.supervisorId().equals(supervisor.getId())).toList();
            StaffProfile profile = supervisorProfiles.get(supervisor.getId());
            supervisorRows.add(supervisorMetric(supervisor, profile, rows));
        }
        supervisorRows.sort(Comparator.comparing(SupervisorMetric::supervisor, String.CASE_INSENSITIVE_ORDER));
        studentRows.sort(Comparator.comparing(StudentMetric::severity).thenComparing(StudentMetric::student, String.CASE_INSENSITIVE_ORDER));

        int meetingCount = studentRows.stream().mapToInt(StudentMetric::meetings).sum();
        int attendedCount = studentRows.stream().mapToInt(StudentMetric::attended).sum();
        int missedCount = studentRows.stream().mapToInt(StudentMetric::missed).sum();
        int approved = studentRows.stream().mapToInt(StudentMetric::approvedStages).sum();
        int possible = studentRows.size() * STAGES_TOTAL;
        return new DashboardView(session.getId(), session.getName(), studentRows.size(), supervisorRows.size(),
                meetingCount, attendedCount, missedCount,
                (int) studentRows.stream().filter(s -> !"ON_TRACK".equals(s.severity())).count(),
                (int) studentRows.stream().filter(StudentMetric::noMeetingRecorded).count(),
                approved, possible, percent(approved, possible), supervisorRows, studentRows);
    }

    private StudentMetric studentMetric(ProjectSupervision p, Long coordinatorId) {
        List<ProjectStage> stageRows = stages.findBySupervisionId(p.getId());
        List<ProjectMeeting> meetingRows = meetings.findBySupervisionIdOrderByMeetingDateDesc(p.getId());
        List<ProjectPresentation> presentationRows = presentations.findBySupervisionIdOrderByRoundNoAsc(p.getId());
        ProjectAssessment assessment = assessments.findBySupervisionId(p.getId()).orElse(null);
        ProjectCoordinatorStudentRating coordinatorRating = coordinatorRatings.findBySupervisionIdAndCoordinatorId(p.getId(), coordinatorId).orElse(null);
        int approved = (int) stageRows.stream().filter(s -> "APPROVED".equals(s.getStatus())).count();
        int attended = (int) meetingRows.stream().filter(ProjectMeeting::isAttended).count();
        int missed = meetingRows.size() - attended;
        LocalDateTime lastActivity = null;
        for (ProjectStage stage : stageRows) lastActivity = later(lastActivity, stage.getUpdatedAt());
        for (ProjectMeeting meeting : meetingRows) if (meeting.getMeetingDate() != null)
            lastActivity = later(lastActivity, meeting.getMeetingDate().atStartOfDay());
        for (ProjectPresentation presentation : presentationRows)
            lastActivity = later(lastActivity, presentation.getScheduledAt());
        if (assessment != null) lastActivity = later(lastActivity, assessment.getUpdatedAt());
        if (coordinatorRating != null) lastActivity = later(lastActivity, coordinatorRating.getUpdatedAt());

        ProjectPresentation latest = presentationRows.isEmpty() ? null : presentationRows.get(presentationRows.size()-1);
        String severity = meetingRows.isEmpty() ? "NO_MEETING_RECORDED"
                : missed > 0 ? "MISSED_MEETING" : approved == 0 ? "NO_PROGRESS" : "ON_TRACK";
        Double rating = assessment == null ? null : average(assessment.getDiligence(), assessment.getCommunication(), assessment.getInitiative(), assessment.getConduct());
        Student student = p.getStudent();
        return new StudentMetric(p.getId(), student.getId(), student.getFullName(), student.getMatricNumber(),
                student.getProgramme() == null ? "" : student.getProgramme().getName(),
                p.getSupervisor().getId(), p.getSupervisor().getFullName(), approved, STAGES_TOTAL,
                percent(approved, STAGES_TOTAL), meetingRows.size(), attended, missed, meetingRows.isEmpty(),
                meetingRows.isEmpty() ? null : meetingRows.get(0).getMeetingDate().toString(),
                lastActivity == null ? null : lastActivity.toString(),
                latest == null ? "NONE" : latest.getOutcome(), severity,
                assessment == null ? null : assessment.getDiligence(),
                assessment == null ? null : assessment.getCommunication(),
                assessment == null ? null : assessment.getInitiative(), assessment == null ? null : assessment.getConduct(), rating,
                coordinatorRating == null ? null : coordinatorRating.getDiligence(),
                coordinatorRating == null ? null : coordinatorRating.getCommunication(),
                coordinatorRating == null ? null : coordinatorRating.getInitiative(),
                coordinatorRating == null ? null : coordinatorRating.getConduct(),
                coordinatorRating == null ? null : average(coordinatorRating.getDiligence(), coordinatorRating.getCommunication(), coordinatorRating.getInitiative(), coordinatorRating.getConduct()));
    }

    private SupervisorMetric supervisorMetric(User user, StaffProfile profile, List<StudentMetric> rows) {
        int students = rows.size();
        int meetingsCount = rows.stream().mapToInt(StudentMetric::meetings).sum();
        int attended = rows.stream().mapToInt(StudentMetric::attended).sum();
        int missed = rows.stream().mapToInt(StudentMetric::missed).sum();
        int approved = rows.stream().mapToInt(StudentMetric::approvedStages).sum();
        int possible = students * STAGES_TOTAL;
        List<StudentMetric> rated = rows.stream().filter(s -> s.studentRating() != null).toList();
        return new SupervisorMetric(user.getId(), user.getFullName(),
                profile == null ? "Supervisor" : profile.getDesignation(), students,
                (int) rows.stream().filter(s -> s.meetings() > 0).count(),
                (int) rows.stream().filter(StudentMetric::noMeetingRecorded).count(),
                meetingsCount, attended, missed,
                (int) rows.stream().filter(s -> !"ON_TRACK".equals(s.severity())).count(),
                approved, possible, percent(approved, possible), students == 0 ? 0.0 : round(meetingsCount / (double) students), rated.size(),
                avgInt(rated.stream().map(StudentMetric::diligence).toList()),
                avgInt(rated.stream().map(StudentMetric::communication).toList()),
                avgInt(rated.stream().map(StudentMetric::initiative).toList()),
                avgInt(rated.stream().map(StudentMetric::conduct).toList()),
                rated.isEmpty() ? null : round(rated.stream().mapToDouble(StudentMetric::studentRating).average().orElse(0)));
    }


    @Transactional(readOnly = true)
    public CoordinatorRatingView coordinatorRating(String username, Long supervisionId) {
        User actor = user(username);
        requireCoordinator(actor);
        ProjectSupervision supervision = supervisions.findById(supervisionId)
                .orElseThrow(() -> bad("Student supervision record not found."));
        ProjectCoordinatorStudentRating rating = coordinatorRatings
                .findBySupervisionIdAndCoordinatorId(supervision.getId(), actor.getId()).orElse(null);
        return ratingView(rating);
    }

    public CoordinatorRatingView saveCoordinatorRating(String username, Long supervisionId, CoordinatorRatingRequest request) {
        User actor = user(username);
        requireCoordinator(actor);
        if (request == null) throw bad("Enter the student rating.");
        ProjectSupervision supervision = supervisions.findById(supervisionId)
                .orElseThrow(() -> bad("Student supervision record not found."));
        ProjectCoordinatorStudentRating rating = coordinatorRatings
                .findBySupervisionIdAndCoordinatorId(supervision.getId(), actor.getId())
                .orElseGet(ProjectCoordinatorStudentRating::new);
        Integer diligence = checkedRating(request.diligence());
        Integer communication = checkedRating(request.communication());
        Integer initiative = checkedRating(request.initiative());
        Integer conduct = checkedRating(request.conduct());
        if (diligence == null && communication == null && initiative == null && conduct == null)
            throw bad("Enter at least one rating before saving.");
        rating.setSupervision(supervision);
        rating.setCoordinator(actor);
        rating.setDiligence(diligence);
        rating.setCommunication(communication);
        rating.setInitiative(initiative);
        rating.setConduct(conduct);
        rating.setComment(request.comment() == null ? null : request.comment().trim().substring(0, Math.min(600, request.comment().trim().length())));
        rating.setUpdatedBy(actor.getUsername());
        rating.setUpdatedAt(LocalDateTime.now());
        coordinatorRatings.save(rating);
        return ratingView(rating);
    }

    private CoordinatorRatingView ratingView(ProjectCoordinatorStudentRating rating) {
        if (rating == null) return new CoordinatorRatingView(null, null, null, null, null, null, null);
        return new CoordinatorRatingView(rating.getDiligence(), rating.getCommunication(), rating.getInitiative(),
                rating.getConduct(), average(rating.getDiligence(), rating.getCommunication(), rating.getInitiative(), rating.getConduct()),
                rating.getComment(), rating.getUpdatedAt() == null ? null : rating.getUpdatedAt().toString());
    }

    private Integer checkedRating(Integer value) {
        if (value == null) return null;
        if (value < 1 || value > 5) throw bad("Student ratings must be between 1 and 5.");
        return value;
    }

    public ConversationView conversation(String username, Long sessionId, Long supervisorId) {
        User actor = user(username);
        AcademicSession session = sessions.findById(sessionId).orElseThrow(() -> bad("Academic session not found."));
        User supervisor;
        User coordinator;
        if (isHod(actor) || isCoordinator(actor) || isSiwesCoordinator(actor)) {
            if (supervisorId == null) throw bad("Select a supervisor.");
            supervisor = users.findById(supervisorId).orElseThrow(() -> bad("Supervisor not found."));
            if (!hasSupervision(supervisor.getId(), sessionId)) throw bad("Select an eligible project supervisor.");
            coordinator = actor;
        } else {
            supervisor = actor;
            if (supervisorId != null && !supervisorId.equals(actor.getId())) throw bad("You can only open your own supervision conversation.");
            coordinator = messages.findFirstByAcademicSessionIdAndSupervisorIdOrderByCreatedAtDesc(sessionId, actor.getId()) != null
                    ? messages.findFirstByAcademicSessionIdAndSupervisorIdOrderByCreatedAtDesc(sessionId, actor.getId()).getCoordinator()
                    : primaryCoordinator();
        }
        if (!isHod(actor) && !isCoordinator(actor) && !isSiwesCoordinator(actor) && !hasSupervision(actor.getId(), sessionId))
            throw bad("You are not assigned as a supervisor for this session.");
        List<ProjectCoordinatorMessage> thread = messages.findByAcademicSessionIdAndSupervisorIdAndCoordinatorIdOrderByCreatedAtAsc(
                sessionId, supervisor.getId(), coordinator.getId());
        LocalDateTime now = LocalDateTime.now();
        for (ProjectCoordinatorMessage message : thread) {
            if (message.getRecipient().getId().equals(actor.getId()) && message.getReadAt() == null) message.setReadAt(now);
        }
        return new ConversationView(sessionId, supervisor.getId(), supervisor.getFullName(),
                coordinator.getId(), coordinator.getFullName(), thread.stream()
                .map(m -> new MessageDto(m.getId(), m.getSender().getId(), m.getSender().getFullName(),
                        m.getRecipient().getId(), m.getContent(), m.getCreatedAt().toString(),
                        m.getReadAt() == null ? null : m.getReadAt().toString(),
                        m.getSender().getId().equals(actor.getId()))).toList());
    }

    public ConversationView send(String username, MessageRequest request) {
        User actor = user(username);
        if (request == null || request.sessionId() == null) throw bad("Select an academic session.");
        AcademicSession session = sessions.findById(request.sessionId()).orElseThrow(() -> bad("Academic session not found."));
        String content = request.content() == null ? "" : request.content().trim();
        if (content.isBlank() || content.length() > 2000) throw bad("Write a message of 1 to 2,000 characters.");

        User supervisor;
        User coordinator;
        User recipient;
        if (isHod(actor) || isCoordinator(actor) || isSiwesCoordinator(actor)) {
            if (request.supervisorId() == null) throw bad("Select a supervisor.");
            supervisor = users.findById(request.supervisorId()).orElseThrow(() -> bad("Supervisor not found."));
            if (!hasSupervision(supervisor.getId(), session.getId())) throw bad("Select an eligible project supervisor.");
            coordinator = actor;
            recipient = supervisor;
        } else {
            supervisor = actor;
            if (request.supervisorId() != null && !request.supervisorId().equals(actor.getId()))
                throw bad("You can only reply in your own supervision conversation.");
            if (!hasSupervision(actor.getId(), session.getId())) throw bad("You are not assigned as a supervisor for this session.");
            ProjectCoordinatorMessage last = messages.findFirstByAcademicSessionIdAndSupervisorIdOrderByCreatedAtDesc(session.getId(), actor.getId());
            coordinator = last == null ? primaryCoordinator() : last.getCoordinator();
            recipient = coordinator;
        }
        ProjectCoordinatorMessage message = new ProjectCoordinatorMessage();
        message.setAcademicSession(session); message.setSupervisor(supervisor); message.setCoordinator(coordinator);
        message.setSender(actor); message.setRecipient(recipient); message.setContent(content);
        messages.save(message);
        return conversation(username, session.getId(), supervisor.getId());
    }


    public record StudentMessageRequest(Long sessionId, Long studentUserId, String content) {}

    public record UnreadMessagePreview(Long id, String sender, String content, String createdAt) {}

    @Transactional(readOnly = true)
    public List<UnreadMessagePreview> unreadMessagePreviews(String username) {
        User actor = user(username);
        return messages.findTop5ByRecipient_IdAndReadAtIsNullOrderByCreatedAtDesc(actor.getId()).stream()
                .map(m -> new UnreadMessagePreview(m.getId(), m.getSender().getFullName(),
                        m.getContent(), m.getCreatedAt().toString())).toList();
    }

    @Transactional(readOnly = true)
    public long unreadMessageCount(String username) {
        User actor = user(username);
        return messages.countByRecipient_IdAndReadAtIsNull(actor.getId());
    }


    public List<ConversationView> studentMessageInbox(String username, Long sessionId) {
        User actor = user(username);
        if (actor.getStudent() != null) {
            List<ProjectSupervision> own = supervisions.findForStudent(actor.getStudent().getId());
            return own.stream().filter(p -> sessionId == null || p.getAcademicSession().getId().equals(sessionId))
                    .map(p -> studentConversation(actor, p.getAcademicSession().getId(), p.getSupervisor(), actor))
                    .toList();
        }
        if (isHod(actor) || isCoordinator(actor) || isSiwesCoordinator(actor))
            throw bad("Use the department oversight dashboard to review supervision conversations.");
        List<ProjectSupervision> assigned = supervisions.findForSession(sessionId);
        return assigned.stream().filter(p -> p.getSupervisor().getId().equals(actor.getId()))
                .map(p -> {
                    User studentUser = users.findAll().stream()
                            .filter(u -> u.getStudent() != null && u.getStudent().getId().equals(p.getStudent().getId()))
                            .findFirst().orElse(null);
                    return studentUser == null ? null : studentConversation(actor, sessionId, actor, studentUser);
                }).filter(Objects::nonNull).toList();
    }

    public ConversationView studentConversation(String username, Long sessionId, Long studentUserId) {
        User actor = user(username);
        User studentUser = users.findById(studentUserId).orElseThrow(() -> bad("Student account not found."));
        if (studentUser.getStudent() == null) throw bad("This account is not linked to a student.");
        ProjectSupervision supervision = supervisions.findForStudent(studentUser.getStudent().getId()).stream()
                .filter(p -> p.getAcademicSession().getId().equals(sessionId)).findFirst()
                .orElseThrow(() -> bad("No supervision record exists for this student in the selected session."));
        boolean student = actor.getId().equals(studentUser.getId());
        boolean supervisor = actor.getId().equals(supervision.getSupervisor().getId());
        boolean oversight = isHod(actor) || isCoordinator(actor) || isSiwesCoordinator(actor);
        if (!student && !supervisor && !oversight) throw bad("You are not authorised to view this conversation.");
        return studentConversation(actor, sessionId, supervision.getSupervisor(), studentUser);
    }

    public ConversationView sendStudentMessage(String username, StudentMessageRequest request) {
        User actor = user(username);
        if (request == null || request.sessionId() == null || request.studentUserId() == null)
            throw bad("Select a student and academic session.");
        User studentUser = users.findById(request.studentUserId()).orElseThrow(() -> bad("Student account not found."));
        if (studentUser.getStudent() == null) throw bad("This account is not linked to a student.");
        ProjectSupervision supervision = supervisions.findForStudent(studentUser.getStudent().getId()).stream()
                .filter(p -> p.getAcademicSession().getId().equals(request.sessionId())).findFirst()
                .orElseThrow(() -> bad("No supervision record exists for this student in the selected session."));
        boolean student = actor.getId().equals(studentUser.getId());
        boolean supervisor = actor.getId().equals(supervision.getSupervisor().getId());
        if (!student && !supervisor) throw bad("Only the assigned student and supervisor can send messages in this conversation.");
        String content = request.content() == null ? "" : request.content().trim();
        if (content.isBlank() || content.length() > 2000) throw bad("Write a message of 1 to 2,000 characters.");
        ProjectCoordinatorMessage message = new ProjectCoordinatorMessage();
        message.setAcademicSession(supervision.getAcademicSession());
        message.setSupervisor(supervision.getSupervisor());
        // The existing conversation table stores the student account in coordinator_id for this private student-supervisor thread.
        message.setCoordinator(studentUser);
        message.setSender(actor);
        message.setRecipient(student ? supervision.getSupervisor() : studentUser);
        message.setContent(content);
        messages.save(message);
        return studentConversation(actor, request.sessionId(), supervision.getSupervisor(), studentUser);
    }

    private ConversationView studentConversation(User viewer, Long sessionId, User supervisor, User studentUser) {
        List<ProjectCoordinatorMessage> thread = messages
                .findByAcademicSessionIdAndSupervisorIdAndCoordinatorIdOrderByCreatedAtAsc(
                        sessionId, supervisor.getId(), studentUser.getId());
        LocalDateTime now = LocalDateTime.now();
        for (ProjectCoordinatorMessage message : thread)
            if (message.getRecipient().getId().equals(viewer.getId()) && message.getReadAt() == null)
                message.setReadAt(now);
        return new ConversationView(sessionId, supervisor.getId(), supervisor.getFullName(),
                studentUser.getId(), studentUser.getFullName(), thread.stream()
                .map(m -> new MessageDto(m.getId(), m.getSender().getId(), m.getSender().getFullName(),
                        m.getRecipient().getId(), m.getContent(), m.getCreatedAt().toString(),
                        m.getReadAt() == null ? null : m.getReadAt().toString(),
                        m.getSender().getId().equals(viewer.getId()))).toList());
    }

    private User primaryCoordinator() {
        return profiles.findAll().stream().filter(StaffProfile::isProjectCoordinator)
                .map(StaffProfile::getUser).findFirst()
                .orElseGet(() -> profiles.findAll().stream().filter(StaffProfile::isAssistantCoordinator)
                        .map(StaffProfile::getUser).findFirst()
                        .orElseThrow(() -> bad("No Project Coordinator has been configured yet.")));
    }

    private boolean hasSupervision(Long supervisorId, Long sessionId) {
        boolean assigned = supervisions.findForSession(sessionId).stream()
                .anyMatch(p -> p.getSupervisor().getId().equals(supervisorId));
        return assigned || profiles.findByUserId(supervisorId).map(StaffProfile::isSupervisionEligible).orElse(false);
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> bad("User not found."));
    }
    private boolean isHod(User u) {
        String role = String.valueOf(u.getRole()).toUpperCase();
        return role.equals("HOD") || role.equals("ADMIN");
    }
    private boolean isCoordinator(User u) {
        // Department-wide supervision oversight requires the explicit PROJECT_COORDINATOR
        // account role; lecturer/adviser profile flags never grant this permission.
        return "PROJECT_COORDINATOR".equalsIgnoreCase(String.valueOf(u.getRole()));
    }
    private boolean isSiwesCoordinator(User u) {
        return "SIWES_COORDINATOR".equalsIgnoreCase(String.valueOf(u.getRole()));
    }
    private void requireCoordinator(User u) {
        if (!isHod(u) && !isCoordinator(u) && !isSiwesCoordinator(u))
            throw bad("Only the H.O.D, Admin, SIWES Coordinator or Project Coordinator can access this dashboard.");
    }
    private LocalDateTime later(LocalDateTime a, LocalDateTime b) {
        if (b == null) return a;
        return a == null || b.isAfter(a) ? b : a;
    }
    private int percent(int value, int total) { return total == 0 ? 0 : (int)Math.round(value * 100.0 / total); }
    private Double avgInt(List<Integer> values) {
        List<Integer> present = values.stream().filter(Objects::nonNull).toList();
        return present.isEmpty() ? null : round(present.stream().mapToInt(Integer::intValue).average().orElse(0));
    }
    private Double average(Integer a, Integer b, Integer c, Integer d) {
        List<Integer> values = Arrays.asList(a,b,c,d).stream().filter(Objects::nonNull).toList();
        return values.isEmpty() ? null : round(values.stream().mapToInt(Integer::intValue).average().orElse(0));
    }
    private double round(double v) { return Math.round(v * 100.0) / 100.0; }
    private IllegalArgumentException bad(String message) { return new IllegalArgumentException(message); }
}