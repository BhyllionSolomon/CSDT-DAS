package com.kdu.csdtdas.backend.config;

import com.kdu.csdtdas.backend.util.JwtUtil;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.service.SecurityAuditService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.stream.Stream;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;
    private final SecurityAuditService securityAuditService;

    public JwtAuthFilter(JwtUtil jwtUtil, UserRepository userRepository, SecurityAuditService securityAuditService) {
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
        this.securityAuditService = securityAuditService;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {

        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith("Bearer ")) {

            String token = header.substring(7);

            if (jwtUtil.isTokenValid(token)) {

                String username = jwtUtil.extractUsername(token);
                var user = userRepository.findByUsername(username).orElse(null);
                if (user != null && Boolean.TRUE.equals(user.getActive())) {
                    List<String> roles = user.getRoles().stream().toList();
                    var authToken = new UsernamePasswordAuthenticationToken(
                            username,
                            null,
                            roles.stream().filter(r -> r != null && !r.isBlank()).distinct()
                                    .map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList()
                    );
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                }
            }
        }

        try {
            filterChain.doFilter(request, response);
        } finally {
            String method = request.getMethod();
            String uri = request.getRequestURI();
            boolean changesData = "POST".equals(method) || "PUT".equals(method)
                    || "PATCH".equals(method) || "DELETE".equals(method);
            boolean excluded = uri.startsWith("/api/auth/")
                    || uri.equals("/api/payments/paystack/webhook")
                    || uri.startsWith("/api/security-log");
            var authentication = SecurityContextHolder.getContext().getAuthentication();
            if (changesData && !excluded && authentication != null && authentication.isAuthenticated()
                    && !"anonymousUser".equals(authentication.getPrincipal())) {
                String username = authentication.getName();
                String role = authentication.getAuthorities().stream()
                        .map(a -> {
                            String authority = a.getAuthority();
                            return authority.startsWith("ROLE_") ? authority.substring(5) : authority;
                        })
                        .sorted().findFirst().orElse("USER");
                String ip = request.getRemoteAddr();
                String detail = method + " " + uri + " | HTTP " + response.getStatus();
                securityAuditService.record(username, role, ip, "DATA_CHANGE", detail);
            }
        }
    }
}