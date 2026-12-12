package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.WebPushNotificationService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/push")
public class WebPushController {
    private final WebPushNotificationService service;

    public WebPushController(WebPushNotificationService service) {
        this.service = service;
    }

    @GetMapping("/public-key")
    public Map<String, Object> publicKey() {
        return service.publicConfiguration();
    }

    @PostMapping("/subscriptions")
    public Map<String, String> subscribe(@RequestBody WebPushNotificationService.SubscriptionRequest request,
                                         Authentication authentication) {
        service.subscribe(authentication.getName(), request);
        return Map.of("message", "This device is now registered for CSDT-DAS notifications.");
    }

    @PostMapping("/test")
    public Map<String, Object> test(@RequestBody WebPushNotificationService.SubscriptionRequest request,
                                    Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED, "You must be signed in.");
        }
        return service.testCurrentDevice(authentication.getName(), request == null ? null : request.endpoint());
    }

    @DeleteMapping("/subscriptions")
    public Map<String, String> unsubscribe(@RequestBody WebPushNotificationService.UnsubscribeRequest request,
                                           Authentication authentication) {
        service.unsubscribe(authentication.getName(), request);
        return Map.of("message", "Notifications have been disabled for this device.");
    }
}
