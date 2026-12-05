package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.AcademicSession;
import com.kdu.csdtdas.backend.entity.Department;
import com.kdu.csdtdas.backend.entity.Level;
import com.kdu.csdtdas.backend.entity.Programme;
import com.kdu.csdtdas.backend.entity.Student;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.repository.AcademicSessionRepository;
import com.kdu.csdtdas.backend.repository.DepartmentRepository;
import com.kdu.csdtdas.backend.repository.LevelRepository;
import com.kdu.csdtdas.backend.repository.ProgrammeRepository;
import com.kdu.csdtdas.backend.repository.StudentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class StudentService {

    private final StudentRepository studentRepository;
    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final ProgrammeRepository programmeRepository;
    private final LevelRepository levelRepository;
    private final AcademicSessionRepository academicSessionRepository;
    private final StudentLevelHistoryService studentLevelHistoryService;

    public StudentService(
            StudentRepository studentRepository,
            UserRepository userRepository,
            DepartmentRepository departmentRepository,
            ProgrammeRepository programmeRepository,
            LevelRepository levelRepository,
            AcademicSessionRepository academicSessionRepository,
            StudentLevelHistoryService studentLevelHistoryService
    ) {
        this.studentRepository = studentRepository;
        this.userRepository = userRepository;
        this.departmentRepository = departmentRepository;
        this.programmeRepository = programmeRepository;
        this.levelRepository = levelRepository;
        this.academicSessionRepository = academicSessionRepository;
        this.studentLevelHistoryService = studentLevelHistoryService;
    }

    public Student createStudent(
            String matricNumber,
            String fullName,
            String phoneNumber,
            Long departmentId,
            Long programmeId,
            Long levelId,
            Long academicSessionId
    ) {

        if (matricNumber == null || matricNumber.isBlank()) {
            throw new IllegalArgumentException("Matric number is required.");
        }

        if (fullName == null || fullName.isBlank()) {
            throw new IllegalArgumentException("Student name is required.");
        }

        if (studentRepository.existsByMatricNumber(matricNumber.trim())) {
            throw new IllegalArgumentException(
                    "A student with this matric number already exists."
            );
        }

        Department department = departmentRepository.findById(departmentId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Department not found.")
                );

        Programme programme = programmeRepository.findById(programmeId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Programme not found.")
                );

        Level level = levelRepository.findById(levelId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Level not found.")
                );

        AcademicSession academicSession =
                academicSessionRepository.findById(academicSessionId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Academic session not found."
                                )
                        );

        if (!programme.getDepartment().getId().equals(department.getId())) {
            throw new IllegalArgumentException(
                    "The selected programme does not belong to the selected department."
            );
        }

        Student student = new Student();

        student.setMatricNumber(matricNumber.trim());
        student.setFullName(fullName.trim());
        student.setPhoneNumber(phoneNumber);
        student.setDepartment(department);
        student.setProgramme(programme);
        student.setLevel(level);
        student.setAcademicSession(academicSession);
        student.setAdmissionSession(academicSession);
        student.setStatus("ACTIVE");

        Student saved = studentRepository.save(student);
        studentLevelHistoryService.recordSnapshot(saved);
        return saved;
    }

    @Transactional(readOnly = true)
    public Student getStudent(Long studentId) {

        return studentRepository.findByIdWithDetails(studentId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Student not found.")
                );
    }

    @Transactional(readOnly = true)
    public Student getStudentByMatricNumber(String matricNumber) {

        return studentRepository.findByMatricNumber(matricNumber.trim())
                .orElseThrow(() ->
                        new IllegalArgumentException("Student not found.")
                );
    }

    @Transactional(readOnly = true)
    public List<Student> getAllStudents() {
        return studentRepository.findAllWithDetails();
    }

    public Student updateStudentLevel(
            Long studentId,
            Long levelId
    ) {

        Student student = getStudent(studentId);

        Level level = levelRepository.findById(levelId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Level not found.")
                );

        student.setLevel(level);

        Student saved = studentRepository.save(student);
        studentLevelHistoryService.recordSnapshot(saved);
        return saved;
    }

    public Student updateStudentProgramme(
            Long studentId,
            Long programmeId
    ) {

        Student student = getStudent(studentId);

        Programme programme = programmeRepository.findById(programmeId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Programme not found.")
                );

        if (!programme.getDepartment().getId()
                .equals(student.getDepartment().getId())) {

            throw new IllegalArgumentException(
                    "The selected programme does not belong to the student's department."
            );
        }

        student.setProgramme(programme);

        Student saved = studentRepository.save(student);
        studentLevelHistoryService.recordSnapshot(saved);
        return saved;
    }

    public Student setAdmissionSession(
            Long studentId,
            Long academicSessionId
    ) {

        Student student = getStudent(studentId);

        AcademicSession admissionSession =
                academicSessionRepository.findById(academicSessionId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Academic session not found."
                                )
                        );

        student.setAdmissionSession(admissionSession);

        return studentRepository.save(student);
    }

    /**
     * Safely releases a student's login so the student can register again.
     * The user row is retained (inactive) to preserve audit/history references;
     * only the login links and unique email are released. Academic and FYP records
     * are deliberately untouched.
     */
    public String unlinkStudentAccount(Long studentId) {
        Student student = getStudent(studentId);
        java.util.Map<Long, User> linkedUsers = new java.util.LinkedHashMap<>();
        if (student.getUser() != null) linkedUsers.put(student.getUser().getId(), student.getUser());
        userRepository.findFirstByStudent_Id(studentId)
                .ifPresent(user -> linkedUsers.put(user.getId(), user));

        if (linkedUsers.isEmpty()) {
            throw new IllegalArgumentException("This student has no linked login account.");
        }

        for (User user : linkedUsers.values()) {
            if (user.getStudent() != null && !user.getStudent().getId().equals(studentId)) {
                throw new IllegalStateException("The linked login points to a different student. No changes were made.");
            }
        }

        for (User user : linkedUsers.values()) {
            user.setActive(false);
            user.setStudent(null);
            user.setEmail(null);
            // Release the old unique username as well, so the student can reuse it.
            // Keep the inactive user row for historical references and audit integrity.
            user.setUsername("released_student_" + studentId + "_" + user.getId());
            userRepository.save(user);
        }
        student.setUser(null);
        studentRepository.save(student);
        return "Login released. The old account was disabled; the official student record and academic/project records were preserved.";
    }

    public Student deactivateStudent(Long studentId) {

        Student student = getStudent(studentId);

        student.setStatus("INACTIVE");

        return studentRepository.save(student);
    }

    public Student activateStudent(Long studentId) {

        Student student = getStudent(studentId);

        student.setStatus("ACTIVE");

        return studentRepository.save(student);
    }
}