<?php
// Приём заказов: цены и остатки берутся из базы, заказ сохраняется в базу,
// уведомление уходит владельцу в Telegram (резерв: письмо), покупателю: если он вошёл в кабинет.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/api/_account.php';
require_once __DIR__ . '/api/_notify.php';
require_once __DIR__ . '/api/_promo.php';

function out($code, $data) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail($code, $msg) {
    out($code, ['ok' => false, 'error' => $msg]);
}
function clean($v, $max, $multi = false) {
    $v = (string)($v ?? '');
    $v = preg_replace($multi ? '/[\x00-\x09\x0B-\x1F]+/' : '/[\x00-\x1F]+/', ' ', $v);
    return trim(mb_substr(trim($v), 0, $max));
}
function esc($s) {
    return htmlspecialchars((string)$s, ENT_NOQUOTES, 'UTF-8');
}
function money($n) {
    $n = (float)$n;
    $dec = abs($n - round($n)) < 0.005 ? 0 : 2;
    return number_format($n, $dec, ',', ' ') . ' ₽';
}

function tg_send($base, $token, $chatId, $text) {
    $payload = json_encode([
        'chat_id' => $chatId,
        'text' => $text,
        'parse_mode' => 'HTML',
        'disable_web_page_preview' => true,
    ], JSON_UNESCAPED_UNICODE);
    $url = rtrim($base, '/') . "/bot{$token}/sendMessage";

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_TIMEOUT => 10,
        ]);
        $res = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($res === false) {
            error_log("Telegram curl error: $err");
            return false;
        }
        if ($code !== 200) {
            error_log("Telegram HTTP $code: $res");
            return false;
        }
        return true;
    }

    $ctx = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\n",
        'content' => $payload,
        'timeout' => 10,
        'ignore_errors' => true,
    ]]);
    $res = @file_get_contents($url, false, $ctx);
    if ($res === false) return false;
    $j = json_decode($res, true);
    return !empty($j['ok']);
}

function mail_send($to, $from, $subject, $text) {
    $headers = [
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ];
    if ($from) {
        $headers[] = "From: $from";
        $headers[] = "Reply-To: $from";
    }
    $subj = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    return @mail($to, $subj, $text, implode("\r\n", $headers));
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    fail(405, 'Метод не поддерживается');
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) fail(400, 'Некорректные данные');

// Настройки уведомлений: сначала api/config.php, потом старый config.php рядом с index.html
$tg = cfg()['telegram'] ?? [];
$oldFile = __DIR__ . '/config.php';
$old = is_file($oldFile) ? (require $oldFile) : [];
$token = $tg['token'] ?? ($old['telegram_token'] ?? '');
$chatId = $tg['chat_id'] ?? ($old['telegram_chat_id'] ?? '');
$tgBase = $tg['api'] ?? ($old['telegram_api'] ?? 'https://api.telegram.org');
$mail = cfg()['mail'] ?? [];
$mailTo = $mail['to'] ?? ($old['email_to'] ?? '');
$mailFrom = $mail['from'] ?? ($old['email_from'] ?? '');

$pdo = db_or_null();
if (!$pdo) fail(503, 'Каталог временно недоступен. Попробуйте позже.');

