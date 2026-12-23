<?php
require_once __DIR__ . '/_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$in = read_json();
$visitor = (string)($in['visitor'] ?? '');
$version = (int)($in['version'] ?? 0);
$analytics = !empty($in['analytics']) ? 1 : 0;

if (!preg_match('/^[a-f0-9]{32}$/', $visitor) || $version < 1 || $version > 1000) {
    json_out(422, ['ok' => false, 'error' => 'Некорректные данные']);
}

$pdo = db_or_null();
if (!$pdo) json_out(503, ['ok' => false, 'error' => 'База недоступна']);

$ip = client_ip();

try {
    if (rate_count($pdo, 'consent', $ip, 3600) >= 30) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много запросов']);
    }
    rate_add($pdo, 'consent', $ip);

    $ua = substr((string)preg_replace('/[\x00-\x1F]+/', ' ', (string)($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 200);
    $u = current_user();

    $pdo->prepare(
        'INSERT INTO consents (visitor, version, analytics, ip_masked, user_agent, user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())'
    )->execute([$visitor, $version, $analytics, mask_ip($ip), $ua, $u ? (int)$u['id'] : null]);

    // Записи о согласиях храним 3 года
    if (random_int(1, 50) === 1) {
        $pdo->exec('DELETE FROM consents WHERE created_at < (NOW() - INTERVAL 1095 DAY)');
    }

    json_out(200, ['ok' => true]);
} catch (Throwable $e) {
    error_log('consent: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}