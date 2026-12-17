package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.CourseAllocationRepository;
import com.kdu.csdtdas.backend.repository.CourseRegistrationRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TeachingAccessService {

    private final CourseAllocationRepository allocationRepository;
    private final CourseRegistrationRepository registrationRepository;
    private final StudentRepository studentRepository;

    public TeachingAccessService(
            CourseAllocationRepository allocationRepository,
            CourseRegistrationRepository registrationRepository,
            StudentRepository studentRepository
    ) {
        this.allocationRepository = allocationRepository;
        this.registrationRepository = registrationRepository;
        this.studentRepository = studentRepository;
    }

    public boolean isPrivileged(User user) {
        return user.getRoles().contains("HOD") || user.getRoles().contains("ADMIN");
    }

    /** True for the H.O.D/admin, or any lecturer who has claimed this exact course slot. */
    public boolean canTeach(User user, Long courseId, Long sessionId, String semester) {
        if (isPrivileged(user)) return true;

        String sem = semester == null ? "" : semester.trim().toUpperCase();

        return allocationRepository.findForCourse(courseId, sessionId, sem).stream()
                .anyMatch(a -> a.getLecturer() != null && a.getLecturer().getId().equals(user.getId()));
    }

    public boolean isInActiveCourseCohort(User user, Long courseId, Long sessionId) {
        return user.getStudent() != null
                && studentRepository.existsActiveStudentInCourseCohort(
                        user.getStudent().getId(), courseId, sessionId
                );
    }

    public boolean canAccessCourseAsStudent(User user, Long courseId, Long sessionId, String semester) {
        return isRegistered(user, courseId, sessionId, semester)
                || isInActiveCourseCohort(user, courseId, sessionId);
    }

    public void requireTeachingRights(User user, Long courseId, Long sessionId, String semester) {
        if (!canTeach(user, courseId, sessionId, semester)) {
            throw new IllegalArgumentException(
                    "You are not assigned to teach this course for the selected session and semester."
            );
        }
    }

    public boolean isRegistered(User user, Long courseId, Long sessionId, String semester) {
        if (user.getStudent() == null) return false;

        return registrationRepository.existsByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
                user.getStudent().getId(), courseId, sessionId, semester
        );
    }
}