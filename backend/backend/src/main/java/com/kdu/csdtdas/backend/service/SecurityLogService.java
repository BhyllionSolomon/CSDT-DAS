package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.SecurityLogRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class SecurityLogService {

    public record Event(String at, String username, String role, String ip, String action, String detail) {}
    public record DatabaseChange(String at, String actor, String roles, String ip, String requestPath,
                                 String entityName, String entityId, String operation,
                                 String beforeValues, String afterValues, String changedFields) {}

    private final SecurityLogRepository repository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbc;

    public SecurityLogService(SecurityLogRepository repository, UserRepository userRepository, JdbcTemplate jdbc) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.jdbc = jdbc;
    }

    private void requireAuditAccess(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        if (user.getRoles().stream().noneMatch(Set.of("HOD", "ADMIN")::contains)) {
            throw new IllegalArgumentException("Only the H.O.D or an admin can see the system audit log.");
        }
    }

    public List<Event> recent(String username) {
        requireAuditAccess(username);
        return repository.findAll(PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "occurredAt")))
                .getContent().stream()
                .map(e -> new Event(String.valueOf(e.getOccurredAt()), e.getUsername(), e.getRole(),
                        e.getIp(), e.getAction(), e.getDetail()))
                .toList();
    }

    public List<DatabaseChange> databaseChanges(String username) {
        requireAuditAccess(username);
        return jdbc.query("""
                SELECT occurred_at, actor, roles, ip, request_path, entity_name, entity_id,
                       operation, before_values, after_values, changed_fields
                FROM data_change_audit
                ORDER BY occurred_at DESC, id DESC
                LIMIT 1000
                """, (rs, row) -> new DatabaseChange(
                String.valueOf(rs.getObject("occurred_at", java.time.LocalDateTime.class)),
                rs.getString("actor"), rs.getString("roles"), rs.getString("ip"),
                rs.getString("request_path"), rs.getString("entity_name"), rs.getString("entity_id"),
                rs.getString("operation"), rs.getString("before_values"),
                rs.getString("after_values"), rs.getString("changed_fields")
        ));
    }
}
