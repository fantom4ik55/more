<?php
// Карта сайта: главная, каталог, информационные страницы и все видимые товары
require __DIR__ . '/api/_lib.php';

$host = (string)($_SERVER['HTTP_HOST'] ?? '');
if (!preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host)) {
    http_response_code(400);
    exit;
}
$cfgUrl = rtrim((string)(cfg()['site_url'] ?? ''), '/');
$origin = $cfgUrl !== '' ? $cfgUrl : 'https://' . $host;

header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";

function url_line(string $loc, ?string $date = null): void {
    echo '  <url><loc>' . htmlspecialchars($loc, ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</loc>';
    if ($date && preg_match('/^\d{4}-\d{2}-\d{2}/', $date)) echo '<lastmod>' . substr($date, 0, 10) . '</lastmod>';
    echo "</url>\n";
}

foreach (['/', '/catalog', '/delivery', '/warranty', '/care', '/privacy'] as $p) {
    url_line($origin . $p);
}

$pdo = db_or_null();
if ($pdo && fair_load($pdo)['on']) url_line($origin . '/fair');
if ($pdo) {
    $map = ['plant' => 'products', 'planter' => 'planters', 'fertilizer' => 'fertilizers'];
    foreach ($map as $seg => $table) {
        try {
            foreach ($pdo->query("SELECT id, updated_at FROM `{$table}` WHERE is_active = 1 ORDER BY id") as $r) {
                url_line($origin . "/{$seg}/" . (int)$r['id'], (string)$r['updated_at']);
            }
        } catch (Throwable $e) {
            error_log('sitemap: ' . $e->getMessage());
        }
    }
}

echo '</urlset>' . "\n";