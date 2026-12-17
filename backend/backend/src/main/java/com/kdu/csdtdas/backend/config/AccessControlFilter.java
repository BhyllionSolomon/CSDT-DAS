package com.kdu.csdtdas.backend.config;

import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.UserRepository;
import com.kdu.csdtdas.backend.service.SecurityAuditService;
import com.kdu.csdtdas.backend.service.FinalYearProjectAccessService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decides, for every signed-in request, whether this person may touch this particular record.
 * Students get a short allow-list and can only name themselves. Nobody can set another person's password.
 */
@Component
public class AccessControlFilter extends OncePerRequestFilter {

    private static final int MAX_BODY = 2 * 1024 * 1024;
    private static final Set<String> CREATABLE_ROLES = Set.of("LECTURER", "ADJUNCT", "LAB_OFFICER", "TECHNICAL_STAFF");

    private static final Pattern RESET = Pattern.compile("^/api/users/\\d+/reset-password$");
    private static final Pattern USER_ONE = Pattern.compile("^/api/users/\\d+$");
    private static final Pattern STUDENT_ID_FIELD = Pattern.compile("\"studentId\"\\s*:\\s*\"?(\\d+)\"?");
    private static final Pattern ROLE_FIELD = Pattern.compile("\"role\"\\s*:\\s*\"([A-Za-z_]+)\"");

    private static final Pattern STUDENT_ACCOUNT = Pattern.compile("^/api/account/.*$");
    private static final Pattern STUDENT_OPEN_GET = Pattern.compile(
            "^/api/(courses|academic-sessions|sessions|programmes|levels|departments|unit-limits)(/.*)?$");
    private static final Pattern STUDENT_FIXED_GET = Pattern.compile(
            "^/api/(advisers/mine|clearance/mine|registration-form/mine|materials/mine|online-classes/mine|feedback/mine|project-suite/mine|project-suite/student-messages/(mine|unread|messages/\\d+/attachment)|project-suite/group(/.*)?|project-meetings/status|project-co-supervision/mine/student|project-suite/peer-messages(/.*)?|academic-sessions/project-supervisor/mine|project-survey/state|materials/\\d+/download"
                    + "|timetable/view|exams/my-timetable|lab/student/manuals|lab/student/manuals/payments/verify|lab/student/manuals/orders/\\d+/receipt|ca/submissions/\\d+/file|final-year-project/access/mine|final-year-project/journal/mine|messages/direct/(inbox|search|unread|\\d+|\\d+/typing|attachments/\\d+))$");
    private static final Pattern STUDENT_FIXED_POST = Pattern.compile(
            "^/api/(clearance/(submit|activate)|self-results/extract|feedback/submit|project-survey/submit|project-suite/student-messages|project-suite/group|project-suite/peer-messages|online-classes/\\d+/join"
                    + "|ca/items/\\d+/submissions|lab/student/manuals/orders|lab/student/manuals/orders/\\d+/pay|final-year-project/access/(submit|activate)|final-year-project/journal/sessions/start|final-year-project/journal/sessions/\\d+/(pause|resume|end|heartbeat)|final-year-project/journal/sessions/\\d+/entries|project-meetings/(token|join)|project-co-supervision/redeem|messages/direct|messages/direct/\\d+/attachment|messages/direct/\\d+/typing|course-access-codes/redeem)$");
    private static final Pattern STUDENT_OWN_GET = Pattern.compile(
            "^/api/(?:course-registrations/student|students|results/student)/(\\d+)(?:/.*)?$");
    private static final Pattern STUDENT_ANALYTICS_GET = Pattern.compile("^/api/self-results/analytics/(\\d+)$");
    private static final Pattern STUDENT_BODY_OWN = Pattern.compile(
            "^/api/(course-registrations|course-registrations/bulk|self-results/save)$");

    private final UserRepository userRepository;
    private final SecurityAuditService audit;
    private final FinalYearProjectAccessService finalYearProjectAccess;

