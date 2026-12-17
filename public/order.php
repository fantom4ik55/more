<?php
// Приём заказов: Telegram, а если он недоступен, письмо на почту магазина.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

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
    return number_format($n, 2, ',', '') . ' €';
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

// Ловушка для ботов: человек это поле не заполняет
if (!empty($body['website'])) {
    out(200, ['ok' => true, 'number' => '000000', 'total' => 0, 'count' => 0]);
}

// Настройки лежат на сервере в config.php (в репозиторий не попадают)
$cfgFile = __DIR__ . '/config.php';
$cfg = is_file($cfgFile) ? require $cfgFile : [];
$token = $cfg['telegram_token'] ?? '';
$chatId = $cfg['telegram_chat_id'] ?? '';
$tgBase = $cfg['telegram_api'] ?? 'https://api.telegram.org';
$mailTo = $cfg['email_to'] ?? '';
$mailFrom = $cfg['email_from'] ?? '';

if (($token === '' || $chatId === '') && $mailTo === '') {
    fail(500, 'Сервер заказов ещё не настроен.');
}

$catalogFile = __DIR__ . '/catalog.json';
$catalog = is_file($catalogFile) ? json_decode(file_get_contents($catalogFile), true) : null;
if (!is_array($catalog)) fail(500, 'Каталог недоступен.');

// ── Проверка данных ──
$name = clean($body['name'] ?? '', 80);
$phone = clean($body['phone'] ?? '', 25);
$email = clean($body['email'] ?? '', 120);
$address = clean($body['address'] ?? '', 200);
$comment = clean($body['comment'] ?? '', 500, true);
$delivery = (($body['delivery'] ?? '') === 'pickup') ? 'pickup' : 'courier';
$digits = preg_replace('/\D/', '', $phone);

if (mb_strlen($name) < 2) fail(400, 'Укажите имя');
if (strlen($digits) < 7 || strlen($digits) > 15 || !preg_match('/^[+\d\s()\-]+$/', $phone)) {
    fail(400, 'Проверьте номер телефона');
}
if ($email !== '' && !preg_match('/^\S+@\S+\.\S+$/', $email)) fail(400, 'Проверьте e-mail');
if ($delivery === 'courier' && mb_strlen($address) < 5) fail(400, 'Укажите адрес доставки');
if (($body['consent'] ?? false) !== true) fail(400, 'Нужно согласие на обработку данных');

$items = $body['items'] ?? null;
if (!is_array($items) || count($items) < 1 || count($items) > 30) {
    fail(400, 'Корзина пуста или слишком большая');
}

// ── Состав заказа считаем по каталогу, цены клиента игнорируем ──
$KIND = ['plant' => 'Растение', 'planter' => 'Кашпо', 'care' => 'Уход'];
$rows = [];
$subtotal = 0;
$count = 0;

foreach ($items as $it) {
    $key = (string)($it['key'] ?? '');
    $dash = strpos($key, '-');
    if ($dash === false) fail(400, 'Один из товаров недоступен');

    $kind = substr($key, 0, $dash);
    $id = substr($key, $dash + 1);
    $p = $catalog['items'][$kind][$id] ?? null;
    $qty = (int)floor((float)($it['qty'] ?? 0));

    if (!$p || $qty < 1 || $qty > 99) fail(400, 'Один из товаров недоступен');

    $rows[] = ['kind' => $kind, 'name' => $p['name'], 'price' => $p['price'], 'qty' => $qty];
    $subtotal += $p['price'] * $qty;
    $count += $qty;
}

$promo = strtoupper((string)($body['promo'] ?? ''));
$rate = ($promo !== '' && isset($catalog['promos'][$promo])) ? $catalog['promos'][$promo] : 0;
$promoCode = $rate ? $promo : null;

$discount = round($subtotal * $rate, 2);
$after = round($subtotal - $discount, 2);
$shipping = ($delivery === 'pickup' || $after >= $catalog['freeFrom']) ? 0 : $catalog['delivery'];
$total = round($after + $shipping, 2);
$number = (string)random_int(100000, 999999);

// ── Текст заказа ──
$lines = [
    "🌿 <b>Новый заказ №{$number}</b>",
    '',
    '<b>Имя:</b> ' . esc($name),
    '<b>Телефон:</b> ' . esc($phone),
];
if ($email !== '') $lines[] = '<b>E-mail:</b> ' . esc($email);
$lines[] = '<b>Доставка:</b> ' . ($delivery === 'courier' ? 'Курьер' : 'Самовывоз');
if ($delivery === 'courier') $lines[] = '<b>Адрес:</b> ' . esc($address);
$lines[] = '<b>Оплата:</b> при получении';
if ($comment !== '') $lines[] = '<b>Комментарий:</b> ' . esc($comment);
$lines[] = '';
$lines[] = '<b>Состав заказа:</b>';
foreach ($rows as $i => $r) {
    $lines[] = ($i + 1) . '. ' . esc($r['name']) . ' (' . $KIND[$r['kind']] . ') — '
        . $r['qty'] . ' × ' . $r['price'] . ' € = ' . money($r['qty'] * $r['price']);
}
$lines[] = '';
$lines[] = 'Товары: ' . money($subtotal);
if ($discount > 0) $lines[] = "Скидка {$promoCode}: −" . money($discount);
$lines[] = 'Доставка: ' . ($shipping > 0 ? money($shipping) : 'бесплатно');
$lines[] = '<b>Итого к оплате: ' . money($total) . '</b>';

$text = implode("\n", $lines);

// ── Отправка: Telegram, при неудаче письмо ──
$sent = false;
if ($token !== '' && $chatId !== '') {
    $sent = tg_send($tgBase, $token, $chatId, $text);
}
if (!$sent && $mailTo !== '') {
    $plain = html_entity_decode(strip_tags($text), ENT_QUOTES, 'UTF-8');
    $sent = mail_send($mailTo, $mailFrom, "Новый заказ №{$number}", $plain);
}

if (!$sent) {
    fail(502, 'Не удалось передать заказ магазину. Попробуйте ещё раз или позвоните нам.');
}

out(200, ['ok' => true, 'number' => $number, 'total' => $total, 'count' => $count]);