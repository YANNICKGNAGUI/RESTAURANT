<?php
// Tests unitaires / verification des donnees et fichiers : php tests/run.php
// Code de sortie 0 = tout est vert, 1 = au moins un test echoue.
$racine = dirname(__DIR__);
$echecs = 0;
$total = 0;

function verifier(string $nom, bool $condition, string $detail = ''): void
{
    global $echecs, $total;
    $total++;
    if ($condition) {
        echo "[ OK ] $nom\n";
    } else {
        $echecs++;
        echo "[ECHEC] $nom" . ($detail !== '' ? " : $detail" : '') . "\n";
    }
}

// 1. Verification des fichiers JSON a la racine
$menuPath = "$racine/menu.json";
$resaPath = "$racine/reservations.json";

verifier('menu.json existe et est lisible', is_readable($menuPath));
$menuBrut = is_readable($menuPath) ? file_get_contents($menuPath) : false;
$menuData = is_string($menuBrut) ? json_decode($menuBrut, true) : null;
verifier('menu.json contient un JSON valide non vide', is_array($menuData) && count($menuData) > 0);

verifier('reservations.json existe et est lisible', is_readable($resaPath));
$resaBrut = is_readable($resaPath) ? file_get_contents($resaPath) : false;
$resaData = is_string($resaBrut) ? json_decode($resaBrut, true) : null;
verifier('reservations.json contient un tableau JSON valide', is_array($resaData));

// 2. Verification des fichiers du projet a la racine
verifier('index.html existe', is_file("$racine/index.html"));
verifier('reservation.php existe', is_file("$racine/reservation.php"));

// 3. Test d'ecriture / lecture JSON dans un dossier temporaire
$tmp = sys_get_temp_dir() . '/lacriee_test_' . bin2hex(random_bytes(4));
mkdir($tmp, 0777, true);
$tmpResa = "$tmp/reservations.json";

$exempleResa = [[
    'nom' => 'Client Test',
    'personnes' => 2,
    'date' => '2026-12-10',
    'heure' => '19:30',
]];
file_put_contents($tmpResa, json_encode($exempleResa, JSON_PRETTY_PRINT));
$relu = json_decode((string) file_get_contents($tmpResa), true);

verifier('ecriture et relecture JSON temporaire OK', is_array($relu) && count($relu) === 1 && $relu[0]['nom'] === 'Client Test');

@unlink($tmpResa);
@rmdir($tmp);

echo "----\n";
echo ($total - $echecs) . "/$total tests reussis\n";
exit($echecs > 0 ? 1 : 0);