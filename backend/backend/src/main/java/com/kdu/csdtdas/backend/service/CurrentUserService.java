package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.dto.CurrentUserResponse;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.repository.StaffProfileRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class CurrentUserService {

    private final UserRepository userRepository;
    private final CourseAllocationRepository allocationRepository;
    private final StaffProfileRepository profileRepository;

    public CurrentUserService(UserRepository userRepository, CourseAllocationRepository allocationRepository,
            StaffProfileRepository profileRepository) {
        this.userRepository = userRepository;
        this.allocationRepository = allocationRepository;
        this.profileRepository = profileRepository;
    }

    public CurrentUserResponse build(String username) {

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));

        CurrentUserResponse r = new CurrentUserResponse();
        r.setId(user.getId());
        r.setUsername(user.getUsername());
        r.setFullName(user.getFullName());
        r.setEmail(user.getEmail());
        r.setRole(user.getRole());
        r.setRoles(user.getRoles());
        boolean hodOrAdmin = user.getRoles().stream().anyMatch(role -> "HOD".equalsIgnoreCase(role) || "ADMIN".equalsIgnoreCase(role));
        var staffProfile = profileRepository.findByUserId(user.getId()).orElse(null);
        boolean projectCoordinator = staffProfile != null && staffProfile.isProjectCoordinator();
        boolean assistantCoordinator = staffProfile != null && staffProfile.isAssistantCoordinator();
        r.setProjectCoordinator(projectCoordinator);
        r.setAssistantCoordinator(assistantCoordinator);
        r.setDepartmentProjectOversight(hodOrAdmin || projectCoordinator || assistantCoordinator);

        if (user.getProgramme() != null) {
            r.setProgrammeId(user.getProgramme().getId());
            r.setProgrammeName(user.getProgramme().getName());
        }
        if (user.getLevel() != null) {
            r.setLevelId(user.getLevel().getId());
            r.setLevelName(user.getLevel().getName());
        }

        Student s = user.getStudent();
        if (s != null) {
            r.setStudentId(s.getId());
            r.setMatricNumber(s.getMatricNumber());

            // A student's programme and level come from their student record.
            if (s.getProgramme() != null) {
                r.setProgrammeId(s.getProgramme().getId());
                r.setProgrammeName(s.getProgramme().getName());
            }
            if (s.getLevel() != null) {
                r.setLevelId(s.getLevel().getId());
                r.setLevelName(s.getLevel().getName());
            }
        }

        boolean privileged = user.getRoles().stream().anyMatch(role -> List.of("HOD", "ADMIN", "LEVEL_ADVISER").contains(role));
        r.setAssigned(privileged || !allocationRepository.findByLecturerId(user.getId()).isEmpty());

        return r;
    }
}