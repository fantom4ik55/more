<?php
require_once __DIR__ . '/../_tg_updates.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$in = read_json();
$id = (int)($in['id'] ?? 0);
$token = (string)($in['token'] ?? '');
if ($id < 1 || !preg_match('/^[a-f0-9]{32}$/', $token)) json_out(400, ['ok' => false, 'error' => 'Некорректный запрос']);

$pdo = db();
$sql = 'SELECT id, status, user_id, (expires_at > NOW()) AS alive FROM login_requests WHERE id = ? AND token_hash = ?';

try {
    $st = $pdo->prepare($sql);
    $st->execute([$id, lr_hash($token)]);
    $r = $st->fetch();
    if (!$r || !(int)$r['alive']) json_out(200, ['ok' => true, 'status' => 'expired']);

    // Режим опроса: быстро спрашиваем Telegram, нет ли новых сообщений (cron для этого не обязателен)
    if ((cfg()['telegram']['mode'] ?? 'webhook') === 'polling' && $r['status'] !== 'approved') {
        try {
            tg_poll_run($pdo, 4);
        } catch (Throwable $e) {
            error_log('login poll: ' . $e->getMessage());
        }
        $st->execute([$id, lr_hash($token)]);
        $r = $st->fetch();
        if (!$r || !(int)$r['alive']) json_out(200, ['ok' => true, 'status' => 'expired']);
    }

    switch ($r['status']) {
        case 'awaiting':
            json_out(200, ['ok' => true, 'status' => 'awaiting']);
        case 'denied':
            json_out(200, ['ok' => true, 'status' => 'denied']);
        case 'approved':
            // Забираем вход один раз
            $claim = $pdo->prepare("UPDATE login_requests SET status = 'used' WHERE id = ? AND status = 'approved'");
            $claim->execute([$id]);
            if ($claim->rowCount() !== 1) json_out(200, ['ok' => true, 'status' => 'pending']);

            $us = $pdo->prepare('SELECT * FROM users WHERE id = ? AND is_blocked = 0');
            $us->execute([(int)$r['user_id']]);
            $user = $us->fetch();
            if (!$user) json_out(200, ['ok' => true, 'status' => 'denied']);

            $csrf = user_login($pdo, (int)$user['id']);
            json_out(200, ['ok' => true, 'status' => 'ok', 'user' => user_full($pdo, $user), 'csrf' => $csrf]);
        case 'pending':
            json_out(200, ['ok' => true, 'status' => 'pending']);
        default:
            json_out(200, ['ok' => true, 'status' => 'expired']);
    }
} catch (Throwable $e) {
    error_log('login-check: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}