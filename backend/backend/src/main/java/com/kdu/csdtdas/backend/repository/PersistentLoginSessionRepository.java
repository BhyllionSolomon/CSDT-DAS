package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.PersistentLoginSession;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PersistentLoginSessionRepository extends JpaRepository<PersistentLoginSession, Long> {
    Optional<PersistentLoginSession> findByTokenHashAndRevokedAtIsNull(String tokenHash);
}
