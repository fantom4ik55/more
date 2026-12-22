<?php
require_once __DIR__ . '/../_account.php';

$u = require_user();
$pdo = db();
$uid = (int)$u['id'];
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');
const KEY_RE = '/^(plant|planter|care)-(\d{1,9})$/';

function fav_keys(PDO $pdo, int $uid): array {
    $st = $pdo->prepare('SELECT kind, item_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC, item_id DESC LIMIT 300');
    $st->execute([$uid]);
    return array_map(function ($r) {
        return $r['kind'] . '-' . (int)$r['item_id'];
    }, $st->fetchAll());
}

try {
    if ($method === 'GET') json_out(200, ['ok' => true, 'keys' => fav_keys($pdo, $uid)]);
    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $in = read_json();

    if ($action === 'toggle') {
        $key = (string)($in['key'] ?? '');
        if (!preg_match(KEY_RE, $key, $m)) json_out(422, ['ok' => false, 'error' => 'Некорректный товар']);

        $del = $pdo->prepare('DELETE FROM favorites WHERE user_id = ? AND kind = ? AND item_id = ?');
        $del->execute([$uid, $m[1], (int)$m[2]]);

        if ($del->rowCount() === 0) {
            $cnt = $pdo->prepare('SELECT COUNT(*) FROM favorites WHERE user_id = ?');
            $cnt->execute([$uid]);
            if ((int)$cnt->fetchColumn() >= 200) {
                json_out(422, ['ok' => false, 'error' => 'В избранном не может быть больше 200 товаров']);
            }
            $pdo->prepare('INSERT IGNORE INTO favorites (user_id, kind, item_id) VALUES (?, ?, ?)')->execute([$uid, $m[1], (int)$m[2]]);
        }
        json_out(200, ['ok' => true, 'keys' => fav_keys($pdo, $uid)]);
    }

    if ($action === 'merge') {
        $keys = is_array($in['keys'] ?? null) ? array_slice($in['keys'], 0, 100) : [];
        $ins = $pdo->prepare('INSERT IGNORE INTO favorites (user_id, kind, item_id) VALUES (?, ?, ?)');
        foreach ($keys as $k) {
            if (is_string($k) && preg_match(KEY_RE, $k, $m)) $ins->execute([$uid, $m[1], (int)$m[2]]);
        }
        json_out(200, ['ok' => true, 'keys' => fav_keys($pdo, $uid)]);
    }

    json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);
} catch (Throwable $e) {
    error_log('favorites: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}