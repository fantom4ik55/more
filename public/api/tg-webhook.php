<?php
require __DIR__ . '/_telegram.php';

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
    // Пользователь заблокировал бота: больше не шлём ему рассылку
    if (isset($u['my_chat_member'])) {
        $m = $u['my_chat_member'];
        $chat = $m['chat'] ?? [];
        if (($chat['type'] ?? '') === 'private' && isset($chat['id'])
            && ($m['new_chat_member']['status'] ?? '') === 'kicked') {
            $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE chat_id = ?')->execute([(int)$chat['id']]);
        }
        exit('ok');
    }

    $msg = $u['message'] ?? null;
    if (!is_array($msg) || ($msg['chat']['type'] ?? '') !== 'private') exit('ok');

    $chatId = (int)$msg['chat']['id'];
    $text = trim((string)($msg['text'] ?? ''));
    $from = $msg['from'] ?? [];
    $username = substr((string)($from['username'] ?? ''), 0, 64);
    $first = mb_substr((string)($from['first_name'] ?? ''), 0, 120);

    // '/start site' и '/start@имя_бота' дают одну и ту же команду
    $cmd = strtolower((string)strtok($text, " @\n"));

    if ($cmd === '/start') {
        $pdo->prepare(
            'INSERT INTO subscribers (chat_id, username, first_name, is_active) VALUES (?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE username = VALUES(username), first_name = VALUES(first_name), is_active = 1'
        )->execute([$chatId, $username, $first]);

        tg_send_text((string)$chatId,
            "Вы подписаны на новости Greenery 🌿\nБудем присылать новинки и скидки, без спама.\n\nОтписаться можно в любой момент командой /stop");
    } elseif ($cmd === '/stop' || $cmd === '/unsubscribe') {
        $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE chat_id = ?')->execute([$chatId]);
        tg_send_text((string)$chatId, "Вы отписались от рассылки. Вернуться можно командой /start");
    } else {
        tg_send_text((string)$chatId,
            "Я присылаю новости магазина Greenery.\n/start — подписаться\n/stop — отписаться");
    }
} catch (Throwable $e) {
    error_log('webhook: ' . $e->getMessage());
    http_response_code(500);
    exit('error');
}

echo 'ok';