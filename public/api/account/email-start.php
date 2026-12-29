<?php
require_once __DIR__ . '/../_account.php';
require_once __DIR__ . '/../_notify.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$in = read_json();
$pdo = db();
$ip = client_ip();

// Капча (если подключена)
if ($e = captcha_verify($in['captcha'] ?? '')) {
    rate_add($pdo, 'blocked_captcha', $ip);
    json_out(422, ['ok' => false, 'code' => 'captcha', 'error' => $e]);
}

$email = mb_strtolower(trim((string)($in['email'] ?? '')));
if ($email === '') json_out(422, ['ok' => false, 'error' => 'Введите e-mail']);
if ($e = v_email($email)) json_out(422, ['ok' => false, 'error' => $e]);
if (empty($in['consent'])) json_out(422, ['ok' => false, 'error' => 'Нужно согласие на обработку данных']);

try {
    $pdo->exec('DELETE FROM email_codes WHERE created_at < (NOW() - INTERVAL 2 DAY)');

    if (rate_count($pdo, 'email_ip', $ip, 3600) >= 10) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много запросов кода. Попробуйте позже.']);
    }

    // Новый код не чаще раза в минуту
    $st = $pdo->prepare('SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) FROM email_codes WHERE email = ? ORDER BY id DESC LIMIT 1');
    $st->execute([$email]);
    $age = $st->fetchColumn();
    if ($age !== false && (int)$age < 60) {
        $w = 60 - (int)$age;
        json_out(429, ['ok' => false, 'error' => "Код уже отправлен. Повторить можно через {$w} с.", 'wait' => $w]);
    }

    $st = $pdo->prepare('SELECT COUNT(*) FROM email_codes WHERE email = ? AND created_at > (NOW() - INTERVAL 1 HOUR)');
    $st->execute([$email]);
    if ((int)$st->fetchColumn() >= 5) {
        json_out(429, ['ok' => false, 'error' => 'На этот адрес уже отправлено несколько кодов. Попробуйте через час.']);
    }

    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $hash = hash_hmac('sha256', $email . '|' . $code, antispam_secret());

    $pdo->prepare('UPDATE email_codes SET used = 1 WHERE email = ? AND used = 0')->execute([$email]);
    $pdo->prepare(
        'INSERT INTO email_codes (email, code_hash, ip, created_at, expires_at) VALUES (?, ?, ?, NOW(), NOW() + INTERVAL 10 MINUTE)'
    )->execute([$email, $hash, $ip]);
    $id = (int)$pdo->lastInsertId();

    $shop = !notify_setting($pdo, 'company') ?: 'Магазин Море цветов';
    $text = "{$shop}\n\nКод для входа на сайт: {$code}\n\nКод действует 10 минут. Никому его не сообщайте.\nЕсли вы не запрашивали вход, просто проигнорируйте это письмо.";

    if (!send_mail($email, "Код входа: {$code}", $text)) {
        $pdo->prepare('DELETE FROM email_codes WHERE id = ?')->execute([$id]);
        error_log('email-start: ' . mail_error());
        json_out(502, ['ok' => false, 'error' => 'Не удалось отправить письмо. Попробуйте позже или войдите через Telegram.']);
    }

    rate_add($pdo, 'email_ip', $ip);
    json_out(200, ['ok' => true, 'wait' => 60]);
} catch (Throwable $e) {
    error_log('email-start: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 16.1.']);
}