// ── Заказы принимаются только от вошедших покупателей ──
$acct = current_user();
if (!$acct) {
    out(401, ['ok' => false, 'code' => 'auth_required', 'error' => 'Чтобы оформить заказ, войдите в личный кабинет.']);
}
if (!hash_equals((string)$acct['csrf'], (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
    out(403, ['ok' => false, 'code' => 'auth_required', 'error' => 'Сессия устарела. Войдите снова.']);
}

$ip = client_ip();
$L = antispam_limits();

// ── Защита от спама ──
// 1) Любые обращения (в том числе неудачные) считаем, чтобы форму нельзя было «заливать» запросами
if (rate_count($pdo, 'hit_order', $ip, 600) >= $L['burst_ip_10min']) {
    rate_add($pdo, 'blocked_limit', $ip);
    fail(429, 'Слишком много запросов. Подождите несколько минут и попробуйте снова.');
}
rate_add($pdo, 'hit_order', $ip);

// 2) Ловушка для ботов: человек это скрытое поле не заполняет
if (!empty($body['website'])) {
    rate_add($pdo, 'blocked_bot', $ip);
    out(200, ['ok' => true, 'number' => '000000', 'total' => 0, 'count' => 0]);
}

// 3) Временный токен формы: выдаётся сайтом, подписан сервером, действует один раз
$formToken = is_string($body['token'] ?? null) ? $body['token'] : '';
$tokenErr = form_token_check($formToken, $pdo);
if ($tokenErr !== null) {
    rate_add($pdo, 'blocked_token', $ip);
    out(422, form_token_error($tokenErr));
}

// Правила доставки и промокоды (из catalog.json, который создаётся при сборке)
$settings = ['freeFrom' => 5000, 'delivery' => 300, 'promos' => ['GREEN10' => 0.1]];
$cf = __DIR__ . '/catalog.json';
if (is_file($cf)) {
    $j = json_decode(file_get_contents($cf), true);
    if (is_array($j)) {
        foreach (['freeFrom', 'delivery', 'promos'] as $k) {
            if (isset($j[$k])) $settings[$k] = $j[$k];
        }
    }
}

// ── Проверка данных ──
$name = (string)preg_replace('/\s+/u', ' ', clean($body['name'] ?? '', 60));
$phone = phone_normalize(clean($body['phone'] ?? '', 30));
$email = mb_strtolower(clean($body['email'] ?? '', 120));
$address = (string)preg_replace('/\s+/u', ' ', clean($body['address'] ?? '', 200));
$comment = clean($body['comment'] ?? '', 500, true);
$delivery = (($body['delivery'] ?? '') === 'pickup') ? 'pickup' : 'courier';
if ($delivery === 'pickup') $address = '';

$errs = [];
if ($e = v_name($name)) $errs['name'] = $e;
if ($phone === null) $errs['phone'] = 'Проверьте номер. Нужен код страны, например +371 20 123 456';
if ($e = v_email($email)) $errs['email'] = $e;
if ($delivery === 'courier' && ($e = v_address($address))) $errs['address'] = $e;
if (($body['consent'] ?? false) !== true) $errs['consent'] = 'Нужно согласие на обработку данных';
if ($errs) out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errs]);

$items = $body['items'] ?? null;
if (!is_array($items) || count($items) < 1 || count($items) > 30) {
    fail(400, 'Корзина пуста или слишком большая');
}

// ── Состав заказа: названия, цены и остатки берём из базы, данные клиента игнорируем ──
$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];
$KIND = ['plant' => 'Растение', 'planter' => 'Кашпо', 'care' => 'Уход'];

$lines = [];
$wanted = [];
$seen = [];
foreach ($items as $it) {
    if (!is_array($it)) fail(400, 'Один из товаров недоступен');
    $key = (string)($it['key'] ?? '');
    if (!preg_match('/^(plant|planter|care)-(\d{1,9})$/', $key, $m)) fail(400, 'Один из товаров недоступен');
    if (isset($seen[$key])) fail(400, 'Один и тот же товар указан дважды');
    $seen[$key] = true;

    $qty = (int)floor((float)($it['qty'] ?? 0));
    if ($qty < 1 || $qty > 99) fail(400, 'Один из товаров недоступен');

    $lines[] = [$m[1], (int)$m[2], $qty];
    $wanted[$m[1]][(int)$m[2]] = true;
}

$prices = [];
try {
    foreach ($wanted as $kind => $idSet) {
        $ids = array_keys($idSet);
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $st = $pdo->prepare("SELECT id, name, price, stock, promo_ok FROM {$TABLES[$kind]} WHERE is_active = 1 AND reservable = 0 AND id IN ({$marks})");
        $st->execute($ids);
        foreach ($st as $r) {
            $prices[$kind][(int)$r['id']] = [
                'name' => $r['name'],
                'price' => (float)$r['price'],
                'stock' => $r['stock'] === null ? null : (int)$r['stock'],
                'promo' => (int)$r['promo_ok'] === 1,
            ];
        }
    }
} catch (Throwable $e) {
    error_log('order prices: ' . $e->getMessage());
    fail(503, 'Каталог временно недоступен. Попробуйте позже.');
}