    public AccessControlFilter(UserRepository userRepository, SecurityAuditService audit,
                               FinalYearProjectAccessService finalYearProjectAccess) {
        this.userRepository = userRepository;
        this.audit = audit;
        this.finalYearProjectAccess = finalYearProjectAccess;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain
    ) throws ServletException, IOException {

        String path = request.getRequestURI();
        String method = request.getMethod().toUpperCase();
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        boolean signedIn = auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
        if (!signedIn || !path.startsWith("/api/") || path.startsWith("/api/auth/")) {
            chain.doFilter(request, response);
            return;
        }

        User user = userRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null || !Boolean.TRUE.equals(user.getActive())) {
            reply(response, 401, "This account is not active. Please sign in again.");
            return;
        }

        String role = String.valueOf(user.getRole()).toUpperCase();
        String permissionRole = user.getRoles().contains("ADMIN") ? "ADMIN"
                : user.getRoles().contains("HOD") ? "HOD" : role;
        String ip = ClientIp.of(request);
        HttpServletRequest effective = request;

        // 1. Nobody can set or reset another person's password.
        if (RESET.matcher(path).matches()) {
            refuse(response, 403, "Nobody can set another person's password. Use Forgot your password on the sign-in page.",
                    user, role, ip, method, path, "password reset by someone else");
            return;
        }

        // 2. Account management: no changes to anyone's email, username, role or password, and no new H.O.D or admin.
        boolean create = "POST".equals(method) && path.equals("/api/users");
        boolean edit = "PUT".equals(method) && USER_ONE.matcher(path).matches();
        if (create || edit) {
            byte[] body = readBody(request);
            if (body == null) {
                refuse(response, 413, "The request is too large.", user, role, ip, method, path, "body too large");
                return;
            }
            String problem = checkUserBody(create, body, permissionRole);
            if (problem != null) {
                refuse(response, 403, "That change is not allowed here: " + problem + ".", user, role, ip, method, path, problem);
                return;
            }
            effective = new CachedBodyRequest(request, body);
        }

        // 3. Students can only reach their own records.
        if (user.getRoles().contains("STUDENT")) {
            Long ownId = user.getStudent() != null ? user.getStudent().getId() : null;
            String problem;

            boolean coSupervisorStaffRequest =
                    (("POST".equals(method) && path.equals("/api/project-co-supervision/invitations"))
                    || ("GET".equals(method) && path.equals("/api/project-co-supervision/mine"))
                    || ("POST".equals(method) && path.equals("/api/project-meetings/mute")) )
                    && user.getRoles().stream().anyMatch(Set.of("LECTURER", "ADJUNCT", "LEVEL_ADVISER", "HOD", "ADMIN")::contains);

            if (coSupervisorStaffRequest) {
                problem = null;
            } else if ("POST".equals(method) && STUDENT_BODY_OWN.matcher(path).matches()) {
                byte[] body = readBody(request);
                if (body == null) {
                    problem = "request too large";
                } else if (ownId == null) {
                    problem = "no student record on this account";
                } else {
                    problem = checkBodyStudentId(body, ownId);
                    if (problem == null) effective = new CachedBodyRequest(request, body);
                }
            } else {
                problem = studentPathProblem(method, path, ownId);
            }

            String accessMode = finalYearProjectAccess.accessMode(auth.getName());
            if (!coSupervisorStaffRequest && !Set.of("FULL", "FULL_NO_FYP").contains(accessMode) && !stagePathAllowed(accessMode, method, path)) {
                problem = "this account is limited to the Final Year Project workspace";
            }

            if (problem != null) {
                refuse(response, 403, "You are not allowed to do that (" + method + " " + path + ").",
                        user, role, ip, method, path, problem);
                return;
            }
        }

