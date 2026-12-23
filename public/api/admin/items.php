<?php
require __DIR__ . '/../_notify.php';
require_admin();

$S = schema();
$type = (string)($_GET['type'] ?? '');
if (!isset($S[$type])) json_out(400, ['ok' => false, 'error' => 'Неизвестный раздел']);

$table = $S[$type]['table'];   // берётся только из нашего списка
$spec = $S[$type]['fields'];
$pdo = db();
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$method = $_SERVER['REQUEST_METHOD'];

function fetch_item(PDO $pdo, string $table, array $spec, int $id): ?array {
    $st = $pdo->prepare("SELECT * FROM `{$table}` WHERE id = ?");
    $st->execute([$id]);
    $row = $st->fetch();
    return $row ? cast_item($row, $spec) : null;
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query("SELECT * FROM `{$table}` ORDER BY sort_order, id")->fetchAll();
        $items = array_map(function ($r) use ($spec) {
            return cast_item($r, $spec);
        }, $rows);
        json_out(200, ['ok' => true, 'items' => $items]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    // Удаление
    if ($id && ($_GET['action'] ?? '') === 'delete') {
        $st = $pdo->prepare("DELETE FROM `{$table}` WHERE id = ?");
        $st->execute([$id]);
        json_out(200, ['ok' => true]);
    }

    $in = read_json();

    // Изменение
    if ($id) {
        [$data, $errors] = validate_fields($spec, $in, true);
        if ($errors) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errors]);
        if (!$data) json_out(422, ['ok' => false, 'error' => 'Нечего сохранять']);

        $sets = [];
        foreach (array_keys($data) as $col) $sets[] = "`{$col}` = ?";
        $vals = array_values($data);
        $vals[] = $id;

                // Был ли товар «нет в наличии» до этого изменения
        $wasOut = false;
        if (array_key_exists('stock', $data) && in_array($type, ['products', 'planters', 'fertilizers'], true)) {
            $o = $pdo->prepare("SELECT stock FROM `{$table}` WHERE id = ?");
            $o->execute([$id]);
            $oldStock = $o->fetchColumn();
            $wasOut = $oldStock !== false && $oldStock !== null && (int)$oldStock < 1;
        }

        $pdo->prepare("UPDATE `{$table}` SET " . implode(', ', $sets) . ' WHERE id = ?')->execute($vals);

        // Товар появился: сообщаем тем, у кого он в избранном
        $notified = 0;
        if ($wasOut && isset($data['stock']) && (int)$data['stock'] >= 1) {
            $kindMap = ['products' => 'plant', 'planters' => 'planter', 'fertilizers' => 'care'];
            $notified = notify_back_in_stock($pdo, $kindMap[$type], $id);
        }

        $item = fetch_item($pdo, $table, $spec, $id);
        if (!$item) json_out(404, ['ok' => false, 'error' => 'Запись не найдена']);
        json_out(200, ['ok' => true, 'item' => $item, 'notified' => $notified]);
    }

    // Создание
    [$data, $errors] = validate_fields($spec, $in, false);
    if ($errors) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errors]);

    if (!array_key_exists('sort_order', $data)) {
        $data['sort_order'] = (int)$pdo->query("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM `{$table}`")->fetchColumn();
    }

    $cols = array_map(function ($c) { return "`{$c}`"; }, array_keys($data));
    $marks = implode(', ', array_fill(0, count($data), '?'));
    $pdo->prepare("INSERT INTO `{$table}` (" . implode(', ', $cols) . ") VALUES ({$marks})")->execute(array_values($data));

    $item = fetch_item($pdo, $table, $spec, (int)$pdo->lastInsertId());
    json_out(201, ['ok' => true, 'item' => $item]);
} catch (Throwable $e) {
    error_log('items: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}