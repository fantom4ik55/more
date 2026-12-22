CREATE TABLE IF NOT EXISTS rate_hits (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bucket VARCHAR(24) NOT NULL,
  k VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_bk (bucket, k, created_at),
  KEY idx_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users ADD COLUMN notify_orders TINYINT(1) NOT NULL DEFAULT 1;