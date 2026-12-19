<?php
require __DIR__ . '/../_lib.php';
require_admin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$f = $_FILES['file'] ?? null;
if (!$f || !is_array($f)) json_out(400, ['ok' => false, 'error' => 'Файл не получен']);

if ($f['error'] !== UPLOAD_ERR_OK) {
    $msg = in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
        ? 'Файл слишком большой для сервера. Уменьшите его (до 2 МБ).'
        : 'Не удалось загрузить файл';
    json_out(400, ['ok' => false, 'error' => $msg]);
}
if ($f['size'] > 5 * 1024 * 1024) json_out(400, ['ok' => false, 'error' => 'Файл больше 5 МБ']);
if (!is_uploaded_file($f['tmp_name'])) json_out(400, ['ok' => false, 'error' => 'Файл не получен']);

$info = @getimagesize($f['tmp_name']);
if (!$info) json_out(400, ['ok' => false, 'error' => 'Это не картинка']);

$types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
$mime = (string)($info['mime'] ?? '');
if (!isset($types[$mime])) json_out(400, ['ok' => false, 'error' => 'Нужен файл JPG, PNG или WebP']);
$ext = $types[$mime];

if ($info[0] * $info[1] > 24000000) {
    json_out(400, ['ok' => false, 'error' => 'Слишком большое разрешение (до 24 мегапикселей)']);
}

$dir = dirname(__DIR__, 2) . '/uploads';
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
    json_out(500, ['ok' => false, 'error' => 'Не удалось создать папку uploads. Создайте её вручную на хостинге.']);
}
uploads_guard($dir);
$name = bin2hex(random_bytes(8)) . '.' . $ext;
$dest = $dir . '/' . $name;
$saved = false;

// Перекодируем картинку: убираем метаданные, уменьшаем размер
if (function_exists('imagecreatefromstring')) {
    $img = @imagecreatefromstring((string)file_get_contents($f['tmp_name']));
    if ($img) {
        if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {
            $exif = @exif_read_data($f['tmp_name']);
            $angle = [3 => 180, 6 => -90, 8 => 90][$exif['Orientation'] ?? 1] ?? 0;
            if ($angle) {
                $r = imagerotate($img, $angle, 0);
                if ($r) { imagedestroy($img); $img = $r; }
            }
        }

        $w = imagesx($img);
        $h = imagesy($img);
        $max = (($_GET['size'] ?? '') === 'hero') ? 2400 : 1600;
        if ($w > $max || $h > $max) {
            $k = $max / max($w, $h);
            $s = imagescale($img, (int)round($w * $k), (int)round($h * $k));
            if ($s) { imagedestroy($img); $img = $s; }
        }

        if ($ext === 'png' || $ext === 'webp') {
            imagealphablending($img, false);
            imagesavealpha($img, true);
        }

        if ($ext === 'jpg') $saved = imagejpeg($img, $dest, 85);
        elseif ($ext === 'png') $saved = imagepng($img, $dest, 6);
        elseif (function_exists('imagewebp')) $saved = imagewebp($img, $dest, 85);

        imagedestroy($img);
    }
}

if (!$saved) $saved = move_uploaded_file($f['tmp_name'], $dest);
if (!$saved) json_out(500, ['ok' => false, 'error' => 'Не удалось сохранить файл']);

@chmod($dest, 0644);
json_out(200, ['ok' => true, 'path' => '/uploads/' . $name]);