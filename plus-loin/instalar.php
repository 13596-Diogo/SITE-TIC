<?php
/* =========================================================
   PLUS LOIN — Instalar a base de dados no MySQL (XAMPP)
   ---------------------------------------------------------
   Abre http://localhost/plus-loin/instalar.php
   1. Mostra se o MySQL está ligado e se a base de dados existe
   2. Cria a base de dados "plusloin" (sql/plusloin.sql)
   3. Junta os dados de exemplo (sql/dados_exemplo.sql), se quiseres
   4. Torna uma conta administradora
   5. Recomeçar do zero (apaga a base de dados)
   Por segurança, esta página só funciona no próprio computador.
   ========================================================= */

declare(strict_types=1);
$CONFIG = require __DIR__ . '/api/config.php';
date_default_timezone_set($CONFIG['fuso_horario']);

$local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
$mensagens = [];
$erro = null;
$pdo = null;

function h(?string $t): string
{
    return htmlspecialchars((string) $t, ENT_QUOTES, 'UTF-8');
}

// Corre um ficheiro .sql, comando a comando.
// Percebe o "DELIMITER $$" (usado nos procedimentos e triggers, que têm ; lá dentro).
function correr_sql(PDO $pdo, string $ficheiro): int
{
    $delimitador = ';';
    $atual = '';
    $n = 0;
    foreach (preg_split('/\R/', file_get_contents($ficheiro)) as $linha) {
        $limpa = trim($linha);
        if (preg_match('/^DELIMITER\s+(\S+)$/i', $limpa, $m)) {
            $delimitador = $m[1];
            continue;
        }
        if ($atual === '' && ($limpa === '' || str_starts_with($limpa, '--'))) continue;
        $atual .= $linha . "\n";
        if (str_ends_with($limpa, $delimitador)) {
            $comando = trim(substr(rtrim($atual), 0, -strlen($delimitador)));
            if ($comando !== '') {
                $q = $pdo->query($comando);
                // Lê todos os resultados (por exemplo, de um CALL) antes do comando seguinte
                if ($q) { do { try { $q->fetchAll(); } catch (PDOException $e) { } } while ($q->nextRowset()); $q->closeCursor(); }
                $n++;
            }
            $atual = '';
        }
    }
    return $n;
}