$rows = [];
$take = []; // товары, у которых ведётся учёт остатка: [вид, id, количество]
$subtotal = 0;
$eligible = 0; // сумма товаров, на которые действует промокод
$count = 0;
foreach ($lines as [$kind, $pid, $qty]) {
    $p = $prices[$kind][$pid] ?? null;
    if (!$p) fail(400, 'Один из товаров больше недоступен. Обновите корзину.');

    if ($p['stock'] !== null) {
        if ($p['stock'] < 1) fail(409, 'Товар «' . $p['name'] . '» закончился. Уберите его из корзины.');
        if ($qty > $p['stock']) fail(409, 'Товара «' . $p['name'] . '» осталось ' . $p['stock'] . ' шт. Уменьшите количество.');
        $take[] = [$kind, $pid, $qty];
    }

        $rows[] = ['kind' => $kind, 'id' => $pid, 'name' => $p['name'], 'price' => $p['price'], 'qty' => $qty, 'promo' => (bool)$p['promo']];
    $subtotal += $p['price'] * $qty;
    if ($p['promo']) $eligible += $p['price'] * $qty;
    $count += $qty;
}

// ── Промокод: проверяем заново по базе ──
$promoRow = null;
$promoCode = '';
$discount = 0.0;
$promoIn = promo_norm($body['promo'] ?? '');
if ($promoIn !== '') {
    $cu = current_user();
    $promoRow = promo_find($pdo, $promoIn);
    if ($e = promo_check($promoRow, (float)$subtotal, (float)$eligible, $pdo, $cu ? (int)$cu['id'] : 0)) {
        out(422, ['ok' => false, 'code' => 'promo', 'error' => $e . ' Уберите промокод или измените корзину.']);
    }
    $promoCode = $promoRow['code'];
    $discount = promo_discount($promoRow, (float)$eligible);
}
$after = round($subtotal - $discount, 2);
$shipping = ($delivery === 'pickup' || $after >= $settings['freeFrom']) ? 0 : (float)$settings['delivery'];
$total = round($after + $shipping, 2);
$number = (string)random_int(100000, 999999);

// ── Защита от спама: лимиты заказов и повторная отправка ──
$phoneKey = substr(hash('sha256', $phone), 0, 32); // номер в журнале защиты хранится только в виде хэша
$sigLines = $lines;
sort($sigLines);
$sig = substr(hash('sha256', $phone . '|' . json_encode($sigLines)), 0, 32);

if (rate_count($pdo, 'order_ip', $ip, 3600) >= $L['order_ip_hour']
    || rate_count($pdo, 'order_ip', $ip, 86400) >= $L['order_ip_day']
    || rate_count($pdo, 'order_phone', $phoneKey, 3600) >= $L['order_phone_hour']) {
    rate_add($pdo, 'blocked_limit', $ip);
    fail(429, 'Слишком много заказов за короткое время. Попробуйте позже или позвоните нам.');
}
if ($L['dup_minutes'] > 0 && rate_count($pdo, 'order_dup', $sig, $L['dup_minutes'] * 60) > 0) {
    rate_add($pdo, 'blocked_dup', $ip);
    fail(409, 'Такой заказ уже принят, мы скоро свяжемся с вами. Если это другой заказ, попробуйте через несколько минут.');
}

// ── Сохраняем заказ и списываем остатки одной транзакцией ──
 
