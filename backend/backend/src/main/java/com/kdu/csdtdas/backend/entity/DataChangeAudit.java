package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Append-only row-level audit snapshot. The Hibernate event listener writes to this
 * table in the same database transaction as the business change.
 */
@Entity
@Table(name = "data_change_audit", indexes = {
        @Index(name = "idx_data_change_audit_time", columnList = "occurred_at"),
        @Index(name = "idx_data_change_audit_actor", columnList = "actor"),
        @Index(name = "idx_data_change_audit_entity", columnList = "entity_name, entity_id")
})
public class DataChangeAudit {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "occurred_at", nullable = false)
    private LocalDateTime occurredAt;

    @Column(nullable = false, length = 120)
    private String actor;

    @Column(nullable = false, length = 500)
    private String roles;

    @Column(length = 80)
    private String ip;

    @Column(name = "request_path", length = 500)
    private String requestPath;

    @Column(name = "entity_name", nullable = false, length = 180)
    private String entityName;

    @Column(name = "entity_id", nullable = false, length = 180)
    private String entityId;

    @Column(nullable = false, length = 12)
    private String operation;

    @Column(name = "before_values", columnDefinition = "text")
    private String beforeValues;

    @Column(name = "after_values", columnDefinition = "text")
    private String afterValues;

    @Column(name = "changed_fields", columnDefinition = "text")
    private String changedFields;

    public DataChangeAudit() {}
    @PrePersist
    public void prePersist() { if (occurredAt == null) occurredAt = LocalDateTime.now(); }
    public Long getId() { return id; }
}
