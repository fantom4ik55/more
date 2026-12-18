<?php
// Общие функции для работы с Telegram Bot API.
require_once __DIR__ . '/_lib.php';
error_log('HTTPS: ' . var_export($_SERVER['HTTPS'] ?? null, true));
error_log('XFP: ' . var_export($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? null, true));
error_log('HOST: ' . var_export($_SERVER['HTTP_HOST'] ?? null, true));
function tg_cfg(): array {
    $t = cfg()['telegram'] ?? [];
    return [
        'token' => (string)($t['token'] ?? ''),
        'chat_id' => (string)($t['chat_id'] ?? ''),
        'bot' => ltrim((string)($t['bot_username'] ?? ''), '@'),
        'secret' => (string)($t['webhook_secret'] ?? ''),
        'api' => rtrim((string)($t['api'] ?? 'https://api.telegram.org'), '/'),
    ];
}

// Вызов метода Bot API.
// Возвращает ['ok' => bool, 'result' => mixed, 'code' => int, 'description' => string, 'retry_after' => int]
function tg_call(string $method, array $params = [], int $timeout = 12): array {
    $c = tg_cfg();
    if ($c['token'] === '') {
        return ['ok' => false, 'code' => 0, 'description' => 'Токен бота не задан в config.php'];
    }
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'code' => 0, 'description' => 'На хостинге не включено расширение curl'];
    }

    $ch = curl_init("{$c['api']}/bot{$c['token']}/{$method}");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $params ? json_encode($params, JSON_UNESCAPED_UNICODE) : '{}',
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT => $timeout,
    ]);
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);

    if ($raw === false) {
        error_log("Telegram {$method}: {$err}");
        return ['ok' => false, 'code' => 0, 'description' => 'Нет связи с Telegram'];
    }

    $j = json_decode($raw, true);
    if (!is_array($j)) {
        return ['ok' => false, 'code' => 0, 'description' => 'Некорректный ответ Telegram'];
    }
    if (!empty($j['ok'])) {
        return ['ok' => true, 'result' => $j['result'] ?? null, 'code' => 200, 'description' => ''];
    }

    return [
        'ok' => false,
        'code' => (int)($j['error_code'] ?? 0),
        'description' => (string)($j['description'] ?? 'Ошибка Telegram'),
        'retry_after' => (int)($j['parameters']['retry_after'] ?? 0),
    ];
}

function tg_send_text(string $chatId, string $text): array {
    return tg_call('sendMessage', [
        'chat_id' => $chatId,
        'text' => $text,
        'disable_web_page_preview' => true,
    ]);
}

// Адрес сайта по HTTPS или null (нужен для webhook и ссылок на фото)
function site_origin(): ?string {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = (string)($_SERVER['HTTP_HOST'] ?? '');
    if (!$https || !preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host)) return null;
    return 'https://' . $host;
}