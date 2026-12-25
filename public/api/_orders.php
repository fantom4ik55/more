<?php
// Общие функции заказов: остатки на складе и вид заказа для кабинета покупателя
require_once __DIR__ . '/_notify.php';

function order_tables(): array {
    return ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];
}

// Остатки: $dir = 1 вернуть на склад, -1 снова забрать. Возвращает текст ошибки или null.
// В $restocked попадают товары, которые были «нет в наличии» и снова появились.
function stock_adjust(PDO $pdo, array $items, int $dir, array &$restocked = []): ?string {
    $tables = order_tables();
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

// Заказ в виде для личного кабинета
function account_order_cast(array $r): array {
    $items = json_decode((string)$r['items'], true);
    $removed = json_decode((string)($r['removed_items'] ?? ''), true);
    return [
        'id' => (int)$r['id'],
        'number' => $r['number'],
        'status' => $r['status'],
        'delivery' => $r['delivery'],
        'address' => $r['address'],
        'comment' => $r['comment'],
        'promo' => $r['promo'],
        'subtotal' => (float)$r['subtotal'],
        'discount' => (float)$r['discount'],
        'delivery_price' => (float)$r['delivery_price'],
        'total' => (float)$r['total'],
        'items' => is_array($items) ? $items : [],
        'removed' => is_array($removed) ? $removed : [],
        'prev_total' => ($r['prev_total'] ?? null) !== null ? (float)$r['prev_total'] : null,
        'review_note' => (string)($r['review_note'] ?? ''),
        'review_reply' => (string)($r['review_reply'] ?? ''),
        'created_at' => $r['created_at'],
    ];
}