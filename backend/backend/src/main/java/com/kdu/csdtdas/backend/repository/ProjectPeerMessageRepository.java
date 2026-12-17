package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectPeerMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ProjectPeerMessageRepository extends JpaRepository<ProjectPeerMessage, Long> {
    @Query("""
        SELECT m FROM ProjectPeerMessage m
        WHERE m.academicSession.id = :sessionId
          AND ((m.sender.id = :first AND m.recipient.id = :second)
            OR (m.sender.id = :second AND m.recipient.id = :first))
        ORDER BY m.createdAt ASC
    """)
    List<ProjectPeerMessage> conversation(@Param("sessionId") Long sessionId,
        @Param("first") Long first, @Param("second") Long second);
}
