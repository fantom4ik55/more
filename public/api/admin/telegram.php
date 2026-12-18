<?php
require __DIR__ . '/../_tg_updates.php';
require_admin();
session_write_close();

$c = tg_cfg();
$mode = ((cfg()['telegram']['mode'] ?? 'webhook') === 'polling') ? 'polling' : 'webhook';
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function tg_status_payload(array $c, string $mode, PDO $pdo, array $extra = []): array {
    $out = [
        'ok' => true,
        'mode' => $mode,
        'configured' => $c['token'] !== '',
        'secret_ok' => (bool)preg_match('/^[A-Za-z0-9_-]{16,256}$/', $c['secret']),
        'bot' => null,
        'webhook' => null,
        'error' => '',
        'expected' => '',
        'poll_url' => '',
        'last_poll_ago' => null,
        'state_ok' => true,
        'subscribers' => ['active' => 0, 'total' => 0],
    ] + $extra;

    $row = $pdo->query('SELECT COUNT(*) AS total, COALESCE(SUM(is_active), 0) AS active FROM subscribers')->fetch();
    $out['subscribers'] = ['active' => (int)$row['active'], 'total' => (int)$row['total']];

    $origin = site_origin();
    $out['expected'] = $origin ? $origin . '/api/tg-webhook.php' : '';

    if ($mode === 'polling') {
        try {
            $pdo->query('SELECT 1 FROM tg_state LIMIT 1');
            $lp = tg_state_get($pdo, 'last_poll');
            $out['last_poll_ago'] = $lp !== null ? max(0, time() - (int)$lp) : null;
        } catch (Throwable $e) {
            $out['state_ok'] = false;
        }
        if ($origin && $out['secret_ok']) {
            $out['poll_url'] = $origin . '/api/tg-poll.php?k=' . rawurlencode($c['secret']);
        }
    }

    if ($c['token'] === '') return $out;

    $me = tg_call('getMe');
    if (!$me['ok']) {
        $out['error'] = $me['description'];
        return $out;
    }
    $out['bot'] = [
        'username' => (string)($me['result']['username'] ?? ''),
        'name' => (string)($me['result']['first_name'] ?? ''),
    ];

    $wh = tg_call('getWebhookInfo');
    if ($wh['ok']) {
        $w = $wh['result'];
        $out['webhook'] = [
            'url' => (string)strtok((string)($w['url'] ?? ''), '?'),
            'pending' => (int)($w['pending_update_count'] ?? 0),
            'last_error' => (string)($w['last_error_message'] ?? ''),
            'last_error_date' => !empty($w['last_error_date']) ? date('Y-m-d H:i', (int)$w['last_error_date']) : '',
        ];
    }
    return $out;
}

try {
    if ($method === 'POST' && $action === 'setup') {
        if ($c['token'] === '') json_out(422, ['ok' => false, 'error' => 'Токен бота не задан в config.php']);

        $commands = ['commands' => [
            ['command' => 'start', 'description' => 'Подписаться на новости'],
            ['command' => 'stop', 'description' => 'Отписаться'],
        ]];

        if ($mode === 'polling') {
            $r = tg_call('deleteWebhook', ['drop_pending_updates' => false]);
            if (!$r['ok']) json_out(502, ['ok' => false, 'error' => 'Telegram: ' . $r['description']]);
            tg_call('setMyCommands', $commands);
            $poll = tg_poll_run($pdo, 6);
            json_out(200, tg_status_payload($c, $mode, $pdo, ['poll' => $poll]));
        }

        if (!preg_match('/^[A-Za-z0-9_-]{16,256}$/', $c['secret'])) {
            json_out(422, ['ok' => false, 'error' => 'В config.php задайте webhook_secret: 16–64 символа, латиница, цифры, _ и -']);
        }
        $origin = site_origin();
        if (!$origin) {
            json_out(422, ['ok' => false, 'error' => 'Webhook работает только по HTTPS. Откройте админку по адресу https://...']);
        }

        $r = tg_call('setWebhook', [
            'url' => $origin . '/api/tg-webhook.php?k=' . rawurlencode($c['secret']),
            'secret_token' => $c['secret'],
            'allowed_updates' => ['message', 'my_chat_member'],
            'max_connections' => 10,
        ]);
        if (!$r['ok']) json_out(502, ['ok' => false, 'error' => 'Telegram: ' . $r['description']]);
        tg_call('setMyCommands', $commands);
    } elseif ($method === 'POST' && $action === 'poll') {
        $extra = [];
        if ($mode === 'polling' && $c['token'] !== '') $extra['poll'] = tg_poll_run($pdo, 6);
        json_out(200, tg_status_payload($c, $mode, $pdo, $extra));
    } elseif ($method !== 'GET') {
        json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
    }

    json_out(200, tg_status_payload($c, $mode, $pdo));
} catch (Throwable $e) {
    error_log('tg status: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}