if ($local) {
    try {
        $pdo = new PDO("mysql:host={$CONFIG['servidor']};port={$CONFIG['porta']};charset=utf8mb4", $CONFIG['utilizador'], $CONFIG['palavra_passe'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec("SET time_zone = '" . date('P') . "'");
    } catch (PDOException $e) {
        $erro = 'Não foi possível ligar ao MySQL. Abre o XAMPP Control Panel e carrega em «Start» no MySQL.';
    }
}

if ($pdo && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $acao = $_POST['acao'] ?? '';
    try {
        if ($acao === 'instalar') {
            $n = correr_sql($pdo, __DIR__ . '/sql/plusloin.sql');
            $mensagens[] = "✔ Base de dados «{$CONFIG['base_dados']}» criada ($n comandos SQL).";
            if (!empty($_POST['exemplo'])) {
                correr_sql($pdo, __DIR__ . '/sql/dados_exemplo.sql');
                $mensagens[] = '✔ Contas de exemplo criadas (palavra-passe: Exemplo123). Administradora: ana@exemplo.pt';
            }
        } elseif ($acao === 'admin') {
            $pdo->exec("USE `{$CONFIG['base_dados']}`");
            $email = mb_strtolower(trim((string) ($_POST['email'] ?? '')));
            $q = $pdo->prepare("UPDATE utilizadores SET papel = 'admin' WHERE email = ?");
            $q->execute([$email]);
            $existe = $pdo->prepare('SELECT 1 FROM utilizadores WHERE email = ?');
            $existe->execute([$email]);
            $mensagens[] = $existe->fetchColumn() ? "✔ $email agora é administrador." : "✖ Não existe nenhuma conta com o email $email. Cria-a primeiro no site.";
        } elseif ($acao === 'apagar' && ($_POST['confirmar'] ?? '') === 'APAGAR') {
            $pdo->exec("DROP DATABASE IF EXISTS `{$CONFIG['base_dados']}`");
            $mensagens[] = '✔ Base de dados apagada. Podes instalá-la outra vez.';
        } elseif ($acao === 'apagar') {
            $mensagens[] = '✖ Para apagar, escreve APAGAR na caixa.';
        }
    } catch (PDOException $e) {
        $mensagens[] = '✖ Erro do MySQL: ' . $e->getMessage();
    }
}

// Estado atual
$estado = null;
if ($pdo) {
    $existe = $pdo->prepare('SELECT 1 FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?');
    $existe->execute([$CONFIG['base_dados']]);
    if ($existe->fetchColumn()) {
        $pdo->exec("USE `{$CONFIG['base_dados']}`");
        try {
            $estado = [
                'tabelas' => (int) $pdo->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'")->fetchColumn(),
                'rotinas' => (int) $pdo->query('SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()')->fetchColumn(),
                'triggers' => (int) $pdo->query('SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()')->fetchColumn(),
                'vistas' => (int) $pdo->query('SELECT COUNT(*) FROM information_schema.VIEWS WHERE TABLE_SCHEMA = DATABASE()')->fetchColumn(),
                'utilizadores' => (int) $pdo->query('SELECT COUNT(*) FROM utilizadores')->fetchColumn(),
                'admins' => $pdo->query("SELECT email FROM utilizadores WHERE papel = 'admin'")->fetchAll(PDO::FETCH_COLUMN),
            ];
        } catch (PDOException $e) {
            $estado = ['tabelas' => 0, 'vistas' => 0, 'utilizadores' => 0, 'admins' => []];
        }
    }
    $versao = $pdo->query('SELECT VERSION()')->fetchColumn();
}
?>
<!DOCTYPE html>
<html lang="pt-PT">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title>Instalar a base de dados | Plus Loin</title>
    <link rel="icon" href="img/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="css/style.css">
    <script src="js/tema.js"></script>
</head>
<body>
    <main class="instalar">
        <div class="container">
            <a href="index.html" class="logo"><span class="logo-marca">PL</span> <span>Plus<span class="logo-destaque"> Loin</span></span></a>
            <h1>Instalar a base de dados</h1>
            <p class="texto-suave">MySQL do XAMPP · base de dados <code><?= h($CONFIG['base_dados']) ?></code></p>

            <?php if (!$local): ?>
                <div class="cartao instalar-bloco"><p>🔒 Por segurança, esta página só funciona no próprio computador (<code>localhost</code>).</p></div>
            <?php else: ?>

                <?php foreach ($mensagens as $m): ?>
                    <p class="instalar-msg <?= str_starts_with($m, '✖') ? 'erro' : 'certo' ?>"><?= h($m) ?></p>
                <?php endforeach; ?>

                <!-- 1. Estado -->
                <div class="cartao instalar-bloco">
                    <h2>1. Estado</h2>
                    <ul class="instalar-estado">
                        <li><?= $pdo ? '✅' : '❌' ?> MySQL <?= $pdo ? 'ligado (' . h($versao) . ')' : 'desligado' ?></li>
                        <?php if ($erro): ?><li class="erro"><?= h($erro) ?></li><?php endif; ?>
                        <?php if ($pdo): ?>
                            <li><?= $estado ? '✅' : '⬜' ?> Base de dados «<?= h($CONFIG['base_dados']) ?>» <?= $estado ? 'criada' : 'ainda não existe' ?></li>
                            <?php if ($estado): ?>
                                <li>📋 <?= $estado['tabelas'] ?> tabelas, <?= $estado['vistas'] ?> vistas, <?= $estado['rotinas'] ?> procedimentos/funções e <?= $estado['triggers'] ?> triggers</li>
                                <li>👥 <?= $estado['utilizadores'] ?> utilizadores</li>
                                <li>🛡️ Administradores: <?= $estado['admins'] ? h(implode(', ', $estado['admins'])) : 'nenhum' ?></li>
                            <?php endif; ?>
                        <?php endif; ?>
                    </ul>
                    <?php if ($estado && $estado['tabelas'] >= 6 && $estado['triggers'] < 9): ?>
                        <p class="instalar-msg erro">⚠️ A base de dados é de uma versão antiga. Carrega em «Atualizar a base de dados» (não apaga nada).</p>
                    <?php endif; ?>
                    <?php if ($estado && $estado['tabelas'] >= 6): ?>
                        <div class="grupo-botoes">
                            <a class="botao botao-primario" href="index.html">Abrir o site</a>
                            <a class="botao botao-contorno" href="admin.html">Painel da base de dados</a>
                            <a class="botao botao-contorno" href="/phpmyadmin/" target="_blank">Abrir o phpMyAdmin</a>
                        </div>
                    <?php endif; ?>
                </div>

                <?php if ($pdo): ?>
                    <!-- 2. Instalar -->
                    <form method="post" class="cartao instalar-bloco">
                        <h2>2. Criar a base de dados</h2>
                        <p class="texto-suave">Corre o ficheiro <code>sql/plusloin.sql</code>: cria as tabelas, as vistas, a função, os procedimentos, os triggers, os planos e os códigos. Se a base de dados já existir, não apaga nada: só acrescenta o que falta.</p>
                        <label class="checkout-termos"><input type="checkbox" name="exemplo" value="1" <?= $estado && $estado['utilizadores'] ? '' : 'checked' ?>> <span>Juntar as contas de exemplo (<code>sql/dados_exemplo.sql</code>)</span></label>
                        <input type="hidden" name="acao" value="instalar">
                        <button type="submit" class="botao botao-primario"><?= $estado ? 'Atualizar a base de dados' : 'Criar a base de dados' ?></button>
                    </form>

                    <?php if ($estado): ?>
                        <!-- 3. Administrador -->
                        <form method="post" class="cartao instalar-bloco">
                            <h2>3. Tornar uma conta administradora</h2>
                            <p class="texto-suave">Cria primeiro a conta no site (👤 → Criar conta) e depois escreve aqui o email.</p>
                            <div class="codigo-form">
                                <label for="email" class="sr-only">Email</label>
                                <input type="email" id="email" name="email" placeholder="o-teu@email.pt" required>
                                <input type="hidden" name="acao" value="admin">
                                <button type="submit" class="botao botao-primario botao-pequeno">Tornar administrador</button>
                            </div>
                        </form>

                        <!-- 4. Apagar -->
                        <form method="post" class="cartao instalar-bloco def-perigo">
                            <h2>4. Recomeçar do zero</h2>
                            <p class="texto-suave">Apaga a base de dados inteira (contas, planos e pagamentos). Não pode ser desfeito.</p>
                            <div class="codigo-form">
                                <label for="confirmar" class="sr-only">Escreve APAGAR</label>
                                <input type="text" id="confirmar" name="confirmar" placeholder="Escreve APAGAR" autocomplete="off">
                                <input type="hidden" name="acao" value="apagar">
                                <button type="submit" class="botao botao-perigo botao-pequeno">Apagar a base de dados</button>
                            </div>
                        </form>
                    <?php endif; ?>
                <?php endif; ?>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
