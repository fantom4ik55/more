<?php
require __DIR__ . '/../_orders.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');
$STATUSES = ['new', 'confirmed', 'shipped', 'done', 'cancelled'];

function cast_order(array $r): array {
    $items = json_decode((string)$r['items'], true);
    $removed = json_decode((string)($r['removed_items'] ?? ''), true);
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
        'removed' => is_array($removed) ? $removed : [],
        'prev_total' => ($r['prev_total'] ?? null) !== null ? (float)$r['prev_total'] : null,
        'review_note' => (string)($r['review_note'] ?? ''),
        'review_reply' => (string)($r['review_reply'] ?? ''),
        'has_account' => !empty($r['user_id']),
    ];
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM orders ORDER BY id DESC LIMIT 200')->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_order', $rows)]);
    }

    // ── Смена статуса ──
    if ($method === 'POST' && $action === 'status') {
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
            stock_adjust($pdo, $items, 1, $restocked);
            $newState = 2;
        } elseif ($old === 'cancelled' && $status !== 'cancelled' && $state === 2) {
            $err = stock_adjust($pdo, $items, -1);
            if ($err) {
                $pdo->rollBack();
                json_out(409, ['ok' => false, 'error' => $err]);
            }
            $newState = 1;
        }

        $sql = 'UPDATE orders SET status = ?, stock_state = ?'
            . ($old === 'review' ? ", review_reply = 'admin', review_at = NOW()" : '') . ' WHERE id = ?';
        $pdo->prepare($sql)->execute([$status, $newState, $id]);
        $pdo->commit();

        // Отмена вернула товар на склад: сообщаем тем, у кого он в избранном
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

    // ── Убрать позиции из заказа (нет на складе) ──
    if ($method === 'POST' && $action === 'remove') {
        $id = (int)($_GET['id'] ?? 0);
        $in = read_json();

        $keys = [];
        foreach ((is_array($in['keys'] ?? null) ? $in['keys'] : []) as $k) {
            if (is_string($k) && preg_match('/^(plant|planter|care)-\d{1,9}$/', $k)) $keys[$k] = true;
        }
        $reason = is_string($in['reason'] ?? null) ? $in['reason'] : '';
        $reason = mb_substr(trim((string)preg_replace('/[\x00-\x1F]+/', ' ', $reason)), 0, 100);
        if ($reason === '') $reason = 'нет в наличии';
        if (!$id || !$keys) json_out(422, ['ok' => false, 'error' => 'Отметьте позиции, которые нужно убрать']);

        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) {
            $pdo->rollBack();
            json_out(404, ['ok' => false, 'error' => 'Заказ не найден']);
        }
        if (!in_array($row['status'], ['new', 'confirmed'], true)) {
            $pdo->rollBack();
            json_out(409, ['ok' => false, 'error' => 'Позиции можно убирать только из новых и подтверждённых заказов.']);
        }

        $items = json_decode((string)$row['items'], true);
        $items = is_array($items) ? $items : [];
        $kept = [];
        $removed = [];
        foreach ($items as $it) {
            $k = (string)($it['kind'] ?? '') . '-' . (int)($it['id'] ?? 0);
            if (isset($keys[$k])) $removed[] = $it;
            else $kept[] = $it;
        }
        if (!$removed) {
            $pdo->rollBack();
            json_out(422, ['ok' => false, 'error' => 'Выбранных позиций нет в заказе']);
        }
        if (!$kept) {
            $pdo->rollBack();
            json_out(422, ['ok' => false, 'error' => 'Нельзя убрать все позиции. Чтобы отказаться от заказа, смените статус на «Отменён».']);
        }

        // Сумма пересчитывается по ценам на момент заказа; скидка сохраняет прежнюю долю, доставка остаётся прежней
        $subtotal = 0.0;
        foreach ($kept as $it) $subtotal += (float)$it['price'] * (int)$it['qty'];
        $subtotal = round($subtotal, 2);

        $oldSub = (float)$row['subtotal'];
        $ratio = $oldSub > 0 ? (float)$row['discount'] / $oldSub : 0.0;
        $discount = round($subtotal * $ratio, 2);
        $total = round($subtotal - $discount + (float)$row['delivery_price'], 2);
        $oldTotal = (float)$row['total'];

        $prev = json_decode((string)($row['removed_items'] ?? ''), true);
        $allRemoved = array_merge(is_array($prev) ? $prev : [], $removed);

        $pdo->prepare(
            "UPDATE orders SET items = ?, subtotal = ?, discount = ?, total = ?, removed_items = ?, prev_total = ?,
             prev_status = ?, review_note = ?, review_reply = '', review_at = NULL, status = 'review' WHERE id = ?"
        )->execute([
            json_encode(array_values($kept), JSON_UNESCAPED_UNICODE), $subtotal, $discount, $total,
            json_encode($allRemoved, JSON_UNESCAPED_UNICODE), $oldTotal, (string)$row['status'], $reason, $id,
        ]);
        $pdo->commit();

        $notify = notify_order_changed($pdo, (int)($row['user_id'] ?? 0), (string)$row['number'], $removed, $kept, $oldTotal, $total, $reason);

        $st = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
        $st->execute([$id]);
        json_out(200, ['ok' => true, 'item' => cast_order($st->fetch()), 'notify' => $notify]);
    }

    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('orders: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 15.1.']);
}