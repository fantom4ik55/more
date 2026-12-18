<?php
require __DIR__ . '/../_telegram.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function active_count(PDO $pdo): int {
    return (int)$pdo->query('SELECT COUNT(*) FROM subscribers WHERE is_active = 1')->fetchColumn();
}

// Проверка полей сообщения. Возвращает [данные, ошибки_по_полям]
function parse_message(array $in): array {
    $err = [];
    $text = is_string($in['text'] ?? null) ? $in['text'] : '';
    $text = trim(str_replace("\r\n", "\n", $text));
    $text = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/', '', $text);
    $photo = is_string($in['photo'] ?? null) ? trim($in['photo']) : '';
    $bt = is_string($in['button_text'] ?? null) ? trim($in['button_text']) : '';
    $bu = is_string($in['button_url'] ?? null) ? trim($in['button_url']) : '';

    $max = $photo !== '' ? 1000 : 4000;
    if ($text === '') $err['text'] = 'Введите текст сообщения';
    elseif (!mb_check_encoding($text, 'UTF-8')) $err['text'] = 'Некорректные символы';
    elseif (mb_strlen($text) > $max) $err['text'] = "Не длиннее {$max} символов" . ($photo !== '' ? ' (с фото)' : '');

    if ($photo !== '' && !preg_match('/^\/uploads\/[A-Za-z0-9._-]+$/', $photo)) {
        $err['photo'] = 'Некорректный путь к картинке';
    }

    if ($bt !== '' || $bu !== '') {
        if ($bt === '') $err['button_text'] = 'Введите текст кнопки';
        elseif (mb_strlen($bt) > 40) $err['button_text'] = 'Не длиннее 40 символов';
        if ($bu === '') $err['button_url'] = 'Введите ссылку';
        elseif (!preg_match('~^https?://\S+$~i', $bu) || mb_strlen($bu) > 255) $err['button_url'] = 'Ссылка вида https://...';
    }

    return [['text' => $text, 'photo' => $photo, 'button_text' => $bt, 'button_url' => $bu], $err];
}

// Какой метод Telegram вызвать и с какими параметрами
function build_payload(string $chatId, array $m, ?string $origin): array {
    $markup = ($m['button_text'] !== '' && $m['button_url'] !== '')
        ? ['inline_keyboard' => [[['text' => $m['button_text'], 'url' => $m['button_url']]]]]
        : null;

    if ($m['photo'] !== '') {
        $p = ['chat_id' => $chatId, 'photo' => $origin . $m['photo'], 'caption' => $m['text']];
        if ($markup) $p['reply_markup'] = $markup;
        return ['sendPhoto', $p];
    }

    $p = ['chat_id' => $chatId, 'text' => $m['text'], 'disable_web_page_preview' => true];
    if ($markup) $p['reply_markup'] = $markup;
    return ['sendMessage', $p];
}

function progress(array $b, array $extra = []): array {
    return $extra + [
        'ok' => true,
        'status' => $b['status'],
        'sent' => (int)$b['sent_count'],
        'failed' => (int)$b['failed_count'],
        'total' => (int)$b['total'],
    ];
}

