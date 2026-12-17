package com.kdu.csdtdas.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kdu.csdtdas.backend.entity.PrepPresentationAssessment;
import com.kdu.csdtdas.backend.entity.ProjectSupervision;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.PrepPresentationAssessmentRepository;
import com.kdu.csdtdas.backend.repository.ProjectSupervisionRepository;
import com.kdu.csdtdas.backend.repository.StaffProfileRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Service
@Transactional
public class PrepPresentationAssessmentService {
    private static final Set<String> STAFF = Set.of("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER");
    private final PrepPresentationAssessmentRepository assessments;
    private final ProjectSupervisionRepository supervisions;
    private final UserRepository users;
    private final StaffProfileRepository profiles;
    private final ObjectMapper mapper;

    public record MetricInput(String name, Double score, String comment) {}
    public record AssessmentInput(List<MetricInput> metrics, String generalComment) {}
    public record AssessmentView(Long id, String assessedBy, LocalDateTime createdAt,
                                 List<MetricInput> metrics, String generalComment,
                                 double totalScore, double totalPossible) {}

    public PrepPresentationAssessmentService(PrepPresentationAssessmentRepository assessments,
            ProjectSupervisionRepository supervisions, UserRepository users,
            StaffProfileRepository profiles, ObjectMapper mapper) {
        this.assessments = assessments;
        this.supervisions = supervisions;
        this.users = users;
        this.profiles = profiles;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<AssessmentView> list(String username, Long supervisionId) {
        User actor = staff(username);
        ProjectSupervision supervision = supervision(supervisionId);
        authorize(actor, supervision);
        return assessments.findBySupervisionIdOrderByCreatedAtDesc(supervisionId).stream().map(this::view).toList();
    }

    public AssessmentView save(String username, Long supervisionId, AssessmentInput input) {
        User actor = staff(username);
        ProjectSupervision supervision = supervision(supervisionId);
        authorize(actor, supervision);
        if (input == null || input.metrics() == null || input.metrics().isEmpty())
            throw bad("Add at least one evaluation metric.");
        if (input.metrics().size() > 30) throw bad("A maximum of 30 metrics is allowed.");

        for (MetricInput metric : input.metrics()) {
            if (metric == null || metric.name() == null || metric.name().isBlank())
                throw bad("Every evaluation metric needs a name.");
            if (metric.name().trim().length() > 120) throw bad("Metric names must be 120 characters or fewer.");
            if (metric.score() == null || !Double.isFinite(metric.score()) || metric.score() < 0 || metric.score() > 10)
                throw bad("Every metric must be graded from 0 to 10.");
            if (metric.comment() != null && metric.comment().length() > 500)
                throw bad("Metric comments must be 500 characters or fewer.");
        }
        try {
            PrepPresentationAssessment saved = new PrepPresentationAssessment();
            saved.setSupervision(supervision);
            saved.setAssessedBy(actor.getFullName());
            saved.setMetricsJson(mapper.writeValueAsString(input.metrics().stream()
                    .map(m -> new MetricInput(m.name().trim(), m.score(), m.comment() == null ? "" : m.comment().trim())).toList()));
            saved.setGeneralComment(input.generalComment() == null ? null : input.generalComment().trim());
            if (saved.getGeneralComment() != null && saved.getGeneralComment().length() > 2000)
                throw bad("General comments must be 2,000 characters or fewer.");
            return view(assessments.save(saved));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw bad("Unable to save the evaluation metrics.");
        }
    }

    private AssessmentView view(PrepPresentationAssessment a) {
        try {
            List<MetricInput> metrics = mapper.readValue(a.getMetricsJson(), new TypeReference<List<MetricInput>>() {});
            double total = metrics.stream().mapToDouble(MetricInput::score).sum();
            return new AssessmentView(a.getId(), a.getAssessedBy(), a.getCreatedAt(), metrics,
                    a.getGeneralComment(), total, metrics.size() * 10.0);
        } catch (Exception e) {
            throw bad("A saved preparatory assessment could not be read.");
        }
    }

    private User staff(String username) {
        User user = users.findByUsername(username).orElseThrow(() -> bad("User not found."));
        if (user.getRoles().stream().noneMatch(STAFF::contains)) throw bad("You do not have permission to do this.");
        return user;
    }

    private ProjectSupervision supervision(Long id) {
        return supervisions.findById(id).orElseThrow(() -> bad("Project supervision record not found."));
    }

    private void authorize(User user, ProjectSupervision p) {
        boolean coordinator = profiles.findByUserId(user.getId())
                .map(profile -> profile.isProjectCoordinator() || profile.isAssistantCoordinator()).orElse(false);
        if (!p.getSupervisor().getId().equals(user.getId())
                && !user.getRoles().contains("HOD") && !user.getRoles().contains("ADMIN") && !coordinator)
            throw bad("This student is not one of your supervisees.");
    }

    private IllegalArgumentException bad(String message) { return new IllegalArgumentException(message); }
}