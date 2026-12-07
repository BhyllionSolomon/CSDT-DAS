package com.kdu.csdtdas.backend.config;

import com.kdu.csdtdas.backend.service.RegistrationClearanceService;
import com.kdu.csdtdas.backend.service.FinalYearProjectAccessService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Keeps a student out of materials, online classes, results and analytics until the H.O.D
 * has approved their registration. Does nothing while the lock is switched off.
 */
@Component
public class RegistrationGateFilter extends OncePerRequestFilter {

    private static final List<String> LOCKED_AREAS = List.of(
            "/api/materials", "/api/online-classes", "/api/results",
            "/api/self-results", "/api/analytics", "/api/reports"
    );

    private final RegistrationClearanceService clearanceService;
    private final FinalYearProjectAccessService finalYearProjectAccess;

    public RegistrationGateFilter(RegistrationClearanceService clearanceService,
                                  FinalYearProjectAccessService finalYearProjectAccess) {
        this.clearanceService = clearanceService;
        this.finalYearProjectAccess = finalYearProjectAccess;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain
    ) throws ServletException, IOException {

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        if (auth != null && auth.isAuthenticated() && isStudent(auth)
                && clearanceService.requiresFullActivation(auth.getName())
                && !isActivationEndpoint(request.getRequestURI())
                && !(isFypArea(request.getRequestURI()) && finalYearProjectAccess.fypModuleActivated(auth.getName()))) {
            response.setStatus(HttpStatus.FORBIDDEN.value());
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"FULL_APPLICATION_ACTIVATION_REQUIRED\",\"message\":\"Your full CSDT-DAS access is not activated. Enter the code issued by your Level Adviser on the Application Activation page. FYP access remains separate.\"}");
            return;
        }

        if (auth != null && auth.isAuthenticated() && isStudent(auth)
                && isFypArea(request.getRequestURI()) && !isFypAccessStatusEndpoint(request.getRequestURI())
                && !finalYearProjectAccess.fypModuleActivated(auth.getName())) {
            response.setStatus(HttpStatus.FORBIDDEN.value());
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"FYP_ACTIVATION_REQUIRED\",\"message\":\"Your Final Year Project workspace is locked. Enter the separate FYP activation code issued by your allocated project supervisor.\"}");
            return;
        }

        if (auth != null && auth.isAuthenticated() && isStudent(auth) && isLocked(request.getRequestURI())) {
            if (!finalYearProjectAccess.paymentCleared(auth.getName())
                    && !clearanceService.studentIsCleared(auth.getName())) {
                response.setStatus(HttpStatus.FORBIDDEN.value());
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.setContentType("application/json");
                response.getWriter().write(
                        "{\"code\":\"REGISTRATION_NOT_APPROVED\",\"message\":"
                                + "\"Your course registration has not been approved by the H.O.D yet. "
                                + "Open Course Registration to see what to do next.\"}"
                );
                return;
            }
        }

        chain.doFilter(request, response);
    }

    private boolean isStudent(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> "ROLE_STUDENT".equals(a.getAuthority()));
    }

    private boolean isActivationEndpoint(String uri) {
        return uri.startsWith("/api/auth/")
                || uri.startsWith("/api/account/")
                || "/api/clearance/mine".equals(uri)
                || "/api/clearance/activate".equals(uri)
                || "/api/final-year-project/access/mine".equals(uri)
                || "/api/final-year-project/access/activate".equals(uri)
                || "/api/academic-sessions/ca/presentations/mine".equals(uri);
    }

    private boolean isFypArea(String uri) {
        return uri.equals("/api/project-suite") || uri.startsWith("/api/project-suite/")
                || uri.equals("/api/final-year-project") || uri.startsWith("/api/final-year-project/");
    }

    private boolean isFypAccessStatusEndpoint(String uri) {
        return "/api/final-year-project/access/mine".equals(uri)
                || "/api/final-year-project/access/activate".equals(uri);
    }

    private boolean isLocked(String uri) {
        for (String area : LOCKED_AREAS) {
            if (uri.equals(area) || uri.startsWith(area + "/")) return true;
        }
        return false;
    }
}