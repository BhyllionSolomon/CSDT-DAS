package com.kdu.csdtdas.backend.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/admin/student-test-data")
public class AdminStudentTestDataController {
    private final JdbcTemplate jdbc;

    public AdminStudentTestDataController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping
    public List<Map<String, Object>> search(@RequestParam String search) {
        if (search == null || search.trim().length() < 2) return List.of();
        String term = "%" + search.trim().toLowerCase() + "%";
        return jdbc.queryForList("""
            SELECT s.id, s.matric_number AS "matricNumber", s.full_name AS "fullName",
                   s.status, p.code AS "programmeCode", l.code AS "levelCode",
                   COALESCE(u1.username, u2.username) AS username,
                   COALESCE(u1.email, u2.email) AS email,
                   COALESCE(u1.id, u2.id) AS "userId"
            FROM students s
            LEFT JOIN programmes p ON p.id = s.programme_id
            LEFT JOIN levels l ON l.id = s.level_id
            LEFT JOIN users u1 ON u1.id = s.user_id
            LEFT JOIN users u2 ON u2.student_id = s.id
            WHERE (LOWER(s.full_name) LIKE '%ore%fatokun%' OR LOWER(s.full_name) LIKE '%fatokun%ore%' OR LOWER(REPLACE(s.full_name,' ','')) LIKE '%orefatokun%')
              AND (LOWER(s.full_name) LIKE ? OR LOWER(s.matric_number) LIKE ?
               OR LOWER(COALESCE(u1.username,u2.username,'')) LIKE ?
               OR LOWER(COALESCE(u1.email,u2.email,'')) LIKE ?)
            ORDER BY s.full_name LIMIT 30
            """, term, term, term, term);
    }

    @GetMapping("/{studentId}")
    public Map<String, Object> preview(@PathVariable Long studentId) {
        Map<String, Object> student = jdbc.queryForMap("""
            SELECT s.id, s.matric_number AS "matricNumber", s.full_name AS "fullName",
                   COALESCE(u1.username,u2.username) AS username,
                   COALESCE(u1.email,u2.email) AS email,
                   COALESCE(u1.id,u2.id) AS "userId"
            FROM students s LEFT JOIN users u1 ON u1.id=s.user_id
            LEFT JOIN users u2 ON u2.student_id=s.id WHERE s.id=? AND (LOWER(s.full_name) LIKE '%ore%fatokun%' OR LOWER(s.full_name) LIKE '%fatokun%ore%' OR LOWER(REPLACE(s.full_name,' ','')) LIKE '%orefatokun%')
            """, studentId);
        Long uid = student.get("userId") == null ? null : ((Number) student.get("userId")).longValue();
        student.put("accountLinked", uid != null);
        student.put("supervisionRecords", count("SELECT COUNT(*) FROM project_supervisions WHERE student_id=?", studentId));
        student.put("activationCodes", count("SELECT COUNT(*) FROM student_activation_codes WHERE student_id=?", studentId));
        student.put("pendingSignups", count("SELECT COUNT(*) FROM pending_signups WHERE student_id=?", studentId));
        student.put("fypWorkSessions", count("SELECT COUNT(*) FROM final_year_project_work_sessions WHERE student_id=?", studentId));
        return student;
    }

    private int count(String sql, Long id) {
        Integer value = jdbc.queryForObject(sql, Integer.class, id);
        return value == null ? 0 : value;
    }
    @DeleteMapping("/{studentId}")
    @Transactional
    public Map<String, Object> deleteTestData(@PathVariable Long studentId) {
        Map<String, Object> student = jdbc.queryForMap("""
            SELECT s.id, s.matric_number, s.full_name, s.user_id,
                   COALESCE(u1.id,u2.id) AS linked_user_id
            FROM students s
            LEFT JOIN users u1 ON u1.id=s.user_id
            LEFT JOIN users u2 ON u2.student_id=s.id
            WHERE s.id=? AND (LOWER(s.full_name) LIKE '%ore%fatokun%' OR LOWER(s.full_name) LIKE '%fatokun%ore%' OR LOWER(REPLACE(s.full_name,' ','')) LIKE '%orefatokun%')
            """, studentId);
        Long userId = ((Number) student.get("linked_user_id")) == null ? null :
                ((Number) student.get("linked_user_id")).longValue();

        // Remove records belonging to this student's project workspace only.
        jdbc.update("DELETE FROM project_meetings WHERE supervision_id IN (SELECT id FROM project_supervisions WHERE student_id=?)", studentId);
        jdbc.update("DELETE FROM final_year_project_supervision_activities WHERE supervision_id IN (SELECT id FROM project_supervisions WHERE student_id=?)", studentId);
        if (userId != null) {
            jdbc.update("DELETE FROM project_student_messages WHERE supervision_id IN (SELECT id FROM project_supervisions WHERE student_id=?) OR sender_id=? OR recipient_id=?", studentId, userId, userId);
            jdbc.update("DELETE FROM project_peer_messages WHERE sender_id=? OR recipient_id=?", userId, userId);
            jdbc.update("DELETE FROM project_coordinator_messages WHERE sender_id=? OR recipient_id=?", userId, userId);
        } else {
            jdbc.update("DELETE FROM project_student_messages WHERE supervision_id IN (SELECT id FROM project_supervisions WHERE student_id=?)", studentId);
        }
        jdbc.update("DELETE FROM project_coordinator_student_ratings WHERE supervision_id IN (SELECT id FROM project_supervisions WHERE student_id=?)", studentId);
        // Keep project_supervisions: it is the student's allocation to the supervisor.
        // Removing the test workspace must not unassign the student.


        jdbc.update("DELETE FROM final_year_project_journal_entries WHERE session_id IN (SELECT id FROM final_year_project_work_sessions WHERE student_id=?)", studentId);
        jdbc.update("DELETE FROM final_year_project_work_sessions WHERE student_id=?", studentId);
        jdbc.update("DELETE FROM student_activation_codes WHERE student_id=?", studentId);
        jdbc.update("DELETE FROM pending_signups WHERE student_id=?", studentId);

        jdbc.update("DELETE FROM final_year_project_evidence WHERE access_id IN (SELECT id FROM final_year_project_access WHERE student_id=?)", studentId);
        jdbc.update("DELETE FROM final_year_project_access WHERE student_id=?", studentId);

        if (userId != null) {
            // Retain referential integrity for unrelated audit/history rows, but permanently disable
            // this test login and detach its personal contact details from the student profile.
            jdbc.update("DELETE FROM user_roles WHERE user_id=?", userId);
            jdbc.update("""
                UPDATE users SET username=?, email=NULL, phone_number=NULL, full_name='Removed test account',
                    role='DISABLED', active=FALSE, password=?, student_id=NULL,
                    programme_id=NULL, level_id=NULL WHERE id=?
                """, "disabled_student_" + userId, UUID.randomUUID().toString(), userId);
            jdbc.update("UPDATE students SET user_id=NULL WHERE id=?", studentId);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("studentId", studentId);
        result.put("matricNumber", student.get("matric_number"));
        result.put("fullName", student.get("full_name"));
        result.put("accountDisabled", userId != null);
        result.put("message", "Ore Fatokun’s test login and test workspace activity were removed. His official student profile and project allocation were preserved.");
        return result;
    }
}