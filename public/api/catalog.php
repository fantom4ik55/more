<?php
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

function rows(PDO $pdo, string $sql): array {
    return $pdo->query($sql)->fetchAll();
}

// Строки товаров вместе с оставшимся временем брони (если колонок ещё нет, читаем без неё)
function item_rows(PDO $pdo, string $table): array {
    $tail = 'WHERE is_active = 1 ORDER BY sort_order, id';
    try {
        return rows(
            $pdo,
            "SELECT *, IF(reserved_until > NOW(), TIMESTAMPDIFF(SECOND, NOW(), reserved_until), 0) AS reserved_left,
                    IF(is_new = 1 AND (new_until IS NULL OR new_until > NOW()), 1, 0) AS new_live,
                    COALESCE(UNIX_TIMESTAMP(new_until), 0) AS new_rank
             FROM `{$table}` {$tail}"
        );
    } catch (Throwable $e) {
        return rows($pdo, "SELECT * FROM `{$table}` {$tail}");
    }
}

// Дополнительные фото хранятся как JSON-список путей
function gal($v): array {
    $j = json_decode((string)$v, true);
    return is_array($j) ? array_values(array_filter($j, 'is_string')) : [];
}

function rsv(array $r): array {
    $on = (bool)(int)($r['reservable'] ?? 0);
    return [
        'reservable' => $on,
        'reservedLeft' => $on ? max(0, (int)($r['reserved_left'] ?? 0)) : 0,
        'stock' => (array_key_exists('stock', $r) && $r['stock'] !== null) ? (int)$r['stock'] : null,
        'promoOk' => (bool)(int)($r['promo_ok'] ?? 0),
        'isNew' => (bool)(int)($r['new_live'] ?? 0),
        'newRank' => (int)($r['new_rank'] ?? 0),
    ];
}

try {
    $pdo = db();
    new_expire($pdo); // просроченные отметки «Новинка» снимаются
    $products = array_map(function ($r) {
        return [
            'id' => (int)$r['id'],
            'name' => $r['name'],
            'latin' => $r['latin'],
            'category' => $r['category'],
            'price' => (float)$r['price'],
            'oldPrice' => $r['old_price'] !== null ? (float)$r['old_price'] : null,
            'badge' => $r['badge'],
            'variant' => (int)$r['variant'],
            'tone' => $r['tone'],
            'color' => $r['color'],
            'image' => $r['image'],
            'description' => (string)($r['description'] ?? ''),
            'specs' => (string)($r['specs'] ?? ''),
            'gallery' => gal($r['gallery'] ?? null),
        ] + rsv($r);
    }, item_rows($pdo, 'products'));

    $planters = array_map(function ($r) {
        return [
            'id' => (int)$r['id'],
            'name' => $r['name'],
            'material' => $r['material'],
            'size' => $r['size'],
            'price' => (float)$r['price'],
            'tone' => $r['tone'],
            'color' => $r['color'],
            'variant' => (int)$r['variant'],
            'image' => $r['image'],
            'description' => (string)($r['description'] ?? ''),
            'specs' => (string)($r['specs'] ?? ''),
            'gallery' => gal($r['gallery'] ?? null),
        ] + rsv($r);
    }, item_rows($pdo, 'planters'));

    $fertilizers = array_map(function ($r) {
        return [
            'id' => (int)$r['id'],
            'name' => $r['name'],
            'note' => $r['note'],
            'volume' => $r['volume'],
            'price' => (float)$r['price'],
            'tone' => $r['tone'],
            'color' => $r['color'],
            'image' => (string)($r['image'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'specs' => (string)($r['specs'] ?? ''),
            'gallery' => gal($r['gallery'] ?? null),
        ] + rsv($r);
    }, item_rows($pdo, 'fertilizers'));

    $banners = array_map(function ($r) {
        return [
            'id' => (int)$r['id'],
            'eyebrow' => $r['eyebrow'],
            'title' => $r['title'],
            'em' => $r['em'],
            'text' => (string)$r['body'],
            'button' => $r['button'],
            'href' => $r['href'],
            'variant' => (int)$r['variant'],
            'color' => $r['color'],
            'bg' => $r['bg'],
            'image' => $r['image'],
        ];
    }, rows($pdo, 'SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order, id'));

    // Контакты: если таблицы настроек ещё нет, сайт покажет встроенные значения
    $settings = [];
    try {
        $publicKeys = ['company', 'reg_no', 'phone', 'email', 'address', 'hours'];
        foreach (rows($pdo, 'SELECT k, v FROM settings') as $r) {
            if (in_array($r['k'], $publicKeys, true)) $settings[$r['k']] = (string)$r['v'];
        }
    } catch (Throwable $e) {
        error_log('catalog settings: ' . $e->getMessage());
    }

    $fair = fair_load($pdo);
    $fairPublic = $fair['on'] ? [
        'title' => $fair['title'],
        'subtitle' => $fair['subtitle'],
        'cover' => $fair['cover'],
        'text' => $fair['text'],
        'media' => $fair['media'],
    ] : null;

    json_out(200, [
        'ok' => true,
        'products' => $products,
        'planters' => $planters,
        'fertilizers' => $fertilizers,
        'banners' => $banners,
        'fair' => $fairPublic,
        'settings' => (object)($settings + ['tg_bot' => ltrim((string)(cfg()['telegram']['bot_username'] ?? ''), '@')]),
    ]);
} catch (Throwable $e) {
    error_log('catalog: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}