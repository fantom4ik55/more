<?php
require __DIR__ . '/_telegram.php';

// Сколько секунд длится бронь. Если меняете, поправьте и тексты «1 час» (см. шпаргалку)
const RESERVE_SECONDS = 3600;

function rv_clean($v, int $max, bool $multi = false): string {
    $v = is_scalar($v) ? (string)$v : '';
    if (!mb_check_encoding($v, 'UTF-8')) return '';
    $v = (string)preg_replace($multi ? '/[\x00-\x09\x0B-\x1F]+/' : '/[\x00-\x1F]+/', ' ', $v);
    return trim(mb_substr(trim($v), 0, $max));
}

function rv_esc(string $s): string {
    return htmlspecialchars($s, ENT_NOQUOTES, 'UTF-8');
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

$body = read_json();
$pdo = db();
$ip = client_ip();
$L = antispam_limits();

// ── Защита от спама ──
// 1) Любые обращения считаем, чтобы форму нельзя было «заливать» запросами
if (rate_count($pdo, 'hit_reserve', $ip, 600) >= $L['burst_ip_10min']) {
    rate_add($pdo, 'blocked_limit', $ip);
    json_out(429, ['ok' => false, 'error' => 'Слишком много запросов. Подождите несколько минут и попробуйте снова.']);
}
rate_add($pdo, 'hit_reserve', $ip);

// 2) Ловушка для ботов: человек это скрытое поле не заполняет
if (!empty($body['website'])) {
    rate_add($pdo, 'blocked_bot', $ip);
    json_out(200, ['ok' => true, 'left' => RESERVE_SECONDS]);
}

// 3) Временный токен формы
$formToken = is_string($body['token'] ?? null) ? $body['token'] : '';
$tokenErr = form_token_check($formToken, $pdo);
if ($tokenErr !== null) {
    rate_add($pdo, 'blocked_token', $ip);
    json_out(422, form_token_error($tokenErr));
}

$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];
$LABEL = ['plant' => 'Растение', 'planter' => 'Кашпо', 'care' => 'Уход'];

$kind = (string)($body['kind'] ?? '');
$id = (int)($body['id'] ?? 0);
if (!isset($TABLES[$kind]) || $id < 1) json_out(400, ['ok' => false, 'error' => 'Товар не найден']);
$table = $TABLES[$kind];

// ── Проверка данных ──
$name = (string)preg_replace('/\s+/u', ' ', rv_clean($body['name'] ?? '', 60));
$phone = phone_normalize(rv_clean($body['phone'] ?? '', 30));
$comment = rv_clean($body['comment'] ?? '', 300, true);

$errs = [];
if ($e = v_name($name)) $errs['name'] = $e;
if ($phone === null) $errs['phone'] = 'Проверьте номер. Нужен код страны, например +371 20 123 456';
if (($body['consent'] ?? false) !== true) $errs['consent'] = 'Нужно согласие на обработку данных';
if ($errs) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errs]);

$claimed = false;

