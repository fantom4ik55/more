<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$dir = uploads_dir();
$MIN_AGE = 7200;
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

// Если что-то пойдёт не так, бросаем исключение, и ничего не удаляется
function scan_uploads(PDO $pdo, string $dir): array {
    $refs = [];
    $sources = ['products' => 'image', 'planters' => 'image', 'banners' => 'image', 'broadcasts' => 'photo'];
    foreach ($sources as $table => $col) {
        foreach ($pdo->query("SELECT `{$col}` AS p FROM `{$table}` WHERE `{$col}` <> ''") as $r) {
            $refs[basename((string)$r['p'])] = true;
        }
    }

    $files = [];
    if (is_dir($dir)) {
        foreach (scandir($dir) as $name) {
            // Только файлы, которые создаёт загрузка из админки
            if (!preg_match('/^[a-f0-9]{16}\.(jpg|png|webp)$/', $name)) continue;
            $p = $dir . '/' . $name;
            if (!is_file($p)) continue;
            $files[$name] = ['size' => (int)filesize($p), 'mtime' => (int)filemtime($p)];
        }
    }
    return [$files, $refs];
}

try {
    [$files, $refs] = scan_uploads($pdo, $dir);

    if ($method === 'POST' && $action === 'clean') {
        $deleted = 0;
        $freed = 0;
        foreach ($files as $name => $f) {
            if (isset($refs[$name]) || time() - $f['mtime'] < $MIN_AGE) continue;
            if (@unlink($dir . '/' . $name)) {
                $deleted++;
                $freed += $f['size'];
            }
        }
        json_out(200, ['ok' => true, 'deleted' => $deleted, 'freed' => $freed]);
    }

    if ($method !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $out = ['total' => count($files), 'total_bytes' => 0, 'unused' => 0, 'unused_bytes' => 0, 'fresh' => 0];
    foreach ($files as $name => $f) {
        $out['total_bytes'] += $f['size'];
        if (isset($refs[$name])) continue;
        $out['unused']++;
        $out['unused_bytes'] += $f['size'];
        if (time() - $f['mtime'] < $MIN_AGE) $out['fresh']++;
    }
    json_out(200, ['ok' => true] + $out);
} catch (Throwable $e) {
    error_log('uploads: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось проверить картинки. Ничего не удалено.']);
}