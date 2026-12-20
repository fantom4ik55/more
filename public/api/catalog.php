<?php
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

function rows(PDO $pdo, string $sql): array {
    return $pdo->query($sql)->fetchAll();
}

// Дополнительные фото хранятся как JSON-список путей
function gal($v): array {
    $j = json_decode((string)$v, true);
    return is_array($j) ? array_values(array_filter($j, 'is_string')) : [];
}

try {
    $pdo = db();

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
        ];
    }, rows($pdo, 'SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order, id'));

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
        ];
    }, rows($pdo, 'SELECT * FROM planters WHERE is_active = 1 ORDER BY sort_order, id'));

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
        ];
    }, rows($pdo, 'SELECT * FROM fertilizers WHERE is_active = 1 ORDER BY sort_order, id'));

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

    json_out(200, [
        'ok' => true,
        'products' => $products,
        'planters' => $planters,
        'fertilizers' => $fertilizers,
        'banners' => $banners,
        'settings' => (object)($settings + ['tg_bot' => ltrim((string)(cfg()['telegram']['bot_username'] ?? ''), '@')]),
    ]);
} catch (Throwable $e) {
    error_log('catalog: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}