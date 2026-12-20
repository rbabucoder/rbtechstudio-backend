-- Enquiries from all website forms:
--   hero    = quick form in the hero section
--   contact = full form in the contact section
--   popup   = modal form opened from the navbar / final CTA
-- Runs automatically on server start (see src/db/migrate.js), so keep every
-- statement safe to re-run.
CREATE TABLE IF NOT EXISTS enquiries (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  source      ENUM('hero', 'contact', 'popup') NOT NULL,
  name        VARCHAR(100)  NOT NULL,
  email       VARCHAR(254)  NOT NULL,
  phone       VARCHAR(20)   NULL,
  country     VARCHAR(60)   NULL,
  service     VARCHAR(80)   NOT NULL,
  budget      VARCHAR(40)   NULL,
  message     TEXT          NULL,
  status      ENUM('new', 'contacted', 'closed') NOT NULL DEFAULT 'new',
  ip          VARCHAR(45)   NULL,
  user_agent  VARCHAR(255)  NULL,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_enquiries_created_at (created_at),
  KEY idx_enquiries_status (status),
  KEY idx_enquiries_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- People who can log in to the /admin dashboard.
--   admin  = everything: enquiries, blog, users
--   editor = blog only
CREATE TABLE IF NOT EXISTS users (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(100)  NOT NULL,
  email          VARCHAR(254)  NOT NULL,
  password_hash  VARCHAR(255)  NOT NULL,
  role           ENUM('admin', 'editor') NOT NULL DEFAULT 'editor',
  is_active      TINYINT(1)    NOT NULL DEFAULT 1,
  last_login_at  TIMESTAMP     NULL DEFAULT NULL,
  created_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Login sessions. `id` is the SHA-256 of the token the browser holds, so a
-- leaked database row cannot be used to log in.
CREATE TABLE IF NOT EXISTS sessions (
  id          CHAR(64)      NOT NULL,
  user_id     INT UNSIGNED  NOT NULL,
  expires_at  TIMESTAMP     NOT NULL,
  ip          VARCHAR(45)   NULL,
  user_agent  VARCHAR(255)  NULL,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Uploaded images (blog cover photos). Stored in the database, not on disk,
-- because the host replaces the app folder on every deploy. The dashboard
-- shrinks images before upload, so each row is well under 1 MB.
CREATE TABLE IF NOT EXISTS media (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  mime        VARCHAR(30)        NOT NULL,
  width       SMALLINT UNSIGNED  NOT NULL,
  height      SMALLINT UNSIGNED  NOT NULL,
  size        INT UNSIGNED       NOT NULL,
  data        MEDIUMBLOB         NOT NULL,
  created_by  INT UNSIGNED       NULL,
  created_at  TIMESTAMP          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_media_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Blog posts shown on /blog. `tags` and `body` hold JSON text (MariaDB has
-- no real JSON type). Only status = 'published' is visible on the website.
-- Columns added after launch also go in ADDED_COLUMNS in migrate.js.
CREATE TABLE IF NOT EXISTS posts (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug          VARCHAR(120)  NOT NULL,
  title         VARCHAR(200)  NOT NULL,
  excerpt       VARCHAR(300)  NOT NULL,
  category      VARCHAR(40)   NOT NULL,
  tags          TEXT          NOT NULL,
  service       VARCHAR(60)   NOT NULL,
  accent        ENUM('purple', 'yellow', 'orange') NOT NULL DEFAULT 'purple',
  cover_image_id   INT UNSIGNED  NULL,
  cover_alt        VARCHAR(200)  NOT NULL DEFAULT '',
  seo_title        VARCHAR(120)  NOT NULL DEFAULT '',
  seo_description  VARCHAR(200)  NOT NULL DEFAULT '',
  noindex          TINYINT(1)    NOT NULL DEFAULT 0,
  nofollow         TINYINT(1)    NOT NULL DEFAULT 0,
  focus_keyword    VARCHAR(100)  NOT NULL DEFAULT '',
  seo_keywords     TEXT          NULL,
  og_title         VARCHAR(120)  NOT NULL DEFAULT '',
  og_description   VARCHAR(200)  NOT NULL DEFAULT '',
  canonical_url    VARCHAR(300)  NOT NULL DEFAULT '',
  faq              MEDIUMTEXT    NULL,
  author        VARCHAR(100)  NOT NULL,
  body          MEDIUMTEXT    NOT NULL,
  status        ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  published_on  DATE          NOT NULL,
  created_by    INT UNSIGNED  NULL,
  updated_by    INT UNSIGNED  NULL,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_posts_slug (slug),
  KEY idx_posts_status_date (status, published_on),
  CONSTRAINT fk_posts_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_posts_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One-off flags, e.g. "the starter blog posts were already copied in".
CREATE TABLE IF NOT EXISTS app_flags (
  name        VARCHAR(64)   NOT NULL,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Search and sharing settings for the website's fixed pages (home, services,
-- pricing…), set in the dashboard's "Page SEO" tab. One row per page path;
-- a page without a row (or an empty field) uses the copy in the website's
-- data/seo.ts. Blog posts keep their own settings on `posts`.
CREATE TABLE IF NOT EXISTS page_seo (
  path             VARCHAR(200)  NOT NULL,
  seo_title        VARCHAR(120)  NOT NULL DEFAULT '',
  seo_description  VARCHAR(200)  NOT NULL DEFAULT '',
  focus_keyword    VARCHAR(100)  NOT NULL DEFAULT '',
  seo_keywords     TEXT          NULL,
  og_title         VARCHAR(120)  NOT NULL DEFAULT '',
  og_description   VARCHAR(200)  NOT NULL DEFAULT '',
  og_image_id      INT UNSIGNED  NULL,
  og_image_alt     VARCHAR(200)  NOT NULL DEFAULT '',
  canonical_url    VARCHAR(300)  NOT NULL DEFAULT '',
  noindex          TINYINT(1)    NOT NULL DEFAULT 0,
  nofollow         TINYINT(1)    NOT NULL DEFAULT 0,
  faq              MEDIUMTEXT    NULL,
  updated_by       INT UNSIGNED  NULL,
  updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (path),
  CONSTRAINT fk_page_seo_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