        chain.doFilter(effective, response);
    }

    // ------------------------------------------------------------------ students

    private String studentPathProblem(String method, String path, Long ownId) {

        if (STUDENT_ACCOUNT.matcher(path).matches()) return null;

        boolean get = "GET".equals(method);

        // Direct-message inbox and conversation reads are available to every student account.
        // Keep this explicit: these routes are required by the Messages page, including FYP-only accounts.
        if (get && (path.equals("/api/messages/direct/inbox")
                || path.equals("/api/messages/direct/unread")
                || path.equals("/api/messages/direct/search")
                || path.matches("^/api/messages/direct/\\d+(?:/typing)?$")
                || path.matches("^/api/messages/direct/attachments/\\d+$"))) return null;

        if (get && (STUDENT_OPEN_GET.matcher(path).matches() || STUDENT_FIXED_GET.matcher(path).matches()
                || path.equals("/api/push/public-key"))) return null;
        if ("POST".equals(method) && (STUDENT_FIXED_POST.matcher(path).matches()
                || path.equals("/api/push/subscriptions") || path.equals("/api/push/test"))) return null;
        if ("PUT".equals(method) && (path.matches("^/api/messages/direct/\\d+$")
                || path.matches("^/api/project-suite/student-messages/messages/\\d+$")
                || path.matches("^/api/project-suite/group/messages/\\d+$")
                || path.matches("^/api/project-suite/peer-messages/\\d+$"))) return null;
        if ("DELETE".equals(method) && path.equals("/api/push/subscriptions")) return null;

        if (get) {
            Matcher own = STUDENT_OWN_GET.matcher(path);
            if (own.matches()) return sameStudent(own.group(1), ownId);

            Matcher analytics = STUDENT_ANALYTICS_GET.matcher(path);
            if (analytics.matches()) return sameStudent(analytics.group(1), ownId);
        }

        return "a student may not use this endpoint";
    }

    private boolean stagePathAllowed(String mode, String method, String path) {
        if (STUDENT_ACCOUNT.matcher(path).matches()) return true;
        // Project-only students must be able to register, test and revoke their own device push subscription.
        if (("GET".equals(method) && path.equals("/api/push/public-key"))
                || (("POST".equals(method) || "DELETE".equals(method))
                    && (path.equals("/api/push/subscriptions") || ("POST".equals(method) && path.equals("/api/push/test"))))) return true;
        if (("GET".equals(method) && (path.equals("/api/final-year-project/access/mine") || path.equals("/api/clearance/mine")))
                || ("POST".equals(method) && (path.equals("/api/clearance/activate")
                    || path.equals("/api/final-year-project/access/activate")
                    || path.equals("/api/final-year-project/access/submit")))) return true;
        // Communication is available to every signed-in student, including accounts
        // temporarily limited to registration or the Final Year Project workspace.
        if ("GET".equals(method) && (path.equals("/api/project-meetings/status")
                || path.matches("^/api/messages/direct/(inbox|unread|search|\\d+|\\d+/typing|attachments/\\d+)$")
                || path.matches("^/api/project-suite/student-messages/(mine|unread|messages/\\d+/attachment)$")
                || path.startsWith("/api/project-suite/peer-messages/")
                || path.startsWith("/api/project-suite/group"))) return true;
        if ("POST".equals(method) && (path.equals("/api/project-meetings/token")
                || path.equals("/api/project-meetings/join")
                || path.equals("/api/messages/direct")
                || path.matches("^/api/messages/direct/\\d+/(attachment|typing)$")
                || path.equals("/api/project-suite/student-messages")
                || path.equals("/api/project-suite/peer-messages")
                || path.equals("/api/project-suite/group"))) return true;
        // Restricted students still need the read-only dashboard date and notice feed.
        if ("GET".equals(method) && (path.equals("/api/academic-sessions/today")
                || path.equals("/api/academic-sessions/notices"))) return true;
        if (!"PROJECT_ONLY".equals(mode)) return false;
        if ("GET".equals(method) && (path.equals("/api/project-meetings/status") || path.equals("/api/project-co-supervision/mine/student"))) return true;
        if ("POST".equals(method) && path.equals("/api/project-co-supervision/redeem")) return true;
        if ("GET".equals(method) && (path.equals("/api/project-suite/mine")
                || path.equals("/api/academic-sessions/project-supervisor/mine")
                || path.equals("/api/project-survey/state") || path.startsWith("/api/project-suite/student-messages/")
                || path.startsWith("/api/project-suite/peer-messages/") || path.startsWith("/api/project-suite/group") || path.startsWith("/api/messages/direct"))) return true;
        if ("POST".equals(method) && path.matches("^/api/messages/direct/\\d+/typing$")) return true;
        if ("POST".equals(method) && path.equals("/api/project-meetings/token")) return true;
        if ("POST".equals(method) && (path.equals("/api/project-suite/student-messages")
                || path.equals("/api/project-suite/peer-messages") || path.equals("/api/project-suite/group"))) return true;
        if ("PUT".equals(method) && (path.matches("^/api/messages/direct/\\d+$")
                || path.matches("^/api/project-suite/student-messages/messages/\\d+$")
                || path.matches("^/api/project-suite/peer-messages/\\d+$")
                || path.matches("^/api/project-suite/group/messages/\\d+$"))) return true;
        if ("POST".equals(method) && path.equals("/api/project-survey/submit")) return true;
        if (path.startsWith("/api/final-year-project/journal/")) return true;
        return false;
    }

    private String sameStudent(String id, Long ownId) {
        return ownId != null && id.equals(String.valueOf(ownId)) ? null : "it names another student";
    }

    /** Every studentId in the body must be the caller's own. Anything unusual is refused. */
    private String checkBodyStudentId(byte[] body, Long ownId) {

        String text = new String(body, StandardCharsets.UTF_8);
        if (text.contains("\\u")) return "unsupported characters in the request";

        String lower = text.toLowerCase();
        int mentions = 0;
        for (int i = lower.indexOf("studentid"); i >= 0; i = lower.indexOf("studentid", i + 1)) mentions++;

        Matcher m = STUDENT_ID_FIELD.matcher(text);
        int found = 0;
        while (m.find()) {
            found++;
            if (!m.group(1).equals(String.valueOf(ownId))) return "it names another student";
        }

        if (found == 0 || found != mentions) return "the student could not be confirmed";
        return null;
    }

    // ------------------------------------------------------------ account management

    private String checkUserBody(boolean create, byte[] body, String actorRole) {

        String text = new String(body, StandardCharsets.UTF_8);
        if (text.contains("\\u")) return "unsupported characters in the request";

        String lower = text.toLowerCase();

        if (!create) {
            // H.O.D and Admin are authorised to correct staff records, including
            // an outdated email address and staff role. The /api/users/** route
            // is separately restricted to these two roles in SecurityConfig.
            if ("HOD".equals(actorRole) || "ADMIN".equals(actorRole)) return null;

            if (lower.contains("\"email\"") || lower.contains("\"role\"")
                    || lower.contains("\"username\"") || lower.contains("\"password\"")) {
                return "only the account owner can change an email, username or password, and roles are assigned from their own screens";
            }
            return null;
        }

        int mentions = 0;
        for (int i = lower.indexOf("\"role\""); i >= 0; i = lower.indexOf("\"role\"", i + 1)) mentions++;

        Matcher m = ROLE_FIELD.matcher(text);
        int found = 0;
        while (m.find()) {
            found++;
            if (!CREATABLE_ROLES.contains(m.group(1).toUpperCase())) return "that role cannot be created here";
        }

        if (found != mentions) return "the role could not be confirmed";
        return null;
    }

    // ------------------------------------------------------------------- helpers

    private byte[] readBody(HttpServletRequest request) throws IOException {
        byte[] bytes = request.getInputStream().readNBytes(MAX_BODY + 1);
        return bytes.length > MAX_BODY ? null : bytes;
    }

    private void refuse(
            HttpServletResponse response, int status, String message,
            User user, String role, String ip, String method, String path, String reason
    ) throws IOException {
        audit.record(user.getUsername(), role, ip, "DENIED", method + " " + path + " (" + reason + ")");
        reply(response, status, message);
    }

    private void reply(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}");
    }
}