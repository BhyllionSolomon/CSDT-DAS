package com.kdu.csdtdas.backend.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Student FYP accounts are authenticated by their one-time activation code,
 * username and password; they do not need an email address.
 *
 * Hibernate's update mode does not reliably relax an existing NOT NULL
 * constraint, so make the users.email column nullable after JPA has initialised.
 */
@Component
public class OptionalStudentEmailSchema implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    public OptionalStudentEmailSchema(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        jdbc.execute("ALTER TABLE users ALTER COLUMN email DROP NOT NULL");
    }
}
