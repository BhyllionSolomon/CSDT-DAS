package com.kdu.csdtdas.backend.config;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.Arrays;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    // Lab Officers and Technical Staff are deliberately NOT in this list.
    private static final String[] ACADEMIC =
            {"HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER", "STUDENT"};

    private static final String[] RESULT_WRITERS =
            {"HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER"};

    private final JwtAuthFilter jwtAuthFilter;
    private final AuthRateLimitFilter authRateLimitFilter;
    private final AccessControlFilter accessControlFilter;
    private final RegistrationGateFilter registrationGateFilter;

    public SecurityConfig(
            JwtAuthFilter jwtAuthFilter,
            AuthRateLimitFilter authRateLimitFilter,
            AccessControlFilter accessControlFilter,
            RegistrationGateFilter registrationGateFilter
    ) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.authRateLimitFilter = authRateLimitFilter;
        this.accessControlFilter = accessControlFilter;
        this.registrationGateFilter = registrationGateFilter;
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origin:http://localhost:5173}") String allowedOrigins) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(Arrays.stream(allowedOrigins.split(",")).map(String::trim)
                .filter(origin -> !origin.isBlank()).toList());
        config.setAllowedMethods(java.util.List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(java.util.List.of("Authorization", "Content-Type", "Accept", "Origin", "Cache-Control", "Pragma"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public ObjectMapper objectMapper() {
        return new ObjectMapper();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {

        http
                .csrf(csrf -> csrf.disable())
                // This application authenticates API requests with JWT only.
                // Do not expose Spring's generated in-memory user through Basic or form login.
                .httpBasic(basic -> basic.disable())
                .formLogin(form -> form.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Missing/expired login -> 401 (the frontend then returns to sign-in).
                // Logged in but not allowed -> 403.
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(auth -> auth

                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                        // Spring's own error page. Without this, every error message arrives empty.
                        .requestMatchers("/error").permitAll()

                        .requestMatchers("/api/auth/**").permitAll()

                        // Only the simple "is it running" check is public. Every other actuator page is shut.
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/actuator/**").denyAll()

                        // Every signed-in person (all roles) manages their own account.
                        .requestMatchers("/api/account/**", "/api/push/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/academic-sessions/ca/presentations/mine").hasRole("STUDENT")

                        // Destructive test-data cleanup is ADMIN-only.
                        .requestMatchers("/api/admin/student-test-data/**").hasRole("ADMIN")

                        // Nobody, including the H.O.D, can set another person's password.
                        .requestMatchers("/api/users/*/reset-password").denyAll()

                        // Own phone number (the controller checks self-or-H.O.D).
                        .requestMatchers(HttpMethod.PUT, "/api/users/*/phone").hasAnyRole(ACADEMIC)

                        // Registration clearance: students submit, the H.O.D decides.
                        .requestMatchers("/api/clearance/mine", "/api/clearance/submit", "/api/clearance/activate").hasRole("STUDENT")
                        .requestMatchers("/api/clearance/adviser/*/issue").hasRole("LEVEL_ADVISER")
                        .requestMatchers("/api/clearance/lecturer/*/issue").hasAnyRole("LECTURER", "ADJUNCT")
                        .requestMatchers("/api/clearance/form/**", "/api/clearance/assisted").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers("/api/clearance/**").hasAnyRole("HOD", "ADMIN")

                        // Final Year Project registration and independent payment clearance.
                         .requestMatchers("/api/final-year-project/access/mine", "/api/final-year-project/access/submit", "/api/final-year-project/access/activate").hasRole("STUDENT")
                        .requestMatchers("/api/final-year-project/journal/**").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.GET, "/api/final-year-project/supervision/dashboard")
                                .hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.GET, "/api/final-year-project/supervision/students/*/journal")
                                .hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.POST, "/api/final-year-project/supervision/*/activities")
                                 .hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers("/api/final-year-project/supervision/pending",
                                "/api/final-year-project/supervision/activities/*/decision").hasAnyRole("HOD", "ADMIN")
                         .requestMatchers("/api/final-year-project/access/review", "/api/final-year-project/access/eligible", "/api/final-year-project/access/*/enrol", "/api/final-year-project/access/*/evidence", "/api/final-year-project/access/*/evidence/*/download",
                                "/api/final-year-project/access/*/approve-project", "/api/final-year-project/access/*/reject-project",
                                "/api/final-year-project/access/*/clear-payment").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER")

                        // Shared direct messaging and online meetings are available to every signed-in application role.
                        // Ownership, invitation validity and meeting moderation are checked by their services.
                        .requestMatchers("/api/messages/direct", "/api/messages/direct/**", "/api/project-meetings/**")
                                .authenticated()

                        // Project supervision group: service verifies allocated supervisor/student membership.
                        .requestMatchers("/api/project-suite/group", "/api/project-suite/group/**").hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER", "STUDENT")

                        // H.O.D only
                        // Account-to-student linking is restricted to HOD, Admin and Level Adviser.
                        .requestMatchers(HttpMethod.GET, "/api/users/unlinked-students", "/api/users/unlinked-student-records").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.PUT, "/api/users/*/link-student/*").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER")
                        .requestMatchers("/api/users/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers("/api/advisers/mine").hasRole("STUDENT")
                        .requestMatchers("/api/advisers/my-assignments").hasRole("LEVEL_ADVISER")
                        .requestMatchers("/api/advisers/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/allocations", "/api/allocations/session/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/allocations/my-options").hasAnyRole("LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.GET, "/api/allocations/lecturer/**").hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers("/api/allocations/docx/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers("/api/allocations/offer").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers("/api/allocations/add-lecturer").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/allocations/*/link/*").hasAnyRole("HOD", "ADMIN")
                        // A lecturer may release only their own claim; the service verifies ownership.
                        .requestMatchers(HttpMethod.DELETE, "/api/allocations/my-claim/**").hasAnyRole("LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        // Removing or editing allocation records remains HOD/Admin-only.
                        .requestMatchers(HttpMethod.DELETE, "/api/allocations/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/allocations/claim").hasAnyRole("LECTURER", "ADJUNCT", "LEVEL_ADVISER")

                        // Paystack webhooks are public but must pass cryptographic signature validation in the controller.
                        .requestMatchers(HttpMethod.POST, "/api/payments/paystack/webhook").permitAll()

                        // Lecturers need the active course list for manual submissions.
                        .requestMatchers(HttpMethod.GET, "/api/lab/courses").hasAnyRole("LECTURER", "ADJUNCT", "HOD", "ADMIN", "LAB_OFFICER", "TECHNICAL_STAFF")

                        // Lecturer -> HOD -> laboratory manual workflow.
                        .requestMatchers("/api/lab/manual-workflow/**").hasAnyRole("LECTURER", "ADJUNCT", "HOD", "ADMIN", "LAB_OFFICER", "TECHNICAL_STAFF")

                        // Student manual catalogue, payments and receipts are isolated from staff APIs.
                        .requestMatchers("/api/lab/student/manuals/**").hasRole("STUDENT")

                        // Purchase request details are limited to finance-capable laboratory roles.
                        .requestMatchers("/api/lab/orders/**").hasAnyRole("HOD", "ADMIN", "LAB_OFFICER")

                        // Laboratory management area (separate from academics).
                        .requestMatchers("/api/lab/**").hasAnyRole("HOD", "ADMIN", "LAB_OFFICER", "TECHNICAL_STAFF")

                        // Legacy assessments API has no supported frontend workflow; deny until redesigned with ownership checks.
                        .requestMatchers("/api/assessments/**").denyAll()

                        // Results: only the H.O.D verifies; staff enter scores; students cannot write.
                        .requestMatchers(HttpMethod.PUT, "/api/results/*/approve").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/results/*/reject").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/results/course/*/session/*/semester/*/approve-all").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/results/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/results/**").hasAnyRole(RESULT_WRITERS)
                        .requestMatchers(HttpMethod.PUT, "/api/results/**").hasAnyRole(RESULT_WRITERS)

                        // Examination records are limited to academic staff; fine-grained HOD/lecturer/committee
                        // authorisation is enforced again inside ExamManagementService.
                        .requestMatchers("/api/exams/**").hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER", "STUDENT", "LAB_OFFICER", "TECHNICAL_STAFF")

                        // Department set-up and records: only the H.O.D or an admin may change these.
                        .requestMatchers(HttpMethod.POST, "/api/academic-sessions", "/api/programmes", "/api/levels", "/api/departments").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/academic-sessions/**", "/api/programmes/**", "/api/levels/**", "/api/departments/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers("/api/roles/**", "/api/permissions/**", "/api/role-permissions/**", "/api/audit-logs/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/courses", "/api/courses/roster/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/course-registrations/course/*/session/*/semester/*/register-all").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/course-registrations", "/api/course-registrations/bulk").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER", "STUDENT")
                        .requestMatchers(HttpMethod.PUT, "/api/course-registrations/*/cancel").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER", "STUDENT")
                        .requestMatchers(HttpMethod.GET, "/api/course-registrations/student/**").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER", "STUDENT")
                        .requestMatchers(HttpMethod.GET, "/api/course-registrations/course/**").hasAnyRole("HOD", "ADMIN", "LECTURER", "ADJUNCT", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.GET, "/api/course-registrations/status/**").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.POST, "/api/course-registrations/student/*/quick-course").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER")
                        .requestMatchers(HttpMethod.PUT, "/api/courses/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/students", "/api/students/csv/**", "/api/students/roster/**",
                                "/api/students/advance-levels/**", "/api/students/advance-one-level/**", "/api/students/history/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/students/**").hasAnyRole("HOD", "ADMIN")

                        // Course catalogue is read-only for academic users; imports and confirmation are HOD/Admin only.
                        .requestMatchers(HttpMethod.GET, "/api/course-catalogue-imports/catalogue").hasAnyRole(ACADEMIC)
                        .requestMatchers(HttpMethod.GET, "/api/course-catalogue-imports/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/course-catalogue-imports/**").hasAnyRole("HOD", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/course-catalogue-imports/**").hasAnyRole("HOD", "ADMIN")

                        // Activation codes for student sign-up. The service limits a Level Adviser to their own group.
                        .requestMatchers("/api/activation-codes/**").hasAnyRole("HOD", "ADMIN", "LEVEL_ADVISER", "LECTURER", "ADJUNCT")

                        // Everything else academic
                        .requestMatchers("/api/**").hasAnyRole(ACADEMIC)
                        .anyRequest().authenticated()
                )
                // Order: limit sign-in attempts, read the sign-in, check access to the specific record, then the registration lock.
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(authRateLimitFilter, JwtAuthFilter.class)
                .addFilterAfter(accessControlFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(registrationGateFilter, AccessControlFilter.class);

        return http.build();
    }
}