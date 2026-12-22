ALTER TABLE products ADD COLUMN reservable TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN reserved_until DATETIME NULL;
ALTER TABLE planters ADD COLUMN reservable TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN reserved_until DATETIME NULL;
ALTER TABLE fertilizers ADD COLUMN reservable TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN reserved_until DATETIME NULL;

CREATE TABLE IF NOT EXISTS reservations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(10) NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  item_name VARCHAR(160) NOT NULL,
  item_price DECIMAL(10,2) NOT NULL,
  name VARCHAR(80) NOT NULL,
  phone VARCHAR(25) NOT NULL,
  comment VARCHAR(500) NOT NULL DEFAULT '',
  ip VARCHAR(45) NOT NULL DEFAULT '',
  status VARCHAR(10) NOT NULL DEFAULT 'active',
  notified TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  KEY idx_item (kind, item_id),
  KEY idx_phone (phone, created_at),
  KEY idx_ip (ip, created_at),
  KEY idx_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;