try {
    $st = $pdo->prepare("SELECT id, name, price, reservable, is_active, stock FROM `{$table}` WHERE id = ?");
    $st->execute([$id]);
    $item = $st->fetch();
    if (!$item || !(int)$item['is_active'] || !(int)$item['reservable']) {
        json_out(404, ['ok' => false, 'error' => 'Этот товар сейчас нельзя забронировать']);
    }
    if ($item['stock'] !== null && (int)$item['stock'] < 1) {
        json_out(409, ['ok' => false, 'error' => 'Этого товара сейчас нет в наличии']);
    }

    // Старые записи не храним дольше полугода
    $pdo->exec('DELETE FROM reservations WHERE created_at < (NOW() - INTERVAL 180 DAY)');

    // ── Лимиты ──
    $st = $pdo->prepare('SELECT COUNT(*) FROM reservations WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= $L['reserve_ip_hour']) {
        rate_add($pdo, 'blocked_limit', $ip);
        json_out(429, ['ok' => false, 'error' => 'Слишком много броней за короткое время. Попробуйте позже или позвоните нам.']);
    }

    $st = $pdo->prepare("SELECT COUNT(*) FROM reservations WHERE phone = ? AND status = 'active' AND expires_at > NOW()");
    $st->execute([$phone]);
    if ((int)$st->fetchColumn() >= $L['reserve_phone_active']) {
        rate_add($pdo, 'blocked_limit', $ip);
        json_out(422, [
            'ok' => false,
            'error' => 'На этот номер уже оформлены активные брони. Дождитесь их окончания или свяжитесь с нами.',
            'fields' => ['phone' => 'Уже есть активные брони на этот номер'],
        ]);
    }

    if ($L['reserve_repeat_hours'] > 0) {
        $st = $pdo->prepare(
            'SELECT COUNT(*) FROM reservations WHERE phone = ? AND kind = ? AND item_id = ?
             AND created_at > (NOW() - INTERVAL ' . (int)$L['reserve_repeat_hours'] . ' HOUR)'
        );
        $st->execute([$phone, $kind, $id]);
        if ((int)$st->fetchColumn() > 0) {
            rate_add($pdo, 'blocked_dup', $ip);
            json_out(422, ['ok' => false, 'error' => 'Вы недавно бронировали этот товар. Если нужно больше времени, свяжитесь с нами.']);
        }
    }

    // ── Бронь одним запросом: если товар только что взял другой покупатель, строк не изменится ──
    $upd = $pdo->prepare(
        "UPDATE `{$table}` SET reserved_until = (NOW() + INTERVAL " . RESERVE_SECONDS . " SECOND)
         WHERE id = ? AND is_active = 1 AND reservable = 1 AND (reserved_until IS NULL OR reserved_until <= NOW())"
    );
    $upd->execute([$id]);

    if ($upd->rowCount() === 0) {
        $st = $pdo->prepare("SELECT IF(reserved_until > NOW(), TIMESTAMPDIFF(SECOND, NOW(), reserved_until), 0) FROM `{$table}` WHERE id = ?");
        $st->execute([$id]);
        json_out(409, ['ok' => false, 'error' => 'Этот товар только что забронировал другой покупатель.', 'left' => max(0, (int)$st->fetchColumn())]);
    }
    $claimed = true;

    $st = $pdo->prepare("SELECT reserved_until, TIMESTAMPDIFF(SECOND, NOW(), reserved_until) AS left_s FROM `{$table}` WHERE id = ?");
    $st->execute([$id]);
    $row = $st->fetch();
    $left = max(0, (int)$row['left_s']);

    $pdo->prepare(
        'INSERT INTO reservations (kind, item_id, item_name, item_price, name, phone, comment, ip, status, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, \'active\', NOW(), ?)'
    )->execute([$kind, $id, $item['name'], $item['price'], $name, $phone, $comment, $ip, $row['reserved_until']]);
    $resId = (int)$pdo->lastInsertId();

    form_token_burn($pdo, $formToken);
} catch (Throwable $e) {
    error_log('reserve: ' . $e->getMessage());
    if ($claimed) {
        try {
            $pdo->prepare("UPDATE `{$table}` SET reserved_until = NULL WHERE id = ?")->execute([$id]);
        } catch (Throwable $e2) {
            error_log('reserve rollback: ' . $e2->getMessage());
        }
    }
    json_out(500, ['ok' => false, 'error' => 'Не удалось забронировать. Попробуйте ещё раз.']);
}

// ── Уведомление в Telegram ──
$c = tg_cfg();
if ($c['token'] !== '' && $c['chat_id'] !== '') {
    $price = (float)$item['price'];
    $text = implode("\n", array_filter([
        '🔒 <b>Бронь на 1 час</b>',
        '',
        '<b>Товар:</b> ' . rv_esc((string)$item['name']) . ' (' . $LABEL[$kind] . ')',
        '<b>Цена:</b> ' . number_format($price, floor($price) == $price ? 0 : 2, ',', ' ') . ' ₽',
        '',
        '<b>Имя:</b> ' . rv_esc($name),
        '<b>Телефон:</b> ' . rv_esc($phone),
        $comment !== '' ? '<b>Комментарий:</b> ' . rv_esc($comment) : null,
        '',
        'Свяжитесь с покупателем, чтобы договориться о покупке. Бронь можно снять или продлить в админке, вкладка «Брони».',
    ], function ($l) { return $l !== null; }));

    $r = tg_call('sendMessage', [
        'chat_id' => $c['chat_id'],
        'text' => $text,
        'parse_mode' => 'HTML',
        'disable_web_page_preview' => true,
    ], 15);

    if (!empty($r['ok'])) {
        try {
            $pdo->prepare('UPDATE reservations SET notified = 1 WHERE id = ?')->execute([$resId]);
        } catch (Throwable $e) {
            error_log('reserve notified: ' . $e->getMessage());
        }
    }
}

json_out(200, ['ok' => true, 'left' => $left]);