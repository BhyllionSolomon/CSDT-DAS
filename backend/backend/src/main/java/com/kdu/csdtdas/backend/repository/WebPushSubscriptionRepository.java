package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.WebPushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface WebPushSubscriptionRepository extends JpaRepository<WebPushSubscription, Long> {
    List<WebPushSubscription> findAllByUser_Id(Long userId);
    Optional<WebPushSubscription> findByEndpointHash(String endpointHash);
    void deleteByEndpointHashAndUser_Id(String endpointHash, Long userId);
    void deleteByIdAndUser_Id(Long id, Long userId);
}
