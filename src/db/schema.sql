-- Enquiries from all website forms:
--   hero    = quick form in the hero section
--   contact = full form in the contact section
--   popup   = modal form opened from the navbar / final CTA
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

-- Upgrade existing tables created before the popup form existed (safe to re-run).
ALTER TABLE enquiries
  MODIFY source ENUM('hero', 'contact', 'popup') NOT NULL;
