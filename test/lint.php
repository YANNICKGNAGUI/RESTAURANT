<?php
// Verifie la syntaxe de tous les fichiers .php du projet (equivalent de "php -l" sur chaque fichier).
// Execution : php tests/lint.php
$racine = dirname(__DIR__);
$erreurs = 0;
$compte = 0;

$fichiersCibles = [];
if (is_file("$racine/reservation.php")) {
    $fichiersCibles[] = new SplFileInfo("$racine/reservation.php");
}

if (is_dir("$racine/tests")) {
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator("$racine/tests", FilesystemIterator::SKIP_DOTS)
    );
    foreach ($it as $fichier) {
        if ($fichier->isFile() && $fichier->getExtension() === 'php') {
            $fichiersCibles[] = $fichier;
        }
    }
}

foreach ($fichiersCibles as $fichier) {
    $compte++;
    $sortie = [];
    exec(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($fichier->getPathname()) . ' 2>&1', $sortie, $code);
    $nom = ltrim(str_replace([$racine, '\\'], ['', '/'], $fichier->getPathname()), '/');

    if ($code === 0) {
        echo "[ OK ] $nom\n";
    } else {
        $erreurs++;
        echo "[ECHEC] $nom\n    | " . implode("\n    | ", $sortie) . "\n";
    }
}

echo "----\n$compte fichier(s) verifie(s), $erreurs erreur(s)\n";
exit($erreurs > 0 ? 1 : 0);