package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import com.kdu.csdtdas.backend.service.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/adviser-monitoring")
public class AdviserStudentMonitoringController {
    public record NoteRequest(Long studentId, String academicSession, String category, String note, String status) {}
    public record NoteView(Long id, Long studentId, String matricNumber, String studentName, String programme,
        String level, String academicSession, String category, String note, String status,
        String adviserUsername, LocalDateTime createdAt, LocalDateTime updatedAt) {}
    private final AdviserStudentNoteRepository notes;
    private final StudentRepository students;
    private final AdviserAssignmentRepository assignments;
    private final UserService users;
    public AdviserStudentMonitoringController(AdviserStudentNoteRepository n, StudentRepository s,
        AdviserAssignmentRepository a, UserService u) { notes=n; students=s; assignments=a; users=u; }

    @GetMapping("/students")
    @Transactional(readOnly = true)
    public List<Map<String,Object>> students(Authentication auth) {
        return cohort(current(auth)).stream().map(student -> {
            Map<String,Object> row = new LinkedHashMap<>();
            row.put("id", student.getId());
            row.put("matricNumber", student.getMatricNumber());
            row.put("fullName", student.getFullName());
            row.put("programmeName", student.getProgramme()==null ? "" : student.getProgramme().getName());
            row.put("levelName", student.getLevel()==null ? "" : student.getLevel().getName());
            return row;
        }).toList();
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<NoteView> list(Authentication auth) {
        User user=current(auth);
        List<Student> cohort=cohort(user);
        List<Long> ids=cohort.stream().map(Student::getId).toList();
        if (ids.isEmpty()) return List.of();
        return notes.findByStudentIdInOrderByUpdatedAtDesc(ids).stream().map(this::view).toList();
    }
    @PostMapping
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    public NoteView create(@RequestBody NoteRequest body, Authentication auth) {
        User user=current(auth);
        Student student=students.findById(body.studentId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!cohort(user).stream().anyMatch(s -> s.getId().equals(student.getId())))
            throw new AccessDeniedException("Student is outside your assigned programme and level.");
        if (body.note()==null || body.note().isBlank() || body.note().length()>4000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter a note of up to 4,000 characters.");
        AdviserStudentNote n=new AdviserStudentNote(); n.setStudent(student);
        n.setAcademicSession(body.academicSession()==null || body.academicSession().isBlank() ? "2026/2027" : body.academicSession().trim());
        String category=body.category()==null ? "OTHER" : body.category().trim().toUpperCase();
        if (!Set.of("MISSING_COURSE","CARRYOVER","REGISTRATION_CHALLENGE","TIMETABLE_CLASH","POOR_TEST_RESULT","MISSING_RESULT","ATTENDANCE","OTHER").contains(category))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid monitoring category.");
        String status=body.status()==null ? "OPEN" : body.status().trim().toUpperCase();
        if (!Set.of("OPEN","IN_PROGRESS","RESOLVED").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid follow-up status.");
        n.setCategory(category); n.setNote(body.note().trim()); n.setStatus(status);
        n.setAdviserUsername(user.getUsername());
        return view(notes.save(n));
    }
    @PutMapping("/{id}")
    @Transactional
    public NoteView update(@PathVariable Long id, @RequestBody NoteRequest body, Authentication auth) {
        User user=current(auth); AdviserStudentNote n=notes.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!cohort(user).stream().anyMatch(s -> s.getId().equals(n.getStudent().getId())))
            throw new AccessDeniedException("This record is outside your adviser assignment.");
        if (body.note()!=null && !body.note().isBlank()) n.setNote(body.note().trim());
        if (body.category()!=null) n.setCategory(body.category().trim().toUpperCase());
        if (body.status()!=null) n.setStatus(body.status().trim().toUpperCase());
        return view(notes.save(n));
    }
    private User current(Authentication a) {
        if(a==null || !a.isAuthenticated()) throw new AccessDeniedException("Sign in required.");
        User u=users.getByUsername(a.getName());
        if(!u.getRoles().contains("LEVEL_ADVISER") && !u.getRoles().contains("HOD") && !u.getRoles().contains("ADMIN"))
            throw new AccessDeniedException("Only Level Advisers, HOD and Admin may access academic monitoring.");
        return u;
    }
    private List<Student> cohort(User u) {
        if(u.getRoles().contains("HOD") || u.getRoles().contains("ADMIN")) return students.findAll();
        var active=assignments.findActiveByUser(u.getId());
        if(!active.isEmpty()) return students.findAll().stream().filter(s -> active.stream().anyMatch(a ->
            s.getProgramme()!=null && s.getLevel()!=null && a.getProgramme().getId().equals(s.getProgramme().getId())
            && a.getLevel()!=null && a.getLevel().getId().equals(s.getLevel().getId()))).toList();
        if(u.getProgramme()==null || u.getLevel()==null) return List.of();
        return students.findAll().stream().filter(s -> s.getProgramme()!=null && s.getLevel()!=null
            && s.getProgramme().getId().equals(u.getProgramme().getId()) && s.getLevel().getId().equals(u.getLevel().getId())).toList();
    }
    private NoteView view(AdviserStudentNote n) {
        Student s=n.getStudent();
        return new NoteView(n.getId(),s.getId(),s.getMatricNumber(),s.getFullName(),
            s.getProgramme()==null?"":s.getProgramme().getName(),s.getLevel()==null?"":s.getLevel().getName(),
            n.getAcademicSession(),n.getCategory(),n.getNote(),n.getStatus(),n.getAdviserUsername(),n.getCreatedAt(),n.getUpdatedAt());
    }
}
