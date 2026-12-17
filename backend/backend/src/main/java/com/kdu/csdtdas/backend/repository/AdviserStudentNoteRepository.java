package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.AdviserStudentNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AdviserStudentNoteRepository extends JpaRepository<AdviserStudentNote, Long> {
    List<AdviserStudentNote> findByStudentIdInOrderByUpdatedAtDesc(List<Long> studentIds);
    List<AdviserStudentNote> findByStudentIdAndAdviserUsernameOrderByUpdatedAtDesc(Long studentId, String adviserUsername);
}