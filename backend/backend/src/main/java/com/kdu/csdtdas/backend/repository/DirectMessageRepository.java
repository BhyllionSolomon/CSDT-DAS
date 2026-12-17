package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.DirectMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface DirectMessageRepository extends JpaRepository<DirectMessage, Long> {
    @Query("select m from DirectMessage m join fetch m.sender join fetch m.recipient where (m.sender.id=:a and m.recipient.id=:b) or (m.sender.id=:b and m.recipient.id=:a) order by m.createdAt asc")
    List<DirectMessage> conversation(@Param("a") Long a, @Param("b") Long b);
    @Query("select m from DirectMessage m join fetch m.sender join fetch m.recipient where m.sender.id=:id or m.recipient.id=:id order by m.createdAt desc")
    List<DirectMessage> allForUser(@Param("id") Long id);
}