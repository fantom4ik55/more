<?php
require_once __DIR__ . '/../_telegram.php';
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = require_user();
$pdo = db();
$uid = (int)$u['id'];
$action = (string)($_GET['action'] ?? 'add');
$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];

try {
    // Свой отзыв можно удалить
    if ($action === 'delete') {
        $id = (int)($_GET['id'] ?? 0);
        $pdo->prepare('DELETE FROM comments WHERE id = ? AND user_id = ?')->execute([$id, $uid]);
        json_out(200, ['ok' => true]);
    }
    if ($action !== 'add') json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);

    $in = read_json();
    $kind = (string)($in['kind'] ?? '');
    $itemId = (int)($in['id'] ?? 0);
    if (!isset($TABLES[$kind]) || $itemId < 1) json_out(400, ['ok' => false, 'error' => 'Товар не найден']);

    $st = $pdo->prepare("SELECT name FROM `{$TABLES[$kind]}` WHERE id = ? AND is_active = 1");
    $st->execute([$itemId]);
    $itemName = $st->fetchColumn();
    if ($itemName === false) json_out(404, ['ok' => false, 'error' => 'Товар не найден']);

    // ── Проверка текста ──
    $body = is_string($in['body'] ?? null) ? $in['body'] : '';
    if (!mb_check_encoding($body, 'UTF-8')) json_out(422, ['ok' => false, 'error' => 'Некорректные символы в отзыве', 'fields' => ['body' => 'Некорректные символы']]);
    $body = str_replace("\r\n", "\n", $body);
    $body = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/', '', $body);
    $body = trim((string)preg_replace("/\n{3,}/", "\n\n", $body));

    $f = [];
    if (mb_strlen($body) < 3) $f['body'] = 'Напишите хотя бы пару слов';
    elseif (mb_strlen($body) > 1000) $f['body'] = 'Не длиннее 1000 символов';
    elseif (preg_match('~https?://|www\.|t\.me/|@[a-z0-9_]{4,}~i', $body)) $f['body'] = 'Ссылки и контакты в отзывах не разрешены';

    $rating = $in['rating'] ?? null;
    if ($rating !== null && $rating !== '') {
        if (!is_numeric($rating) || (int)$rating < 1 || (int)$rating > 5) $f['rating'] = 'Оценка от 1 до 5';
        else $rating = (int)$rating;
    } else {
        $rating = null;
    }
    if ($f) json_out(422, ['ok' => false, 'error' => 'Проверьте отзыв', 'fields' => $f]);

    // ── Ограничения ──
    $st = $pdo->prepare('SELECT COUNT(*) FROM comments WHERE user_id = ? AND kind = ? AND item_id = ?');
    $st->execute([$uid, $kind, $itemId]);
    if ((int)$st->fetchColumn() > 0) json_out(422, ['ok' => false, 'error' => 'Вы уже оставили отзыв к этому товару']);

    $st = $pdo->prepare('SELECT COUNT(*) FROM comments WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)');
    $st->execute([$uid]);
    if ((int)$st->fetchColumn() >= 5) json_out(429, ['ok' => false, 'error' => 'Слишком много отзывов за короткое время. Попробуйте позже.']);

    // На сайте показываем только имя
    $first = trim((string)strtok((string)$u['name'], ' '));
    $author = $first !== '' ? mb_substr($first, 0, 60) : 'Покупатель';

    $pdo->prepare('INSERT INTO comments (kind, item_id, user_id, author, rating, body) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$kind, $itemId, $uid, $author, $rating, $body]);
    $cid = (int)$pdo->lastInsertId();

    // Уведомление владельцу (если Telegram недоступен, отзыв всё равно сохранён)
    $c = tg_cfg();
    if ($c['token'] !== '' && $c['chat_id'] !== '') {
        $esc = function ($s) { return htmlspecialchars((string)$s, ENT_NOQUOTES, 'UTF-8'); };
        tg_call('sendMessage', [
            'chat_id' => $c['chat_id'],
            'text' => "💬 <b>Новый отзыв</b>\n\n<b>Товар:</b> " . $esc($itemName)
                . "\n<b>Автор:</b> " . $esc($author) . ' (' . $esc($u['phone']) . ')'
                . ($rating ? "\n<b>Оценка:</b> {$rating} из 5" : '')
                . "\n\n" . $esc(mb_substr($body, 0, 500))
                . "\n\nСкрыть отзыв можно в админке, вкладка «Отзывы».",
            'parse_mode' => 'HTML',
            'disable_web_page_preview' => true,
        ], 12);
    }

    json_out(200, [
        'ok' => true,
        'item' => [
            'id' => $cid,
            'author' => $author,
            'rating' => $rating,
            'body' => $body,
            'created_at' => date('Y-m-d H:i:s'),
            'mine' => true,
        ],
    ]);
} catch (Throwable $e) {
    error_log('comment: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось сохранить отзыв']);
}