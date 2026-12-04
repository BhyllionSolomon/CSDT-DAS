ALTER TABLE student_activation_codes
    ADD COLUMN IF NOT EXISTS fyp_module_code_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS fyp_module_issued_by VARCHAR(100),
    ADD COLUMN IF NOT EXISTS fyp_module_issued_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS fyp_module_used_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS fyp_module_failed_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fyp_module_locked_until TIMESTAMP;
