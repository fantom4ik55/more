<?php
// Отдаёт страницу сайта с правильными метатегами (превью ссылок, заголовок, описание)
// для страниц товаров и каталога. Мессенджеры и поисковики не запускают JavaScript,
// поэтому эти данные должен подставить сервер.
require __DIR__ . '/api/_lib.php';

$tplFile = __DIR__ . '/index.html';
if (!is_file($tplFile)) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    exit('index.html не найден');
}
$html = (string)file_get_contents($tplFile);

$host = (string)($_SERVER['HTTP_HOST'] ?? '');
$cfgUrl = rtrim((string)(cfg()['site_url'] ?? ''), '/');
$origin = $cfgUrl !== '' ? $cfgUrl : (preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host) ? 'https://' . $host : '');

function attr(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function cut(string $s, int $n): string {
    $s = trim((string)preg_replace('/\s+/u', ' ', $s));
    if (mb_strlen($s) <= $n) return $s;
    $s = mb_substr($s, 0, $n - 1);
    $p = mb_strrpos($s, ' ');
    if ($p !== false && $p > $n * 0.6) $s = mb_substr($s, 0, $p);
    return rtrim($s, " ,.;:—-") . '…';
}

function money(float $n): string {
    return number_format($n, floor($n) == $n ? 0 : 2, ',', ' ') . ' ₽';
}

// Название сайта и картинка по умолчанию берём из index.html
$brand = 'Море цветов';
if (preg_match('/<meta\s+property="og:site_name"\s+content="([^"]*)"/i', $html, $m)) {
    $brand = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
}
$defImage = $origin . '/og.jpg';
if (preg_match('/<meta\s+property="og:image"\s+content="([^"]*)"/i', $html, $m) && $m[1] !== '') {
    $defImage = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
}

$status = 200;
$noindex = false;
$ogType = 'website';
$title = $brand;
$desc = '';
$path = '/';
$image = $defImage;
$imgW = null;
$imgH = null;
$imgAlt = '';
$ld = null;
$extra = [];
$skip = false; // true: оставить метатеги из index.html как есть

$tables = ['plant' => 'products', 'planter' => 'planters', 'fertilizer' => 'fertilizers'];
$seg = (string)($_GET['seg'] ?? '');
$id = (int)($_GET['id'] ?? 0);
$pageName = (string)($_GET['page'] ?? '');

if (isset($tables[$seg]) && $id > 0) {
    $path = "/{$seg}/{$id}";
    $pdo = db_or_null();

    if (!$pdo) {
        $skip = true; // база недоступна: не ломаем страницу
    } else {
        $row = null;
        try {
            $st = $pdo->prepare("SELECT * FROM `{$tables[$seg]}` WHERE id = ? AND is_active = 1");
            $st->execute([$id]);
            $row = $st->fetch() ?: null;
        } catch (Throwable $e) {
            error_log('seo: ' . $e->getMessage());
            $skip = true;
        }

        if (!$skip && !$row) {
            $status = 404;
            $noindex = true;
            $title = 'Товар не найден — ' . $brand;
            $desc = 'Такого товара нет или он скрыт.';
        } elseif ($row) {
            $name = (string)$row['name'];
            $price = (float)$row['price'];
            $text = trim((string)($row['description'] ?? ''));

            if ($seg === 'plant') {
                $lead = trim($name . (($row['latin'] ?? '') !== '' ? ' (' . $row['latin'] . ')' : ''));
                $auto = $lead . '. ' . (($row['category'] ?? '') !== '' ? $row['category'] . '. ' : '');
            } elseif ($seg === 'planter') {
                $auto = $name . ': ' . implode(', ', array_filter([(string)$row['material'], (string)$row['size']])) . '. ';
            } else {
                $auto = $name . (($row['note'] ?? '') !== '' ? ': ' . $row['note'] : '') . (($row['volume'] ?? '') !== '' ? '. Объём ' . $row['volume'] : '') . '. ';
            }

            $title = $name . ' — ' . $brand;
            $desc = $text !== ''
                ? cut((string)preg_replace('/^(##\s+|-\s+)/mu', '', $text), 180)
                : cut($auto . 'Цена ' . money($price) . '. Доставка и оплата при получении.', 180);

            // Первое фото: главное, потом из галереи
            $cands = [(string)($row['image'] ?? '')];
            $g = json_decode((string)($row['gallery'] ?? ''), true);
            if (is_array($g)) foreach ($g as $p) $cands[] = (string)$p;

            foreach ($cands as $c) {
                if (!preg_match('/^\/uploads\/[A-Za-z0-9._-]+$/', $c)) continue;
                $image = $origin . $c;
                $imgAlt = $name;
                $f = __DIR__ . $c;
                $size = is_file($f) ? @getimagesize($f) : false;
                if ($size) {
                    $imgW = (int)$size[0];
                    $imgH = (int)$size[1];
                }
                break;
            }

            $ogType = 'product';
            $extra[] = '<meta property="product:price:amount" content="' . attr(number_format($price, 2, '.', '')) . '">';
            $extra[] = '<meta property="product:price:currency" content="RUB">';

            $ld = [
                '@context' => 'https://schema.org',
                '@type' => 'Product',
                'name' => $name,
                'description' => $desc,
                'sku' => $seg . '-' . $id,
                'brand' => ['@type' => 'Brand', 'name' => $brand],
                'offers' => [
                    '@type' => 'Offer',
                    'price' => number_format($price, 2, '.', ''),
                    'priceCurrency' => 'RUB',
                    'availability' => (isset($row['stock']) && $row['stock'] !== null && (int)$row['stock'] < 1)
                        ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
                    'url' => $origin . $path,
                ],
            ];
            if ($imgAlt !== '') $ld['image'] = [$image];
        }
    }
} elseif ($pageName === 'catalog') {
    $types = [
        'plant' => ['Комнатные растения', 'Монстеры, фикусы и редкие сорта: здоровые растения с доставкой.'],
        'planter' => ['Кашпо и горшки', 'Керамика, глина и бетон: кашпо для комнатных растений.'],
        'care' => ['Удобрения и уход', 'Подкормки и средства ухода для комнатных растений.'],
    ];
    $t = (string)($_GET['type'] ?? '');
    if (isset($types[$t])) {
        $title = $types[$t][0] . ' — ' . $brand;
        $desc = $types[$t][1];
        $path = '/catalog?type=' . $t;
    } else {
        $title = 'Вся коллекция — ' . $brand;
        $desc = 'Растения, кашпо и средства для ухода. Выбирайте по категории и цене, оплата при получении.';
        $path = '/catalog';
    }
} elseif ($pageName === 'fair') {
    $pdoF = db_or_null();
    if (!$pdoF) {
        $skip = true; // база недоступна: не ломаем страницу
    } else {
        $fair = fair_load($pdoF);
        if (!$fair['on']) {
            $status = 404;
            $noindex = true;
            $title = 'Страница не найдена — ' . $brand;
            $desc = 'Такой страницы нет.';
        } else {
            $title = $fair['title'] . ' — ' . $brand;
            $base = $fair['subtitle'] !== '' ? $fair['subtitle'] : (string)preg_replace('/^(##\s+|-\s+)/mu', '', (string)$fair['text']);
            $desc = cut($base !== '' ? $base : 'Фото и видео с ярмарки.', 180);
            $path = '/fair';
            if (preg_match('/^\/uploads\/[A-Za-z0-9._-]+$/', $fair['cover'])) {
                $image = $origin . $fair['cover'];
                $imgAlt = $fair['title'];
                $cf = __DIR__ . $fair['cover'];
                $size = is_file($cf) ? @getimagesize($cf) : false;
                if ($size) {
                    $imgW = (int)$size[0];
                    $imgH = (int)$size[1];
                }
            }
        }
    }
} else {
    $skip = true;
}

http_response_code($status);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');

if (!$skip) {
    $url = $origin . $path;

    $tags = [];
    $tags[] = '<title>' . attr($title) . '</title>';
    if ($desc !== '') $tags[] = '<meta name="description" content="' . attr($desc) . '">';
    if ($noindex) $tags[] = '<meta name="robots" content="noindex">';
    if ($origin !== '') $tags[] = '<link rel="canonical" href="' . attr($url) . '">';

    $tags[] = '<meta property="og:type" content="' . $ogType . '">';
    $tags[] = '<meta property="og:locale" content="ru_RU">';
    $tags[] = '<meta property="og:site_name" content="' . attr($brand) . '">';
    $tags[] = '<meta property="og:title" content="' . attr($title) . '">';
    if ($desc !== '') $tags[] = '<meta property="og:description" content="' . attr($desc) . '">';
    if ($origin !== '') $tags[] = '<meta property="og:url" content="' . attr($url) . '">';
    $tags[] = '<meta property="og:image" content="' . attr($image) . '">';
    if ($imgW && $imgH) {
        $tags[] = '<meta property="og:image:width" content="' . $imgW . '">';
        $tags[] = '<meta property="og:image:height" content="' . $imgH . '">';
    }
    if ($imgAlt !== '') $tags[] = '<meta property="og:image:alt" content="' . attr($imgAlt) . '">';

    $tags[] = '<meta name="twitter:card" content="summary_large_image">';
    $tags[] = '<meta name="twitter:title" content="' . attr($title) . '">';
    if ($desc !== '') $tags[] = '<meta name="twitter:description" content="' . attr($desc) . '">';
    $tags[] = '<meta name="twitter:image" content="' . attr($image) . '">';

    foreach ($extra as $e) $tags[] = $e;
    if ($ld) {
        $tags[] = '<script type="application/ld+json">'
            . json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP)
            . '</script>';
    }

    // Убираем старые теги и вставляем новые перед </head>
    $html = (string)preg_replace('#<title>.*?</title>\s*#is', '', $html);
    $html = (string)preg_replace('#<meta\s[^>]*(?:name|property)\s*=\s*["\'](?:description|robots|og:[^"\']*|twitter:[^"\']*)["\'][^>]*>\s*#i', '', $html);
    $html = (string)preg_replace('#<link\s[^>]*rel\s*=\s*["\']canonical["\'][^>]*>\s*#i', '', $html);

    $block = "\n    " . implode("\n    ", $tags) . "\n  ";
    $pos = stripos($html, '</head>');
    $html = $pos === false ? $block . $html : substr_replace($html, $block, $pos, 0);
}

echo $html;