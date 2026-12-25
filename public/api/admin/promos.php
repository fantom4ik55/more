<?php
require __DIR__ . '/../_promo.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function cast_promo(array $r): array {
    return [
        'id' => (int)$r['id'],
        'code' => $r['code'],
        'type' => $r['type'] === 'fixed' ? 'fixed' : 'percent',
        'value' => (float)$r['value'],
        'min_total' => (float)$r['min_total'],
        'max_uses' => $r['max_uses'] === null ? null : (int)$r['max_uses'],
        'used_count' => (int)$r['used_count'],
        'once_per_user' => (bool)(int)$r['once_per_user'],
        'valid_from' => $r['valid_from'],
        'valid_to' => $r['valid_to'],
        'is_active' => (bool)(int)$r['is_active'],
        'note' => $r['note'],
    ];
}

function promo_stats(PDO $pdo): array {
    $all = 0;
    $on = 0;
    foreach (['products', 'planters', 'fertilizers'] as $t) {
        $r = $pdo->query("SELECT COUNT(*) AS n, COALESCE(SUM(promo_ok), 0) AS ok FROM `{$t}`")->fetch();
        $all += (int)$r['n'];
        $on += (int)$r['ok'];
    }
    return ['items_total' => $all, 'items_promo' => $on];
}

function pr_date($v): ?string {
    $v = is_string($v) ? trim($v) : '';
    if ($v === '') return null;
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1])) return $v;
    return '!';
}

function pr_load(PDO $pdo, int $id): ?array {
    $st = $pdo->prepare('SELECT * FROM promos WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ? cast_promo($r) : null;
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM promos ORDER BY id DESC')->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_promo', $rows)] + promo_stats($pdo));
    }
    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $id = (int)($_GET['id'] ?? 0);

    if ($action === 'delete') {
        $pdo->prepare('DELETE FROM promos WHERE id = ?')->execute([$id]);
        json_out(200, ['ok' => true]);
    }

    if ($action === 'toggle') {
        $pdo->prepare('UPDATE promos SET is_active = 1 - is_active WHERE id = ?')->execute([$id]);
        $item = pr_load($pdo, $id);
        if (!$item) json_out(404, ['ok' => false, 'error' => 'Промокод не найден']);
        json_out(200, ['ok' => true, 'item' => $item]);
    }

    // Отметить или снять галочку «Промокоды действуют» у всех товаров сразу
    if ($action === 'bulk') {
        $on = !empty(read_json()['on']) ? 1 : 0;
        foreach (['products', 'planters', 'fertilizers'] as $t) {
            $pdo->prepare("UPDATE `{$t}` SET promo_ok = ?")->execute([$on]);
        }
        json_out(200, ['ok' => true] + promo_stats($pdo));
    }

    if ($action !== 'save') json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);

    $in = read_json();
    $id = (int)($in['id'] ?? 0);
    $code = promo_norm($in['code'] ?? '');
    $type = (($in['type'] ?? '') === 'fixed') ? 'fixed' : 'percent';
    $value = str_replace(',', '.', trim((string)($in['value'] ?? '')));
    $min = str_replace(',', '.', trim((string)($in['min_total'] ?? '')));
    $maxRaw = $in['max_uses'] ?? null;
    $from = pr_date($in['valid_from'] ?? '');
    $to = pr_date($in['valid_to'] ?? '');
    $note = mb_substr(trim((string)preg_replace('/[\x00-\x1F]+/', ' ', (string)($in['note'] ?? ''))), 0, 120);

    $err = [];
    if (strlen($code) < 3 || strlen($code) > 20) $err['code'] = 'От 3 до 20 символов: латиница, цифры, _ и -';
    if (!is_numeric($value) || (float)$value <= 0) $err['value'] = 'Укажите скидку больше нуля';
    elseif ($type === 'percent' && (float)$value > 100) $err['value'] = 'Процент не больше 100';
    elseif ((float)$value > 10000000) $err['value'] = 'Слишком большое значение';
    if ($min !== '' && (!is_numeric($min) || (float)$min < 0 || (float)$min > 10000000)) $err['min_total'] = 'Сумма от 0';
    $max = null;
    if ($maxRaw !== null && $maxRaw !== '') {
        if (!is_numeric($maxRaw) || (int)$maxRaw < 1 || (int)$maxRaw > 1000000) $err['max_uses'] = 'Число от 1 или пусто';
        else $max = (int)$maxRaw;
    }
    if ($from === '!') $err['valid_from'] = 'Некорректная дата';
    if ($to === '!') $err['valid_to'] = 'Некорректная дата';
    if (!isset($err['valid_from']) && !isset($err['valid_to']) && $from && $to && $from > $to) {
        $err['valid_to'] = 'Дата окончания раньше даты начала';
    }
    if ($err) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $err]);

    $vals = [
        $code, $type, round((float)$value, 2), $min === '' ? 0 : round((float)$min, 2), $max,
        !empty($in['once_per_user']) ? 1 : 0, $from, $to, !empty($in['is_active']) ? 1 : 0, $note,
    ];

    try {
        if ($id) {
            $vals[] = $id;
            $pdo->prepare(
                'UPDATE promos SET code = ?, type = ?, value = ?, min_total = ?, max_uses = ?, once_per_user = ?,
                 valid_from = ?, valid_to = ?, is_active = ?, note = ? WHERE id = ?'
            )->execute($vals);
        } else {
            $pdo->prepare(
                'INSERT INTO promos (code, type, value, min_total, max_uses, once_per_user, valid_from, valid_to, is_active, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute($vals);
            $id = (int)$pdo->lastInsertId();
        }
    } catch (PDOException $e) {
        if ((string)$e->getCode() === '23000') {
            json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => ['code' => 'Такой промокод уже есть']]);
        }
        throw $e;
    }

    json_out(200, ['ok' => true, 'item' => pr_load($pdo, $id)]);
} catch (Throwable $e) {
    error_log('promos: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 15.1.']);
}