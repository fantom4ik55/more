<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function fair_save(PDO $pdo, array $f): void {
    $json = json_encode($f, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $pdo->prepare("INSERT INTO settings (k, v) VALUES ('fair', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)")->execute([$json]);
}

function fair_str($v, int $max, bool $multi = false): string {
    $v = is_scalar($v) ? (string)$v : '';
    if (!mb_check_encoding($v, 'UTF-8')) return '';
    $v = str_replace("\r\n", "\n", $v);
    $v = $multi
        ? (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/', '', $v)
        : (string)preg_replace('/[\x00-\x1F]+/', ' ', $v);
    return trim(mb_substr(trim($v), 0, $max));
}

try {
    if ($method === 'GET') json_out(200, ['ok' => true, 'fair' => fair_load($pdo)]);
    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $in = read_json();

    // Быстрое включение и выключение блока
    if ($action === 'toggle') {
        $cur = fair_load($pdo);
        $cur['on'] = !empty($in['on']);
        fair_save($pdo, $cur);
        json_out(200, ['ok' => true, 'fair' => $cur]);
    }

    if ($action !== 'save') json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);

    $err = [];
    $title = fair_str($in['title'] ?? '', 60);
    if ($title === '') $err['title'] = 'Введите название блока';

    $cover = is_string($in['cover'] ?? null) ? trim($in['cover']) : '';
    if ($cover !== '' && !preg_match('~^/uploads/[A-Za-z0-9_-]+\.(jpg|png|webp)$~', $cover)) {
        $err['cover'] = 'Некорректный путь к картинке';
    }

    $media = [];
    $list = is_array($in['media'] ?? null) ? $in['media'] : [];
    if (count($list) > 60) {
        $err['media'] = 'Не больше 60 фото и видео';
    } else {
        foreach ($list as $m) {
            $type = is_array($m) ? (string)($m['type'] ?? '') : '';

            if ($type === 'image' || $type === 'video') {
                $src = (string)($m['src'] ?? '');
                $ext = $type === 'image' ? '(jpg|png|webp)' : '(mp4|webm)';
                if (!preg_match('~^/uploads/[A-Za-z0-9_-]+\.' . $ext . '$~', $src)) {
                    $err['media'] = 'Некорректный путь к файлу';
                    break;
                }
                $media[] = ['type' => $type, 'src' => $src];
            } elseif ($type === 'embed') {
                $u = fair_embed_url((string)($m['url'] ?? ''));
                if (!$u) {
                    $err['media'] = 'Ссылка на видео не распознана. Поддерживаются YouTube, RuTube и VK Видео.';
                    break;
                }
                $media[] = ['type' => 'embed', 'url' => $u];
            } else {
                $err['media'] = 'Неизвестный тип файла';
                break;
            }
        }
    }
    if ($err) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $err]);

    $data = [
        'on' => !empty($in['on']),
        'title' => $title,
        'subtitle' => fair_str($in['subtitle'] ?? '', 120),
        'cover' => $cover,
        'text' => fair_str($in['text'] ?? '', 3000, true),
        'media' => $media,
    ];
    fair_save($pdo, $data);
    json_out(200, ['ok' => true, 'fair' => $data]);
} catch (Throwable $e) {
    error_log('fair: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что в базе есть таблица settings.']);
}