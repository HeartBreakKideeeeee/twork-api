ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE users
SET profile_completed = TRUE
WHERE profile_completed = FALSE
  AND name IS NOT NULL
  AND TRIM(name) <> ''
  AND name <> 'Пользователь TWork'
  AND city IS NOT NULL
  AND TRIM(city) <> ''
  AND city <> 'Казахстан';

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS category VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS employment_type VARCHAR(50) NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs(category);
CREATE INDEX IF NOT EXISTS idx_jobs_employment_type ON jobs(employment_type);
CREATE INDEX IF NOT EXISTS idx_jobs_is_active ON jobs(is_active);
CREATE INDEX IF NOT EXISTS idx_jobs_payout ON jobs(payout);
