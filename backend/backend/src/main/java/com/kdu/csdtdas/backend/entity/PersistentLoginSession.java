package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "persistent_login_sessions", indexes = {
    @Index(name = "idx_persistent_login_hash", columnList = "token_hash", unique = true),
    @Index(name = "idx_persistent_login_user", columnList = "user_id")
})
public class PersistentLoginSession {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id", nullable = false)
    private User user;
    @Column(name = "token_hash", nullable = false, unique = true, length = 64) private String tokenHash;
    @Column(nullable = false) private LocalDateTime expiresAt;
    private LocalDateTime revokedAt;
    @Column(nullable = false) private LocalDateTime createdAt;
    public PersistentLoginSession() {}
    @PrePersist public void prePersist() { if (createdAt == null) createdAt = LocalDateTime.now(); }
    public Long getId(){return id;}
    public User getUser(){return user;} public void setUser(User v){user=v;}
    public String getTokenHash(){return tokenHash;} public void setTokenHash(String v){tokenHash=v;}
    public LocalDateTime getExpiresAt(){return expiresAt;} public void setExpiresAt(LocalDateTime v){expiresAt=v;}
    public LocalDateTime getRevokedAt(){return revokedAt;} public void setRevokedAt(LocalDateTime v){revokedAt=v;}
    public LocalDateTime getCreatedAt(){return createdAt;}
}
