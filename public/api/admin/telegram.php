<?php
require __DIR__ . '/../_telegram.php';
require_admin();

$c = tg_cfg();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function tg_status_payload(array $c, PDO $pdo): array {
    $out = [
        'ok' => true,
        'configured' => $c['token'] !== '',
        'secret_ok' => (bool)preg_match('/^[A-Za-z0-9_-]{16,256}$/', $c['secret']),
        'bot' => null,
        'webhook' => null,
        'error' => '',
        'expected' => '',
        'subscribers' => ['active' => 0, 'total' => 0],
    ];

    $row = $pdo->query('SELECT COUNT(*) AS total, COALESCE(SUM(is_active), 0) AS active FROM subscribers')->fetch();
    $out['subscribers'] = ['active' => (int)$row['active'], 'total' => (int)$row['total']];

    $origin = site_origin();
    $out['expected'] = $origin ? $origin . '/api/tg-webhook.php' : '';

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

        tg_call('setMyCommands', ['commands' => [
            ['command' => 'start', 'description' => 'Подписаться на новости'],
            ['command' => 'stop', 'description' => 'Отписаться'],
        ]]);
    } elseif ($method !== 'GET') {
        json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
    }

    json_out(200, tg_status_payload($c, $pdo));
} catch (Throwable $e) {
    error_log('tg status: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}