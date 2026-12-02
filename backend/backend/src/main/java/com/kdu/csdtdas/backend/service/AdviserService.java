package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.dto.AdviserDTOs;
import com.kdu.csdtdas.backend.entity.AdviserAssignment;
import com.kdu.csdtdas.backend.entity.Level;
import com.kdu.csdtdas.backend.entity.Programme;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.AdviserAssignmentRepository;
import com.kdu.csdtdas.backend.repository.LevelRepository;
import com.kdu.csdtdas.backend.repository.ProgrammeRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional
public class AdviserService {

    private static final Set<String> ELIGIBLE = Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER");

    private final UserRepository userRepository;
    private final ProgrammeRepository programmeRepository;
    private final LevelRepository levelRepository;
    private final AdviserAssignmentRepository assignmentRepository;

    public AdviserService(
            UserRepository userRepository,
            ProgrammeRepository programmeRepository,
            LevelRepository levelRepository,
            AdviserAssignmentRepository assignmentRepository
    ) {
        this.userRepository = userRepository;
        this.programmeRepository = programmeRepository;
        this.levelRepository = levelRepository;
        this.assignmentRepository = assignmentRepository;
    }

    public AdviserDTOs.Message assign(Long userId, Long programmeId, Long levelId, String actor) {

        if (programmeId == null || levelId == null) {
            throw new IllegalArgumentException("Choose both a programme and a level.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        if (!ELIGIBLE.contains(String.valueOf(user.getRole()).toUpperCase())) {
            throw new IllegalArgumentException("Only an existing lecturer account can be made a Level Adviser.");
        }

        Programme programme = programmeRepository.findById(programmeId)
                .orElseThrow(() -> new IllegalArgumentException("Programme not found."));
        Level level = levelRepository.findById(levelId)
                .orElseThrow(() -> new IllegalArgumentException("Level not found."));

        // Replace only the adviser for this programme/level. An adviser may hold
        // several groups at the same time (for example, Cybersecurity and IT).
        String replaced = null;
        for (AdviserAssignment current : assignmentRepository.findActiveForGroup(programmeId, levelId)) {
            if (current.getUser().getId().equals(userId)) continue;
            User previous = current.getUser();
            close(current, actor, "Replaced by " + user.getFullName());
            syncAdviserRole(previous);
            replaced = previous.getFullName();
        }

        boolean alreadyAssigned = assignmentRepository.findActiveByUser(userId).stream()
                .anyMatch(a -> a.getProgramme().getId().equals(programmeId)
                        && a.getLevel() != null && a.getLevel().getId().equals(levelId));
        if (!alreadyAssigned) {
            AdviserAssignment record = new AdviserAssignment();
            record.setUser(user);
            record.setProgramme(programme);
            record.setLevel(level);
            record.setStartedAt(LocalDateTime.now());
            record.setAssignedBy(actor);
            assignmentRepository.save(record);
        }

        user.setRole("LEVEL_ADVISER");
        // Retain a primary group for older screens; permissions use all active assignments.
        user.setProgramme(programme);
        user.setLevel(level);
        userRepository.save(user);

        String message = alreadyAssigned
                ? user.getFullName() + " is already assigned to " + level.getName() + " " + programme.getName() + "."
                : user.getFullName() + " is now the Level Adviser for " + level.getName() + " " + programme.getName() + ".";
        if (replaced != null) message += " " + replaced + " was replaced for this group; their other adviser assignments were kept.";
        return new AdviserDTOs.Message(message);
    }

    private void syncAdviserRole(User adviser) {
        List<AdviserAssignment> remaining = assignmentRepository.findActiveByUser(adviser.getId());
        if (remaining.isEmpty()) {
            adviser.setRole("LECTURER");
            adviser.setProgramme(null);
            adviser.setLevel(null);
        } else {
            AdviserAssignment primary = remaining.get(0);
            adviser.setRole("LEVEL_ADVISER");
            adviser.setProgramme(primary.getProgramme());
            adviser.setLevel(primary.getLevel());
        }
        userRepository.save(adviser);
    }

    @Transactional(readOnly = true)
    public List<AdviserDTOs.Scope> myAssignments(String username) {
        User adviser = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        if (!"LEVEL_ADVISER".equalsIgnoreCase(adviser.getRole())) {
            throw new SecurityException("Only Level Advisers can view their assigned groups.");
        }
        List<AdviserAssignment> active = assignmentRepository.findActiveByUser(adviser.getId()).stream()
                .filter(a -> a.getLevel() != null && "400".equalsIgnoreCase(a.getLevel().getCode()))
                .toList();
        if (active.isEmpty() && adviser.getProgramme() != null && adviser.getLevel() != null
                && "400".equalsIgnoreCase(adviser.getLevel().getCode())) {
            return List.of(new AdviserDTOs.Scope(adviser.getProgramme().getId(), adviser.getProgramme().getName(),
                    adviser.getLevel().getId(), adviser.getLevel().getName()));
        }
        return active.stream().map(a -> new AdviserDTOs.Scope(a.getProgramme().getId(), a.getProgramme().getName(),
                a.getLevel().getId(), a.getLevel().getName())).toList();
    }

    public AdviserDTOs.Message remove(Long userId, String reason, String actor) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));

        if (!"LEVEL_ADVISER".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("This person is not a Level Adviser.");
        }

        String cleaned = reason == null || reason.isBlank() ? "Removed by the H.O.D" : reason.trim();
        endAdviser(user, actor, cleaned);

        return new AdviserDTOs.Message(
                user.getFullName() + " is no longer a Level Adviser. The record is archived and the account remains as a lecturer."
        );
    }

    public List<AdviserDTOs.Entry> history() {

        // Advisers created before history tracking get a starting record so nobody is missing.
        for (User u : userRepository.findAll()) {
            if ("LEVEL_ADVISER".equalsIgnoreCase(u.getRole()) && u.getProgramme() != null
                    && assignmentRepository.findActiveByUser(u.getId()).isEmpty()) {
                assignmentRepository.save(legacyRecord(u));
            }
        }

        return assignmentRepository.findAllWithDetails().stream()
                .map(a -> new AdviserDTOs.Entry(
                        a.getId(),
                        a.getUser().getId(),
                        a.getUser().getFullName(),
                        a.getUser().getEmail(),
                        a.getUser().getPhoneNumber(),
                        a.getProgramme().getName(),
                        a.getLevel() != null ? a.getLevel().getName() : "—",
                        a.getStartedAt(),
                        a.getEndedAt(),
                        a.getAssignedBy(),
                        a.getEndedBy(),
                        a.getEndReason()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<AdviserDTOs.Contact> contactForStudent(String username) {

        User me = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));

        Student student = me.getStudent();
        if (student == null || student.getProgramme() == null || student.getLevel() == null) {
            return Optional.empty();
        }

        Long programmeId = student.getProgramme().getId();
        Long levelId = student.getLevel().getId();

        Optional<AdviserDTOs.Contact> assigned = assignmentRepository.findActiveForGroup(programmeId, levelId).stream()
                .filter(a -> Boolean.TRUE.equals(a.getUser().getActive()))
                .findFirst()
                .map(a -> {
                    User adviser = a.getUser();
                    return new AdviserDTOs.Contact(adviser.getFullName(), adviser.getEmail(), adviser.getPhoneNumber(),
                            a.getProgramme().getName(), a.getLevel() == null ? "All levels" : a.getLevel().getName());
                });
        if (assigned.isPresent()) return assigned;

        // Older adviser records may predate the assignment-history table.
        return userRepository.findAll().stream()
                .filter(u -> "LEVEL_ADVISER".equalsIgnoreCase(u.getRole()) && Boolean.TRUE.equals(u.getActive()))
                .filter(u -> u.getProgramme() != null && u.getProgramme().getId().equals(programmeId))
                .filter(u -> u.getLevel() != null && u.getLevel().getId().equals(levelId))
                .findFirst()
                .map(u -> new AdviserDTOs.Contact(u.getFullName(), u.getEmail(), u.getPhoneNumber(),
                        u.getProgramme().getName(), u.getLevel().getName()));
    }

    private void endAdviser(User adviser, String actor, String reason) {

        List<AdviserAssignment> active = assignmentRepository.findActiveByUser(adviser.getId());
        if (active.isEmpty() && adviser.getProgramme() != null) {
            active = List.of(legacyRecord(adviser));
        }
        for (AdviserAssignment a : active) {
            close(a, actor, reason);
        }

        adviser.setRole("LECTURER");
        adviser.setProgramme(null);
        adviser.setLevel(null);
        userRepository.save(adviser);
    }

    private AdviserAssignment legacyRecord(User u) {
        AdviserAssignment legacy = new AdviserAssignment();
        legacy.setUser(u);
        legacy.setProgramme(u.getProgramme());
        legacy.setLevel(u.getLevel());
        legacy.setStartedAt(u.getCreatedAt() != null ? u.getCreatedAt() : LocalDateTime.now());
        legacy.setAssignedBy("recorded before history tracking");
        return legacy;
    }

    private void close(AdviserAssignment a, String actor, String reason) {
        a.setEndedAt(LocalDateTime.now());
        a.setEndedBy(actor);
        a.setEndReason(reason);
        assignmentRepository.save(a);
    }
}