$saved = false;
$stockTaken = false;
try {
    $pdo->beginTransaction();

    foreach ($take as [$kind, $pid, $qty]) {
        // Одним запросом: если товар только что купил кто-то другой, строк не изменится
        $st = $pdo->prepare("UPDATE {$TABLES[$kind]} SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL AND stock >= ?");
        $st->execute([$qty, $pid, $qty]);
        if ($st->rowCount() !== 1) {
            $pdo->rollBack();
            fail(409, 'Один из товаров только что закончился или его осталось меньше. Обновите корзину.');
        }
        $stockTaken = true;
    }
        // Промокод: счётчик использований растёт одним запросом (защита от лимита при одновременных заказах)
    if ($promoRow) {
        $up = $pdo->prepare('UPDATE promos SET used_count = used_count + 1 WHERE id = ? AND (max_uses IS NULL OR used_count < max_uses)');
        $up->execute([(int)$promoRow['id']]);
        if ($up->rowCount() !== 1) {
            $pdo->rollBack();
            out(409, ['ok' => false, 'code' => 'promo', 'error' => 'Лимит использований промокода только что исчерпан. Уберите промокод и оформите заказ снова.']);
        }
    }
    $pdo->prepare(
        'INSERT INTO orders (number, name, phone, email, delivery, address, comment, promo, subtotal, discount, delivery_price, total, items, user_id, stock_state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $number, $name, $phone, $email, $delivery, $address, $comment, $promoCode,
        $subtotal, $discount, $shipping, $total,
        json_encode($rows, JSON_UNESCAPED_UNICODE),
        $acct ? (int)$acct['id'] : null,
        $stockTaken ? 1 : 0,
    ]);

    $pdo->commit();
    $saved = true;
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('order save: ' . $e->getMessage());
}

if ($saved) {
    rate_add($pdo, 'order_ip', $ip);
    rate_add($pdo, 'order_phone', $phoneKey);
    rate_add($pdo, 'order_dup', $sig);
    form_token_burn($pdo, $formToken);
}

// ── Текст уведомления владельцу ──
$text = [
    "🌿 <b>Новый заказ №{$number}</b>",
    '',
    '<b>Имя:</b> ' . esc($name),
    '<b>Телефон:</b> ' . esc($phone),
];
if ($email !== '') $text[] = '<b>E-mail:</b> ' . esc($email);
$text[] = '<b>Доставка:</b> ' . ($delivery === 'courier' ? 'Курьер' : 'Самовывоз');
if ($delivery === 'courier') $text[] = '<b>Адрес:</b> ' . esc($address);
$text[] = '<b>Оплата:</b> при получении';
if ($comment !== '') $text[] = '<b>Комментарий:</b> ' . esc($comment);
$text[] = '';
$text[] = '<b>Состав заказа:</b>';
foreach ($rows as $i => $r) {
    $text[] = ($i + 1) . '. ' . esc($r['name']) . ' (' . $KIND[$r['kind']] . ') — '
        . $r['qty'] . ' × ' . money($r['price']) . ' = ' . money($r['qty'] * $r['price']);
}
$text[] = '';
$text[] = 'Товары: ' . money($subtotal);
if ($discount > 0) $text[] = "Скидка {$promoCode}: −" . money($discount);
$text[] = 'Доставка: ' . ($shipping > 0 ? money($shipping) : 'бесплатно');
$text[] = '<b>Итого к оплате: ' . money($total) . '</b>';
$text = implode("\n", $text);

// ── Отправка: Telegram, при неудаче письмо ──
$sent = false;
if ($token !== '' && $chatId !== '') {
    $sent = tg_send($tgBase, $token, $chatId, $text);
}
if (!$sent && $mailTo !== '') {
    $plain = html_entity_decode(strip_tags($text), ENT_QUOTES, 'UTF-8');
    $sent = mail_send($mailTo, $mailFrom, "Новый заказ №{$number}", $plain);
}

// Заказ не потерян, если он сохранён в базе или ушёл уведомлением
if (!$saved && !$sent) {
    fail(502, 'Не удалось передать заказ магазину. Попробуйте ещё раз или позвоните нам.');
}

// Покупателю, вошедшему в кабинет: «Заказ принят»
if ($saved && $acct) {
    notify_order_status($pdo, (int)$acct['id'], $number, 'new', $total, $delivery, 5);
}

out(200, ['ok' => true, 'number' => $number, 'total' => $total, 'count' => $count]);