<?php
require __DIR__ . '/../_lib.php';
require_admin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
@set_time_limit(300);

$limit = ini_get('upload_max_filesize') . ' (post_max_size: ' . ini_get('post_max_size') . ')';

$f = $_FILES['file'] ?? null;
if (!$f || !is_array($f)) {
    json_out(400, ['ok' => false, 'error' => "Файл не получен. Скорее всего, он больше лимита сервера: {$limit}. Увеличьте лимит (файл .user.ini, см. инструкцию) или добавьте видео ссылкой."]);
}
if ($f['error'] !== UPLOAD_ERR_OK) {
    $msg = in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
        ? "Файл больше лимита сервера: {$limit}. Увеличьте лимит или добавьте видео ссылкой."
        : 'Не удалось загрузить файл';
    json_out(400, ['ok' => false, 'error' => $msg]);
}
if ($f['size'] > 100 * 1024 * 1024) json_out(400, ['ok' => false, 'error' => 'Файл больше 100 МБ. Сожмите видео или добавьте его ссылкой.']);
if (!is_uploaded_file($f['tmp_name'])) json_out(400, ['ok' => false, 'error' => 'Файл не получен']);

// Тип определяем по содержимому, а не по имени
$fh = @fopen($f['tmp_name'], 'rb');
$head = $fh ? (string)fread($fh, 16) : '';
if ($fh) fclose($fh);

$ext = null;
if (substr($head, 0, 4) === "\x1A\x45\xDF\xA3") {
    $ext = 'webm';
} elseif (substr($head, 4, 4) === 'ftyp') {
    if (substr($head, 8, 4) === 'qt  ') json_out(400, ['ok' => false, 'error' => 'Файлы .mov не подходят. Сохраните видео как MP4 (H.264).']);
    $ext = 'mp4';
}
if (!$ext) json_out(400, ['ok' => false, 'error' => 'Нужен видеофайл MP4 или WebM']);

$dir = uploads_dir();
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
    json_out(500, ['ok' => false, 'error' => 'Не удалось создать папку uploads. Создайте её вручную на хостинге.']);
}
uploads_guard($dir);

$name = bin2hex(random_bytes(8)) . '.' . $ext;
if (!move_uploaded_file($f['tmp_name'], $dir . '/' . $name)) {
    json_out(500, ['ok' => false, 'error' => 'Не удалось сохранить файл']);
}
@chmod($dir . '/' . $name, 0644);

json_out(200, ['ok' => true, 'path' => '/uploads/' . $name]);