<?php
require __DIR__ . '/../_lib.php';
require_admin();
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$pdo = db();

try {
    $st = $pdo->prepare(
        'SELECT COALESCE(SUM(created_at > (NOW() - INTERVAL 1 DAY)), 0) AS d, COUNT(*) AS w
         FROM rate_hits WHERE bucket = ? AND created_at > (NOW() - INTERVAL 7 DAY)'
    );

    $stats = [];
    foreach (['blocked_bot', 'blocked_token', 'blocked_limit', 'blocked_dup'] as $b) {
        $st->execute([$b]);
        $r = $st->fetch();
        $stats[$b] = ['day' => (int)$r['d'], 'week' => (int)$r['w']];
    }

    json_out(200, ['ok' => true, 'stats' => $stats, 'ip' => client_ip(), 'limits' => antispam_limits()]);
} catch (Throwable $e) {
    error_log('antispam: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Нет таблицы rate_hits. Выполните SQL из шага 12.1.']);
}