<?php
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$in = read_json();
$email = mb_strtolower(trim((string)($in['email'] ?? '')));
$code = (string)preg_replace('/\D+/', '', (string)($in['code'] ?? ''));
if ($email === '' || v_email($email) !== null || strlen($code) !== 6) {
    json_out(422, ['ok' => false, 'error' => 'Введите 6 цифр из письма']);
}

$pdo = db();
$ip = client_ip();

try {
    // Защита от подбора кода
    if (rate_count($pdo, 'email_try', $ip, 900) >= 25) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много попыток. Попробуйте через 15 минут.']);
    }
    rate_add($pdo, 'email_try', $ip);

    $st = $pdo->prepare('SELECT * FROM email_codes WHERE email = ? AND used = 0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1');
    $st->execute([$email]);
    $row = $st->fetch();
    if (!$row) json_out(422, ['ok' => false, 'error' => 'Код не найден или устарел. Запросите новый.']);

    if ((int)$row['attempts'] >= 5) {
        $pdo->prepare('UPDATE email_codes SET used = 1 WHERE id = ?')->execute([(int)$row['id']]);
        json_out(422, ['ok' => false, 'error' => 'Слишком много неверных попыток. Запросите новый код.']);
    }

    $hash = hash_hmac('sha256', $email . '|' . $code, antispam_secret());
    if (!hash_equals((string)$row['code_hash'], $hash)) {
        $pdo->prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?')->execute([(int)$row['id']]);
        $left = 4 - (int)$row['attempts'];
        json_out(422, ['ok' => false, 'error' => $left > 0 ? "Неверный код. Осталось попыток: {$left}." : 'Неверный код. Запросите новый.']);
    }

    // Код одноразовый
    $claim = $pdo->prepare('UPDATE email_codes SET used = 1 WHERE id = ? AND used = 0');
    $claim->execute([(int)$row['id']]);
    if ($claim->rowCount() !== 1) json_out(409, ['ok' => false, 'error' => 'Код уже использован. Запросите новый.']);

    // Вход и регистрация это одно и то же: аккаунт создаётся при первом входе
    $pdo->prepare(
        "INSERT INTO users (phone, name, email, email_login) VALUES (NULL, '', ?, ?)
         ON DUPLICATE KEY UPDATE email_login = email_login"
    )->execute([$email, $email]);

    $st = $pdo->prepare('SELECT * FROM users WHERE email_login = ?');
    $st->execute([$email]);
    $user = $st->fetch();
    if (!$user) json_out(500, ['ok' => false, 'error' => 'Не удалось создать аккаунт. Попробуйте ещё раз.']);
    if ((int)$user['is_blocked'] === 1) json_out(403, ['ok' => false, 'error' => 'Вход для этого адреса недоступен. Свяжитесь с магазином.']);

    $csrf = user_login($pdo, (int)$user['id']);
    json_out(200, ['ok' => true, 'user' => user_full($pdo, $user), 'csrf' => $csrf]);
} catch (Throwable $e) {
    error_log('email-verify: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 16.1.']);
}