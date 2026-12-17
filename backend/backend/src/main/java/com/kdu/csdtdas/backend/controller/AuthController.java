package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.config.ClientIp;
import com.kdu.csdtdas.backend.dto.AuthDTOs;
import com.kdu.csdtdas.backend.dto.CurrentUserResponse;
import com.kdu.csdtdas.backend.dto.LoginRequest;
import com.kdu.csdtdas.backend.dto.LoginResponse;
import com.kdu.csdtdas.backend.dto.SignupRequest;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.service.CurrentUserService;
import com.kdu.csdtdas.backend.service.StudentSignupService;
import com.kdu.csdtdas.backend.service.UserService;
import com.kdu.csdtdas.backend.service.PersistentLoginService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import java.time.Duration;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record VerifyRequest(String idNumber, String code) {}

    public record ResendRequest(String idNumber) {}

    private final UserService userService;
    private final CurrentUserService currentUserService;
    private final StudentSignupService studentSignup;
    private final PersistentLoginService persistentLogin;

    public AuthController(UserService userService, CurrentUserService currentUserService, StudentSignupService studentSignup, PersistentLoginService persistentLogin) {
        this.userService = userService;
        this.currentUserService = currentUserService;
        this.studentSignup = studentSignup;
        this.persistentLogin = persistentLogin;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody LoginRequest request) {
        LoginResponse response = loginFor(request.getUsername(), request.getPassword());
        return withSession(response, userService.getByLoginIdentifier(request.getUsername()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(@CookieValue(value = "CSDTDAS_REFRESH", required = false) String refreshToken) {
        var tokens = persistentLogin.rotate(refreshToken);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, refreshCookie(tokens.refreshToken()).toString())
                .body(loginResponse(tokens.accessToken(), tokens.user()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(value = "CSDTDAS_REFRESH", required = false) String refreshToken) {
        persistentLogin.revoke(refreshToken);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, expiredRefreshCookie().toString()).build();
    }

    /**
     * Students (IDs starting with KDU) create accounts with either a Level Adviser full-application code or the separate FYP account-creation code.
     * Staff accounts are created inactive and wait for the H.O.D.
     */
    @PostMapping("/signup")
    public ResponseEntity<?> signup(@RequestBody SignupRequest request, HttpServletRequest http) {

        String id = request.getIdNumber() == null ? "" : request.getIdNumber().trim().toUpperCase();

        if (id.startsWith("KDU")) {
            LoginResponse login = studentSignup.register(
                    id, request.getUsername(), request.getPassword(), request.getActivationCode(),
                    request.getEmail(), ClientIp.of(http));
            User account = userService.getByLoginIdentifier(login.getUsername());
            var tokens = persistentLogin.create(account);
            login.setToken(tokens.accessToken());
            return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, refreshCookie(tokens.refreshToken()).toString())
                    .body(new AuthDTOs.SignupResult(false,
                    "Account created. Your secure session is ready.", login));
        }

        User created = userService.signup(
                request.getIdNumber(), request.getFullName(), request.getEmail(),
                request.getUsername(), request.getPassword()
        );

        if (!Boolean.TRUE.equals(created.getActive())) {
            return ResponseEntity.ok(new AuthDTOs.SignupResult(
                    true,
                    "Account created. The H.O.D must approve staff accounts before you can sign in.",
                    null
            ));
        }

        LoginResponse login = loginFor(request.getUsername(), request.getPassword());
        User account = userService.getByLoginIdentifier(request.getUsername());
        var tokens = persistentLogin.create(account);
        login.setToken(tokens.accessToken());
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, refreshCookie(tokens.refreshToken()).toString())
                .body(new AuthDTOs.SignupResult(false, "Account created.", login));
    }

    @PostMapping("/signup/verify")
    public ResponseEntity<LoginResponse> verify(@RequestBody VerifyRequest body, HttpServletRequest http) {
        LoginResponse response = studentSignup.verify(body.idNumber(), body.code(), ClientIp.of(http));
        User user = userService.getByLoginIdentifier(response.getUsername());
        return withSession(response, user);
    }

    @PostMapping("/signup/resend")
    public ResponseEntity<StudentSignupService.Started> resend(@RequestBody ResendRequest body) {
        return ResponseEntity.ok(studentSignup.resend(body.idNumber()));
    }

    @GetMapping("/me")
    public ResponseEntity<CurrentUserResponse> me(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new IllegalArgumentException("Not authenticated.");
        }
        return ResponseEntity.ok(currentUserService.build(authentication.getName()));
    }

    private ResponseEntity<LoginResponse> withSession(LoginResponse response, User user) {
        var tokens = persistentLogin.create(user);
        response.setToken(tokens.accessToken());
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, refreshCookie(tokens.refreshToken()).toString()).body(response);
    }

    private ResponseCookie refreshCookie(String token) {
        return ResponseCookie.from("CSDTDAS_REFRESH", token).httpOnly(true).secure(true).sameSite("None")
                .path("/api/auth").maxAge(Duration.ofDays(PersistentLoginService.SESSION_DAYS)).build();
    }

    private ResponseCookie expiredRefreshCookie() {
        return ResponseCookie.from("CSDTDAS_REFRESH", "").httpOnly(true).secure(true).sameSite("None")
                .path("/api/auth").maxAge(Duration.ZERO).build();
    }

    private LoginResponse loginResponse(String token, User user) {
        LoginResponse response = new LoginResponse(token, user.getUsername(), user.getFullName(), user.getRole());
        if (user.getProgramme() != null) {
            response.setProgrammeId(user.getProgramme().getId());
            response.setProgrammeName(user.getProgramme().getName());
        }
        return response;
    }

    private LoginResponse loginFor(String username, String password) {
        String token = userService.authenticate(username, password);
        User user = userService.getByLoginIdentifier(username);

        LoginResponse response = new LoginResponse(token, user.getUsername(), user.getFullName(), user.getRole());
        if (user.getProgramme() != null) {
            response.setProgrammeId(user.getProgramme().getId());
            response.setProgrammeName(user.getProgramme().getName());
        }
        return response;
    }
}