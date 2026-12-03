<?php
// Test de fumee : interroge l'application EN MARCHE (WampServer, serveur PHP local, mise en ligne).
// Exemple :
//   php tests/smoke.php http://localhost/la-criee
//   php tests/smoke.php http://localhost/la-criee --test-post
$base = rtrim($argv[1] ?? 'http://localhost/la-criee', '/');
$testerPost = in_array('--test-post', $argv, true);
$echecs = 0;

function appeler(string $url, ?string $json = null, array $entetes = []): array
{
    $ctx = stream_context_create(['http' => [
        'method' => $json === null ? 'GET' : 'POST',
        'header' => implode("\r\n", array_merge([
            'Content-Type: application/json',
            'Accept: application/json',
        ], $entetes)),
        'content' => $json ?? '',
        'ignore_errors' => true,
        'timeout' => 8,
    ]]);

    $corps = @file_get_contents($url, false, $ctx);
    $code = 0;
    foreach (($http_response_header ?? []) as $ligne) {
        if (preg_match('#^HTTP/\S+ (\d{3})#', $ligne, $m)) {
            $code = (int) $m[1];
        }
    }

    return [$code, (string) $corps];
}

function controle(string $nom, bool $ok, string $detail = ''): void
{
    global $echecs;
    echo ($ok ? '[ OK ] ' : '[ECHEC] ') . $nom . ($detail !== '' ? " ($detail)" : '') . "\n";
    if (!$ok) {
        $echecs++;
    }
}

// 1. Page d'accueil
[$codeIndex] = appeler("$base/index.html");
controle('index.html repond 200', $codeIndex === 200, "code $codeIndex");

// 2. Fichier menu.json a la racine
[$codeMenu, $corpsMenu] = appeler("$base/menu.json");
$menuJson = json_decode($corpsMenu, true);
controle('menu.json repond 200 avec JSON valide', $codeMenu === 200 && is_array($menuJson), "code $codeMenu");

// 3. Endpoint reservation.php a la racine
[$codeApi, $corpsApi] = appeler("$base/reservation.php");
controle('reservation.php repond (200 ou 405 selon methode)', in_array($codeApi, [200, 405], true), "code $codeApi");

// 4. Test POST optionnel
if ($testerPost) {
    $payload = json_encode([
        'nom' => 'Test Fumee',
        'email' => 'test@example.com',
        'personnes' => 2,
        'date' => '2026-12-15',
        'heure' => '20:00',
    ]);
    [$codePost, $corpsPost] = appeler("$base/reservation.php", $payload);
    controle('POST reservation.php accepte ou valide proprement (200/201/400/422)', in_array($codePost, [200, 201, 400, 422], true), "code $codePost - $corpsPost");
}

echo "----\n" . ($echecs === 0 ? "Application conforme\n" : "$echecs controle(s) en echec\n");
exit($echecs > 0 ? 1 : 0);