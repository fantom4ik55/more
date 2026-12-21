<?php
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

require_user();
try {
    user_logout(db());
} catch (Throwable $e) {
    error_log('logout: ' . $e->getMessage());
}
json_out(200, ['ok' => true]);