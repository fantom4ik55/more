<?php
// Обработка сообщений бота: подписка на рассылку и вход в личный кабинет.
// Используется и webhook-ом, и режимом опроса.
require_once __DIR__ . '/_telegram.php';
require_once __DIR__ . '/_account.php';

function tg_state_get(PDO $pdo, string $k): ?string {
    try {
        $st = $pdo->prepare('SELECT v FROM tg_state WHERE k = ?');
        $st->execute([$k]);
        $v = $st->fetchColumn();
        return $v === false ? null : (string)$v;
    } catch (Throwable $e) {
        return null;
    }
}

function tg_state_set(PDO $pdo, string $k, string $v): void {
    $pdo->prepare('INSERT INTO tg_state (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)')->execute([$k, $v]);
}

function tg_reply(int $chatId, string $text, ?array $markup = null): void {
    $p = ['chat_id' => $chatId, 'text' => $text, 'disable_web_page_preview' => true];
    if ($markup) $p['reply_markup'] = $markup;
    tg_call('sendMessage', $p);
}

// Одно сообщение от Telegram: подписка, отписка, вход, блокировка бота
function tg_process_update(PDO $pdo, array $u): void {
    // Пользователь заблокировал бота: больше не шлём ему рассылку
    if (isset($u['my_chat_member'])) {
        $m = $u['my_chat_member'];
        $chat = $m['chat'] ?? [];
        if (($chat['type'] ?? '') === 'private' && isset($chat['id'])
            && ($m['new_chat_member']['status'] ?? '') === 'kicked') {
            $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE chat_id = ?')->execute([(int)$chat['id']]);
        }
        return;
    }

    $msg = $u['message'] ?? null;
    if (!is_array($msg) || ($msg['chat']['type'] ?? '') !== 'private') return;

    $chatId = (int)$msg['chat']['id'];
    $from = $msg['from'] ?? [];

    // Номер телефона: подтверждение входа на сайт
    if (isset($msg['contact']) && is_array($msg['contact'])) {
        $r = account_bot_contact($pdo, $from, $msg['contact']);
        tg_reply($chatId, $r['text'], ['remove_keyboard' => true]);
        return;
    }

    $text = trim((string)($msg['text'] ?? ''));
    $username = substr((string)($from['username'] ?? ''), 0, 64);
    $first = mb_substr((string)($from['first_name'] ?? ''), 0, 120);

    // «/start login_ТОКЕН», «/start site» и «/start@имя_бота» разбираем на команду и параметр
    $parts = preg_split('/\s+/', $text, 2);
    $cmd = strtolower((string)strtok((string)($parts[0] ?? ''), '@'));
    $arg = trim((string)($parts[1] ?? ''));

    if ($cmd === '/start' && strpos($arg, 'login_') === 0) {
        $r = account_bot_start($pdo, substr($arg, 6), $chatId);
        if (!$r['ok']) {
            tg_reply($chatId, 'Ссылка для входа недействительна или устарела. Вернитесь на сайт и нажмите «Войти через Telegram» ещё раз.', ['remove_keyboard' => true]);
            return;
        }

        $origin = site_origin();
        $policy = $origin ? "\n\nПолитика конфиденциальности: {$origin}/privacy" : '';
        tg_reply(
            $chatId,
            "Вход на сайт магазина\n\nКод на экране сайта: {$r['code']}\nЕсли код другой или вы не открывали страницу входа, не продолжайте.\n\n"
            . "Нажмите кнопку «Поделиться номером» ниже. Так вы подтверждаете номер телефона и соглашаетесь на обработку персональных данных для работы личного кабинета." . $policy,
            [
                'keyboard' => [[['text' => 'Поделиться номером', 'request_contact' => true]]],
                'resize_keyboard' => true,
                'one_time_keyboard' => true,
            ]
        );
        return;
    }

    if ($cmd === '/start') {
        $pdo->prepare(
            'INSERT INTO subscribers (chat_id, username, first_name, is_active) VALUES (?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE username = VALUES(username), first_name = VALUES(first_name), is_active = 1'
        )->execute([$chatId, $username, $first]);

        tg_send_text((string)$chatId,
            "Вы подписаны на новости Море цветов 🌿\nБудем присылать новинки и скидки, без спама.\n\nОтписаться можно в любой момент командой /stop");
    } elseif ($cmd === '/stop' || $cmd === '/unsubscribe') {
        $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE chat_id = ?')->execute([$chatId]);
        tg_send_text((string)$chatId, "Вы отписались от рассылки. Вернуться можно командой /start");
    } else {
        tg_send_text((string)$chatId,
            "Я присылаю новости магазина Море цветов.\n/start — подписаться\n/stop — отписаться");
    }
}

// Режим опроса: забирает новые сообщения у Telegram и обрабатывает их.
// $budget: сколько секунд можно работать.
function tg_poll_run(PDO $pdo, int $budget = 20): array {
    if (tg_cfg()['token'] === '') {
        return ['ok' => false, 'error' => 'Токен бота не задан в config.php', 'processed' => 0];
    }
    try {
        $pdo->query('SELECT 1 FROM tg_state LIMIT 1');
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => 'Нет таблицы tg_state. Выполните SQL из инструкции в phpMyAdmin.', 'processed' => 0];
    }

    // Не даём двум опросам работать одновременно
    $got = $pdo->query("SELECT GET_LOCK('Море цветов_tg_poll', 0)")->fetchColumn();
    if ((int)$got !== 1) return ['ok' => true, 'busy' => true, 'processed' => 0];

    $processed = 0;
    $error = '';
    $offset = 0;

    try {
        $started = microtime(true);
        $offset = (int)(tg_state_get($pdo, 'offset') ?? 0);
        $checked = false;

        while (true) {
            $left = $budget - (microtime(true) - $started);
            if ($left < 2) break;

            $timeout = (int)max(0, min(8, floor($left - 2)));
            $params = ['limit' => 100, 'timeout' => $timeout, 'allowed_updates' => ['message', 'my_chat_member']];
            if ($offset > 0) $params['offset'] = $offset;

            $r = tg_call('getUpdates', $params, $timeout + 8);

            if (!$r['ok']) {
                // 409: у бота ещё включён webhook, выключаем его и пробуем снова
                if ($r['code'] === 409 && !$checked) {
                    $checked = true;
                    tg_call('deleteWebhook', ['drop_pending_updates' => false]);
                    continue;
                }
                $error = $r['description'];
                break;
            }

            $updates = is_array($r['result']) ? $r['result'] : [];
            foreach ($updates as $u) {
                try {
                    tg_process_update($pdo, $u);
                    $processed++;
                    $offset = max($offset, (int)($u['update_id'] ?? 0) + 1);
                } catch (Throwable $e) {
                    error_log('tg update: ' . $e->getMessage());
                    $error = 'Ошибка базы данных при обработке сообщения';
                    break 2;
                }
            }

            if ($updates) tg_state_set($pdo, 'offset', (string)$offset);
            if (!$updates && $timeout === 0) break;
        }

        if ($offset > 0) tg_state_set($pdo, 'offset', (string)$offset);
        tg_state_set($pdo, 'last_poll', (string)time());
    } finally {
        $pdo->query("SELECT RELEASE_LOCK('Море цветов_tg_poll')");
    }

    return ['ok' => $error === '', 'error' => $error, 'processed' => $processed];
}