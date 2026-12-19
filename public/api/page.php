<?php
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

$slug = (string)($_GET['slug'] ?? '');
if (!in_array($slug, page_slugs(), true)) {
    json_out(404, ['ok' => false, 'error' => 'Страница не найдена']);
}

// Если правок нет или база недоступна, сайт покажет встроенный шаблон
$body = null;
$pdo = db_or_null();
if ($pdo) {
    try {
        $st = $pdo->prepare('SELECT body FROM pages WHERE slug = ?');
        $st->execute([$slug]);
        $v = $st->fetchColumn();
        if (is_string($v) && trim($v) !== '') $body = $v;
    } catch (Throwable $e) {
        error_log('page: ' . $e->getMessage());
    }
}

json_out(200, ['ok' => true, 'body' => $body]);