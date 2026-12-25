<?php
require_once __DIR__ . '/../_account.php';
require_once __DIR__ . '/../_orders.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = require_user();
$pdo = db();
$in = read_json();
$id = (int)($in['id'] ?? 0);
$reply = (string)($in['reply'] ?? '');
if ($id < 1 || !in_array($reply, ['accept', 'decline'], true)) json_out(422, ['ok' => false, 'error' => 'Некорректный запрос']);

$restocked = [];
try {
    $pdo->beginTransaction();

    $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND (user_id = ? OR phone = ?) FOR UPDATE');
    $st->execute([$id, (int)$u['id'], (string)$u['phone']]);
    $row = $st->fetch();
    if (!$row) {
        $pdo->rollBack();
        json_out(404, ['ok' => false, 'error' => 'Заказ не найден']);
    }
    if ($row['status'] !== 'review') {
        $pdo->rollBack();
        json_out(409, ['ok' => false, 'error' => 'Этот заказ уже не ждёт вашего ответа.', 'item' => account_order_cast($row)]);
    }

    if ($reply === 'accept') {
        $pdo->prepare("UPDATE orders SET status = 'confirmed', review_reply = 'accepted', review_at = NOW() WHERE id = ?")->execute([$id]);
    } else {
        $state = (int)$row['stock_state'];
        if ($state === 1) {
            $items = json_decode((string)$row['items'], true);
            stock_adjust($pdo, is_array($items) ? $items : [], 1, $restocked);
            $state = 2;
        }
        $pdo->prepare("UPDATE orders SET status = 'cancelled', stock_state = ?, review_reply = 'declined', review_at = NOW() WHERE id = ?")
            ->execute([$state, $id]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('order-reply: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось сохранить ответ. Попробуйте ещё раз.']);
}

// Вам: решение покупателя
$c = tg_cfg();
if ($c['token'] !== '' && $c['chat_id'] !== '') {
    $n = (string)$row['number'];
    $text = $reply === 'accept'
        ? "✅ Покупатель подтвердил заказ №{$n} с новым составом.\nСумма: " . notify_money((float)$row['total']) . "\nСтатус заказа: «Подтверждён»."
        : "❌ Покупатель отменил заказ №{$n} после изменения состава.\nСтатус заказа: «Отменён».";
    tg_call('sendMessage', ['chat_id' => $c['chat_id'], 'text' => $text . "\nТелефон: " . $row['phone'], 'disable_web_page_preview' => true], 8);
}

foreach ($restocked as [$rk, $ri]) notify_back_in_stock($pdo, $rk, $ri, 8);

$st = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
$st->execute([$id]);
json_out(200, ['ok' => true, 'item' => account_order_cast($st->fetch())]);