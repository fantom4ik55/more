ALTER TABLE login_requests ADD COLUMN news TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN notify_stock TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE favorites ADD KEY idx_item (kind, item_id);

CREATE TABLE IF NOT EXISTS consents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  visitor CHAR(32) NOT NULL,
  version SMALLINT UNSIGNED NOT NULL,
  analytics TINYINT(1) NOT NULL DEFAULT 0,
  ip_masked VARCHAR(45) NOT NULL DEFAULT '',
  user_agent VARCHAR(200) NOT NULL DEFAULT '',
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  KEY idx_visitor (visitor, created_at),
  KEY idx_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;