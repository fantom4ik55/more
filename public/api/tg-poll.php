<?php
require __DIR__ . '/_tg_updates.php';

$cli = PHP_SAPI === 'cli';

if (!$cli) {
    header('Content-Type: text/plain; charset=utf-8');
    $c = tg_cfg();
    $given = (string)($_GET['k'] ?? '');
    if ($c['secret'] === '' || !hash_equals($c['secret'], $given)) {
        http_response_code(403);
        exit('forbidden');
    }
}

if ((cfg()['telegram']['mode'] ?? 'webhook') !== 'polling') {
    http_response_code(409);
    exit("mode is not polling\n");
}

$pdo = db_or_null();
if (!$pdo) {
    http_response_code(503);
    exit("db\n");
}

ignore_user_abort(true);
@set_time_limit($cli ? 0 : 45);

$r = tg_poll_run($pdo, $cli ? 55 : 25);

if (!empty($r['busy'])) exit("busy\n");
echo ($r['ok'] ? 'ok' : 'error') . ' processed=' . (int)$r['processed'] . "\n";