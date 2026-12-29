<?php
// Отправка писем: по SMTP (если настроен в config.php), иначе функцией mail() хостинга
require_once __DIR__ . '/_lib.php';

// Текст последней ошибки отправки (для диагностики)
function mail_error(?string $set = null): string {
    static $err = '';
    if ($set !== null) $err = $set;
    return $err;
}

function mail_from(): string {
    $from = trim((string)((cfg()['mail']['from'] ?? '')));
    return filter_var($from, FILTER_VALIDATE_EMAIL) ? $from : '';
}

function mail_b64(string $s): string {
    return '=?UTF-8?B?' . base64_encode($s) . '?=';
}

function send_mail(string $to, string $subject, string $text): bool {
    mail_error('');
    $to = trim($to);
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $to)) {
        mail_error('Некорректный адрес получателя');
        return false;
    }

    $m = cfg()['mail'] ?? [];
    $from = mail_from();
    if ($from === '') {
        mail_error('В config.php не задан адрес отправителя (mail → from)');
        return false;
    }

    $name = trim((string)preg_replace('/[\r\n]+/', ' ', (string)($m['name'] ?? '')));
    $fromHeader = ($name !== '' ? mail_b64($name) . ' ' : '') . "<{$from}>";
    $subj = mail_b64((string)preg_replace('/[\r\n]+/', ' ', $subject));
    $body = chunk_split(base64_encode(str_replace("\r\n", "\n", $text)));
    $domain = (string)substr((string)strrchr($from, '@'), 1);

    $common = [
        "From: {$fromHeader}",
        'Message-ID: <' . bin2hex(random_bytes(8)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];

    $smtp = is_array($m['smtp'] ?? null) ? $m['smtp'] : null;
    if ($smtp && !empty($smtp['host'])) {
        $head = array_merge(['Date: ' . date('r'), "To: <{$to}>", "Subject: {$subj}"], $common);
        return smtp_deliver($smtp, $from, $to, implode("\r\n", $head) . "\r\n\r\n" . $body);
    }

    $headers = implode("\r\n", $common);
    $ok = @mail($to, $subj, $body, $headers, '-f' . $from);
    if (!$ok) $ok = @mail($to, $subj, $body, $headers);
    if (!$ok) mail_error('Функция mail() на хостинге отказалась отправлять письмо');
    return $ok;
}

function smtp_deliver(array $c, string $from, string $to, string $message): bool {
    $host = (string)($c['host'] ?? '');
    $port = (int)($c['port'] ?? 465);
    $secure = (string)($c['secure'] ?? ($port === 587 ? 'tls' : 'ssl'));
    $user = (string)($c['user'] ?? '');
    $pass = (string)($c['pass'] ?? '');

    $errno = 0;
    $errstr = '';
    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 10);
    if (!$fp) {
        mail_error('Нет связи с SMTP-сервером: ' . ($errstr !== '' ? $errstr : 'проверьте адрес и порт'));
        return false;
    }
    stream_set_timeout($fp, 15);

    $last = '';
    $talk = function (string $line, array $ok) use ($fp, &$last): bool {
        if ($line !== '') fwrite($fp, $line . "\r\n");
        $last = '';
        while (($l = fgets($fp, 1024)) !== false) {
            $last .= $l;
            if (strlen($l) < 4 || $l[3] === ' ') break;
        }
        return in_array((int)substr($last, 0, 3), $ok, true);
    };
    $fail = function (string $step) use ($fp, &$last): bool {
        mail_error("SMTP, {$step}: " . trim($last));
        @fclose($fp);
        return false;
    };

    if (!$talk('', [220])) return $fail('приветствие сервера');

    $ehlo = 'EHLO ' . ((string)preg_replace('/[^A-Za-z0-9.-]/', '', (string)($_SERVER['SERVER_NAME'] ?? '')) ?: 'localhost');
    if (!$talk($ehlo, [250])) return $fail('EHLO');

    if ($secure === 'tls') {
        if (!$talk('STARTTLS', [220])) return $fail('STARTTLS');
        if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) return $fail('включение шифрования');
        if (!$talk($ehlo, [250])) return $fail('EHLO после шифрования');
    }

    if ($user !== '') {
        if (!$talk('AUTH LOGIN', [334]) || !$talk(base64_encode($user), [334]) || !$talk(base64_encode($pass), [235])) {
            return $fail('вход (проверьте логин и пароль ящика)');
        }
    }

    if (!$talk("MAIL FROM:<{$from}>", [250])) return $fail('MAIL FROM');
    if (!$talk("RCPT TO:<{$to}>", [250, 251])) return $fail('RCPT TO');
    if (!$talk('DATA', [354])) return $fail('DATA');

    fwrite($fp, (string)preg_replace('/^\./m', '..', $message) . "\r\n.\r\n");
    if (!$talk('', [250])) return $fail('отправка письма');

    $talk('QUIT', [221]);
    @fclose($fp);
    return true;
}