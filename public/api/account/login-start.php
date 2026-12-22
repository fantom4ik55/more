<?php
require_once __DIR__ . '/../_telegram.php';
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$bot = tg_cfg()['bot'];
if ($bot === '') json_out(500, ['ok' => false, 'error' => 'Вход через Telegram ещё не настроен']);

$pdo = db();
$ip = client_ip();

try {
    $pdo->exec('DELETE FROM login_requests WHERE expires_at < (NOW() - INTERVAL 1 DAY)');

    $st = $pdo->prepare('SELECT COUNT(*) FROM login_requests WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 12) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много попыток входа. Попробуйте позже.']);
    }

    $token = bin2hex(random_bytes(16));
    $code = str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT);

    $pdo->prepare(
        'INSERT INTO login_requests (token_hash, code, ip, created_at, expires_at)
         VALUES (?, ?, ?, NOW(), NOW() + INTERVAL 10 MINUTE)'
    )->execute([lr_hash($token), $code, $ip]);

    json_out(200, [
        'ok' => true,
        'id' => (int)$pdo->lastInsertId(),
        'token' => $token,
        'code' => $code,
        'link' => 'https://t.me/' . $bot . '?start=login_' . $token,
    ]);
} catch (Throwable $e) {
    error_log('login-start: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 10.1.']);
}