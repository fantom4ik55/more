<?php
require __DIR__ . '/_tg_updates.php';

header('Content-Type: text/plain; charset=utf-8');

$c = tg_cfg();
$given = (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? ($_GET['k'] ?? ''));
if ($c['secret'] === '' || !hash_equals($c['secret'], $given)) {
    http_response_code(403);
    exit('forbidden');
}

$u = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($u)) exit('ok');

$pdo = db_or_null();
if (!$pdo) {
    http_response_code(503);
    exit('db');
}

try {
    tg_process_update($pdo, $u);
} catch (Throwable $e) {
    error_log('webhook: ' . $e->getMessage());
    http_response_code(500);
    exit('error');
}

echo 'ok';