<?php
require_once __DIR__ . '/_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$kind = (string)($_GET['kind'] ?? '');
$id = (int)($_GET['id'] ?? 0);
if (!in_array($kind, ['plant', 'planter', 'care'], true) || $id < 1) json_out(400, ['ok' => false, 'error' => 'Товар не найден']);

$empty = ['ok' => true, 'items' => [], 'count' => 0, 'rated' => 0, 'avg' => 0, 'posted' => false];

$pdo = db_or_null();
if (!$pdo) json_out(200, $empty);

try {
    $u = current_user();
    $uid = $u ? (int)$u['id'] : 0;

    $st = $pdo->prepare(
        "SELECT id, user_id, author, rating, body, created_at FROM comments
         WHERE kind = ? AND item_id = ? AND status = 'visible' ORDER BY id DESC LIMIT 100"
    );
    $st->execute([$kind, $id]);
    $items = array_map(function ($r) use ($uid) {
        return [
            'id' => (int)$r['id'],
            'author' => $r['author'] !== '' ? $r['author'] : 'Покупатель',
            'rating' => $r['rating'] !== null ? (int)$r['rating'] : null,
            'body' => (string)$r['body'],
            'created_at' => $r['created_at'],
            'mine' => $uid > 0 && (int)$r['user_id'] === $uid,
        ];
    }, $st->fetchAll());

    $st = $pdo->prepare(
        "SELECT COUNT(*) AS c, COUNT(rating) AS rc, AVG(rating) AS av FROM comments
         WHERE kind = ? AND item_id = ? AND status = 'visible'"
    );
    $st->execute([$kind, $id]);
    $s = $st->fetch();

    $posted = false;
    if ($uid > 0) {
        $st = $pdo->prepare('SELECT COUNT(*) FROM comments WHERE user_id = ? AND kind = ? AND item_id = ?');
        $st->execute([$uid, $kind, $id]);
        $posted = (int)$st->fetchColumn() > 0;
    }

    json_out(200, [
        'ok' => true,
        'items' => $items,
        'count' => (int)$s['c'],
        'rated' => (int)$s['rc'],
        'avg' => $s['av'] !== null ? round((float)$s['av'], 1) : 0,
        'posted' => $posted,
    ]);
} catch (Throwable $e) {
    error_log('comments: ' . $e->getMessage());
    json_out(200, $empty); // нет таблицы: страница товара работает без отзывов
}