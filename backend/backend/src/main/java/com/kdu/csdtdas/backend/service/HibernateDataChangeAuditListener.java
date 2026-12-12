package com.kdu.csdtdas.backend.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.hibernate.Hibernate;
import org.hibernate.event.spi.*;
import org.hibernate.proxy.HibernateProxy;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Array;
import java.math.BigDecimal;
import java.time.temporal.TemporalAccessor;
import java.util.*;

/**
 * Captures Hibernate-managed INSERT/UPDATE/DELETE changes for every mapped entity.
 * Audit writes share the business transaction: if the audit write fails, the change
 * fails too. Passwords, tokens, cryptographic material and raw binary payloads are redacted.
 */
@Component
public class HibernateDataChangeAuditListener implements PostInsertEventListener,
        PostUpdateEventListener, PostDeleteEventListener {

    private static final Set<String> EXCLUDED_ENTITIES = Set.of(
            "SecurityEvent", "AuditLog", "DataChangeAudit"
    );
    private static final String INSERT_SQL = """
            INSERT INTO data_change_audit
            (occurred_at, actor, roles, ip, request_path, entity_name, entity_id,
             operation, before_values, after_values, changed_fields)
            VALUES (CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public HibernateDataChangeAuditListener(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public void onPostInsert(PostInsertEvent event) {
        String[] names = event.getPersister().getPropertyNames();
        Map<String, Object> after = values(names, event.getState());
        write(event.getEntity().getClass().getSimpleName(), event.getId(), "INSERT",
                Map.of(), after, after.keySet());
    }

    @Override
    public void onPostUpdate(PostUpdateEvent event) {
        String[] names = event.getPersister().getPropertyNames();
        Map<String, Object> before = values(names, event.getOldState());
        Map<String, Object> after = values(names, event.getState());
        Set<String> changed = new LinkedHashSet<>();
        for (String name : names) {
            if (isSensitive(name)) continue;
            if (!Objects.deepEquals(before.get(name), after.get(name))) changed.add(name);
        }
        if (!changed.isEmpty()) {
            write(event.getEntity().getClass().getSimpleName(), event.getId(), "UPDATE",
                    select(before, changed), select(after, changed), changed);
        }
    }

    @Override
    public void onPostDelete(PostDeleteEvent event) {
        String[] names = event.getPersister().getPropertyNames();
        Map<String, Object> before = values(names, event.getDeletedState());
        write(event.getEntity().getClass().getSimpleName(), event.getId(), "DELETE",
                before, Map.of(), before.keySet());
    }

    private void write(String entity, Object id, String operation, Map<String, Object> before,
                       Map<String, Object> after, Collection<String> changedFields) {
        if (EXCLUDED_ENTITIES.contains(entity)) return;
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String actor = auth != null && auth.isAuthenticated()
                && !"anonymousUser".equals(auth.getPrincipal()) ? auth.getName() : "SYSTEM";
        String roles = auth == null ? "" : auth.getAuthorities().stream()
                .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                .distinct().sorted().reduce((a, b) -> a + "," + b).orElse("");
        String ip = null;
        String path = null;
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes servlet) {
            HttpServletRequest request = servlet.getRequest();
            ip = request.getRemoteAddr();
            path = request.getRequestURI();
        }
        jdbc.update(INSERT_SQL, actor, roles, ip, path, entity, String.valueOf(id), operation,
                json(before), json(after), json(changedFields));
    }

    private Map<String, Object> values(String[] names, Object[] state) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (names == null || state == null) return result;
        for (int i = 0; i < Math.min(names.length, state.length); i++) {
            String name = names[i];
            if (isSensitive(name)) {
                result.put(name, "[REDACTED]");
            } else {
                result.put(name, safeValue(state[i]));
            }
        }
        return result;
    }

    private Object safeValue(Object value) {
        if (value == null) return null;
        if (value instanceof byte[] || value.getClass().isArray()) return "[BINARY/ARRAY PAYLOAD OMITTED]";
        if (value instanceof CharSequence || value instanceof Number || value instanceof Boolean
                || value instanceof Enum<?> || value instanceof TemporalAccessor || value instanceof UUID) {
            return value instanceof BigDecimal d ? d.toPlainString() : value.toString();
        }
        if (value instanceof Date date) return date.toInstant().toString();
        if (value instanceof HibernateProxy proxy) {
            return Map.of("referenceType", proxy.getHibernateLazyInitializer().getPersistentClass().getSimpleName(),
                    "id", String.valueOf(proxy.getHibernateLazyInitializer().getIdentifier()));
        }
        if (value instanceof Collection<?> collection) return Map.of("collectionSize", collection.size());
        if (value instanceof Map<?, ?> map) return Map.of("mapSize", map.size());
        if (value.getClass().getName().startsWith("java.")) return String.valueOf(value);
        try {
            Object identifier = Hibernate.getClass(value).getDeclaredField("id");
            return Map.of("referenceType", Hibernate.getClass(value).getSimpleName(),
                    "reference", String.valueOf(identifier));
        } catch (Exception ignored) {
            return Map.of("referenceType", Hibernate.getClass(value).getSimpleName());
        }
    }

    private boolean isSensitive(String name) {
        String n = name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        return n.matches(".*(password|passwd|secret|token|credential|hash|salt|privatekey|apikey|cipher|encrypted|iv|nonce|signature|otp|activationcode).*");
    }

    private Map<String, Object> select(Map<String, Object> source, Collection<String> keys) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (String key : keys) if (source.containsKey(key)) result.put(key, source.get(key));
        return result;
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Could not serialise database audit snapshot", e); }
    }

    @Override
    public boolean requiresPostCommitHandling(org.hibernate.persister.entity.EntityPersister persister) {
        return false;
    }
}