try {
    // ── История ──
    if ($method === 'GET') {
        $rows = $pdo->query(
            'SELECT id, body, photo, button_text, button_url, status, total, sent_count, failed_count, last_error, created_at
             FROM broadcasts ORDER BY id DESC LIMIT 30'
        )->fetchAll();

        $items = array_map(function ($r) {
            return [
                'id' => (int)$r['id'],
                'text' => (string)$r['body'],
                'photo' => $r['photo'],
                'status' => $r['status'],
                'total' => (int)$r['total'],
                'sent' => (int)$r['sent_count'],
                'failed' => (int)$r['failed_count'],
                'error' => $r['last_error'],
                'created_at' => $r['created_at'],
            ];
        }, $rows);

        json_out(200, ['ok' => true, 'active' => active_count($pdo), 'items' => $items]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    // ── Тест: только владельцу ──
    if ($action === 'test') {
        [$m, $err] = parse_message(read_json());
        if ($err) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $err]);

        $c = tg_cfg();
        if ($c['chat_id'] === '') json_out(422, ['ok' => false, 'error' => 'В config.php не задан chat_id владельца']);

        $origin = site_origin();
        if ($m['photo'] !== '' && !$origin) json_out(422, ['ok' => false, 'error' => 'Для рассылки с фото нужен сайт по HTTPS']);

        [$tgMethod, $params] = build_payload($c['chat_id'], $m, $origin);
        $r = tg_call($tgMethod, $params, 15);
        if (!$r['ok']) json_out(502, ['ok' => false, 'error' => 'Telegram: ' . $r['description']]);

        json_out(200, ['ok' => true]);
    }

    // ── Создание рассылки ──
    if ($action === 'create') {
        [$m, $err] = parse_message(read_json());
        if ($err) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $err]);

        if ($m['photo'] !== '' && !site_origin()) {
            json_out(422, ['ok' => false, 'error' => 'Для рассылки с фото нужен сайт по HTTPS']);
        }

        $n = active_count($pdo);
        if ($n === 0) json_out(422, ['ok' => false, 'error' => 'Пока нет ни одного подписчика']);

        $pdo->prepare(
            'INSERT INTO broadcasts (body, photo, button_text, button_url, status, total) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$m['text'], $m['photo'], $m['button_text'], $m['button_url'], 'sending', $n]);

        json_out(201, ['ok' => true, 'id' => (int)$pdo->lastInsertId(), 'total' => $n]);
    }

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) json_out(400, ['ok' => false, 'error' => 'Не указана рассылка']);

    $st = $pdo->prepare('SELECT * FROM broadcasts WHERE id = ?');
    $st->execute([$id]);
    $b = $st->fetch();
    if (!$b) json_out(404, ['ok' => false, 'error' => 'Рассылка не найдена']);

    // ── Отмена ──
    if ($action === 'cancel') {
        $pdo->prepare("UPDATE broadcasts SET status = 'cancelled', locked_until = NULL WHERE id = ? AND status = 'sending'")->execute([$id]);
        $st->execute([$id]);
        json_out(200, progress($st->fetch()));
    }

    // ── Отправка одной порции ──
    if ($action === 'send') {
        if ($b['status'] !== 'sending') json_out(200, progress($b));

        @set_time_limit(60);
        ignore_user_abort(true);

        // Защита от двух одновременных отправок одной рассылки
        $lock = $pdo->prepare(
            'UPDATE broadcasts SET locked_until = (NOW() + INTERVAL 40 SECOND)
             WHERE id = ? AND (locked_until IS NULL OR locked_until < NOW())'
        );
        $lock->execute([$id]);
        if ($lock->rowCount() === 0) {
            json_out(409, ['ok' => false, 'error' => 'Рассылка уже отправляется. Проверьте другие вкладки.']);
        }

        $m = ['text' => (string)$b['body'], 'photo' => $b['photo'], 'button_text' => $b['button_text'], 'button_url' => $b['button_url']];
        $origin = site_origin();
        $cursor = (int)$b['cursor_id'];

        $q = $pdo->prepare('SELECT id, chat_id FROM subscribers WHERE is_active = 1 AND id > ? ORDER BY id LIMIT 25');
        $q->execute([$cursor]);
        $rows = $q->fetchAll();

        $sent = 0;
        $failed = 0;
        $wait = 0;
        $error = '';
        $fatal = false;
        $started = microtime(true);
        $deactivate = $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE id = ?');

        foreach ($rows as $r) {
            if (microtime(true) - $started > 20) break;

            [$tgMethod, $params] = build_payload((string)$r['chat_id'], $m, $origin);
            $res = tg_call($tgMethod, $params, 15);

            if ($res['ok']) {
                $sent++;
                $cursor = (int)$r['id'];
            } elseif ($res['code'] === 429) {
                // Слишком часто: этого получателя повторим в следующей порции
                $wait = max(1, min(30, (int)($res['retry_after'] ?? 1)));
                break;
            } elseif ($res['code'] === 403 || ($res['code'] === 400 && stripos($res['description'], 'chat not found') !== false)) {
                // Человек заблокировал бота или удалил аккаунт
                $failed++;
                $cursor = (int)$r['id'];
                $deactivate->execute([(int)$r['id']]);
            } elseif ($res['code'] === 0 || $res['code'] >= 500) {
                // Нет связи или сбой Telegram: остановимся, можно продолжить позже
                $error = $res['description'] ?: 'Сбой Telegram';
                break;
            } else {
                // Ошибка самого сообщения (плохая ссылка, фото недоступно): так не отправится никому
                $error = $res['description'];
                $fatal = true;
                break;
            }
            usleep(50000);
        }

        $status = 'sending';
        if ($fatal) {
            $status = 'failed';
        } else {
            $left = $pdo->prepare('SELECT COUNT(*) FROM subscribers WHERE is_active = 1 AND id > ?');
            $left->execute([$cursor]);
            if ((int)$left->fetchColumn() === 0 && $wait === 0 && $error === '') $status = 'done';
        }

        $pdo->prepare(
            'UPDATE broadcasts SET sent_count = sent_count + ?, failed_count = failed_count + ?, cursor_id = ?,
             status = ?, last_error = ?, locked_until = NULL WHERE id = ?'
        )->execute([$sent, $failed, $cursor, $status, mb_substr($error, 0, 250), $id]);

        $st->execute([$id]);
        json_out(200, progress($st->fetch(), ['wait' => $wait, 'error' => $error]));
    }

    json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);
} catch (Throwable $e) {
    error_log('broadcast: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}