<?php
require_once __DIR__ . '/../_tg_updates.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$in = read_json();
$token = (string)($in['token'] ?? '');
if (!preg_match('/^[a-f0-9]{32}$/', $token)) json_out(400, ['ok' => false, 'error' => 'Некорректный запрос']);

$pdo = db();
$hash = lr_hash($token);
$sql = 'SELECT id, code, status, user_id, (expires_at > NOW()) AS alive FROM login_requests WHERE token_hash = ?';

try {
    $st = $pdo->prepare($sql);
    $st->execute([$hash]);
    $r = $st->fetch();
    if (!$r || !(int)$r['alive']) json_out(200, ['ok' => true, 'status' => 'expired']);

    // Режим опроса: быстро спрашиваем Telegram, нет ли новых сообщений (cron для этого не обязателен)
    if ((cfg()['telegram']['mode'] ?? 'webhook') === 'polling' && $r['status'] !== 'approved') {
        try {
            tg_poll_run($pdo, 4);
        } catch (Throwable $e) {
            error_log('login poll: ' . $e->getMessage());
        }
        $st->execute([$hash]);
        $r = $st->fetch();
        if (!$r || !(int)$r['alive']) json_out(200, ['ok' => true, 'status' => 'expired']);
    }

    switch ($r['status']) {
        case 'awaiting':
            json_out(200, ['ok' => true, 'status' => 'awaiting', 'code' => (string)$r['code']]);
        case 'denied':
            json_out(200, ['ok' => true, 'status' => 'denied']);
        case 'approved':
            // Забираем вход один раз
            $claim = $pdo->prepare("UPDATE login_requests SET status = 'used' WHERE id = ? AND status = 'approved'");
            $claim->execute([(int)$r['id']]);
            if ($claim->rowCount() !== 1) json_out(200, ['ok' => true, 'status' => 'pending', 'code' => (string)$r['code']]);

            $us = $pdo->prepare('SELECT * FROM users WHERE id = ? AND is_blocked = 0');
            $us->execute([(int)$r['user_id']]);
            $user = $us->fetch();
            if (!$user) json_out(200, ['ok' => true, 'status' => 'denied']);

            $csrf = user_login($pdo, (int)$user['id']);
            json_out(200, ['ok' => true, 'status' => 'ok', 'user' => user_full($pdo, $user), 'csrf' => $csrf]);
        case 'pending':
            json_out(200, ['ok' => true, 'status' => 'pending', 'code' => (string)$r['code']]);
        default:
            json_out(200, ['ok' => true, 'status' => 'expired']);
    }
} catch (Throwable $e) {
    error_log('login-check: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}