<?php
require_once __DIR__ . '/../_telegram.php';
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$bot = tg_cfg()['bot'];
if ($bot === '') json_out(500, ['ok' => false, 'error' => 'Вход через Telegram ещё не настроен']);

$in = read_json();
$pdo = db();
$ip = client_ip();

// Капча (если подключена)
if ($e = captcha_verify($in['captcha'] ?? '')) {
    rate_add($pdo, 'blocked_captcha', $ip);
    json_out(422, ['ok' => false, 'code' => 'captcha', 'error' => $e]);
}

// Согласие на рассылку: только если человек сам поставил галочку
$news = !empty($in['news']) ? 1 : 0;

try {
    $pdo->exec('DELETE FROM login_requests WHERE expires_at < (NOW() - INTERVAL 1 DAY)');

    $st = $pdo->prepare('SELECT COUNT(*) FROM login_requests WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 12) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много попыток входа. Попробуйте позже.']);
    }

        // Токен может прийти с сайта: так ссылка на бота открывается за один клик, не дожидаясь ответа сервера
    $given = is_string($in['token'] ?? null) ? $in['token'] : '';
    $token = preg_match('/^[a-f0-9]{32}$/', $given) ? $given : bin2hex(random_bytes(16));
    $code = str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT);

    $pdo->prepare(
        'INSERT INTO login_requests (token_hash, code, ip, news, created_at, expires_at)
         VALUES (?, ?, ?, ?, NOW(), NOW() + INTERVAL 10 MINUTE)'
    )->execute([lr_hash($token), $code, $ip, $news]);

    json_out(200, [
        'ok' => true,
        'id' => (int)$pdo->lastInsertId(),
        'token' => $token,
        'code' => $code,
        'link' => 'https://t.me/' . $bot . '?start=login_' . $token,
    ]);
} catch (Throwable $e) {
    error_log('login-start: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 14.1.']);
}