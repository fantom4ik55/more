<?php
require __DIR__ . '/../_notify.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$STATUSES = ['new', 'confirmed', 'shipped', 'done', 'cancelled'];
$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];

function cast_order(array $r): array {
    $items = json_decode((string)$r['items'], true);
    return [
        'id' => (int)$r['id'],
        'number' => $r['number'],
        'name' => $r['name'],
        'phone' => $r['phone'],
        'email' => $r['email'],
        'delivery' => $r['delivery'],
        'address' => $r['address'],
        'comment' => $r['comment'],
        'promo' => $r['promo'],
        'subtotal' => (float)$r['subtotal'],
        'discount' => (float)$r['discount'],
        'delivery_price' => (float)$r['delivery_price'],
        'total' => (float)$r['total'],
        'items' => is_array($items) ? $items : [],
        'status' => $r['status'],
        'created_at' => $r['created_at'],
    ];
}

// Остатки: $dir = 1 вернуть на склад, -1 снова забрать. Возвращает текст ошибки или null.
// В $restocked попадают товары, которые были «нет в наличии» и снова появились.
function stock_adjust(PDO $pdo, array $tables, array $items, int $dir, array &$restocked = []): ?string {
    foreach ($items as $it) {
        $kind = (string)($it['kind'] ?? '');
        $id = (int)($it['id'] ?? 0);
        $qty = (int)($it['qty'] ?? 0);
        if (!isset($tables[$kind]) || $id < 1 || $qty < 1) continue;
        $t = $tables[$kind];

        $st = $pdo->prepare("SELECT name, stock FROM `{$t}` WHERE id = ? FOR UPDATE");
        $st->execute([$id]);
        $r = $st->fetch();
        if (!$r || $r['stock'] === null) continue; // товара нет или остатки не ведутся

        if ($dir < 0) {
            if ((int)$r['stock'] < $qty) {
                return 'Не хватает товара «' . $r['name'] . '» на складе (осталось ' . (int)$r['stock'] . '), чтобы вернуть заказ в работу.';
            }
            $pdo->prepare("UPDATE `{$t}` SET stock = stock - ? WHERE id = ?")->execute([$qty, $id]);
        } else {
            if ((int)$r['stock'] < 1) $restocked[] = [$kind, $id];
            $pdo->prepare("UPDATE `{$t}` SET stock = stock + ? WHERE id = ?")->execute([$qty, $id]);
        }
    }
    return null;
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM orders ORDER BY id DESC LIMIT 200')->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_order', $rows)]);
    }

    if ($method === 'POST' && ($_GET['action'] ?? '') === 'status') {
        $id = (int)($_GET['id'] ?? 0);
        $status = (string)(read_json()['status'] ?? '');
        if (!$id || !in_array($status, $STATUSES, true)) json_out(422, ['ok' => false, 'error' => 'Некорректный статус']);

        $pdo->beginTransaction();

        $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) {
            $pdo->rollBack();
            json_out(404, ['ok' => false, 'error' => 'Заказ не найден']);
        }

        $old = (string)$row['status'];
        $state = (int)$row['stock_state']; // 0: остатки не списывались, 1: списаны, 2: возвращены
        $newState = $state;
        $restocked = [];
        $items = json_decode((string)$row['items'], true);
        $items = is_array($items) ? $items : [];

        if ($status === 'cancelled' && $old !== 'cancelled' && $state === 1) {
            stock_adjust($pdo, $TABLES, $items, 1, $restocked);
            $newState = 2;
        } elseif ($old === 'cancelled' && $status !== 'cancelled' && $state === 2) {
            $err = stock_adjust($pdo, $TABLES, $items, -1);
            if ($err) {
                $pdo->rollBack();
                json_out(409, ['ok' => false, 'error' => $err]);
            }
            $newState = 1;
        }

        $pdo->prepare('UPDATE orders SET status = ?, stock_state = ? WHERE id = ?')->execute([$status, $newState, $id]);
        $pdo->commit();

        // Отмена заказа вернула товар на склад: сообщаем тем, у кого он в избранном
        foreach ($restocked as [$rk, $ri]) notify_back_in_stock($pdo, $rk, $ri, 8);
     // Сообщаем покупателю (только если он оформил заказ, будучи вошедшим в кабинет)
     $notify = 'skip';
     if ($old !== $status && in_array($status, ['confirmed', 'shipped', 'done', 'cancelled'], true)) {
         $notify = notify_order_status($pdo, (int)($row['user_id'] ?? 0), (string)$row['number'], $status, (float)$row['total'], (string)$row['delivery']);
     }

     $st = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
     $st->execute([$id]);
     json_out(200, ['ok' => true, 'item' => cast_order($st->fetch()), 'notify' => $notify]);
    }

    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('orders: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 11.1.']);
}