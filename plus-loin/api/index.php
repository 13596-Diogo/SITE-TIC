<?php
/* =========================================================
   PLUS LOIN — API em PHP ligada ao MySQL (XAMPP)
   ---------------------------------------------------------
   Todos os pedidos do site chegam aqui:
       api/index.php/eu          → quem tem a sessão iniciada
       api/index.php/entrar      → iniciar sessão
       api/index.php/checkout    → pagamento simulado
       …  (lista completa em $ROTAS, no fim do ficheiro)

   1. Configuração e ligação ao MySQL (PDO)
   2. Utilitários (datas, respostas, validações)
   3. Planos e pagamentos
   4. Contas e segurança (bloqueio depois de 5 tentativas)
   5. Planos (checkout, teste grátis, códigos, reembolsos, faturas)
   6. Progresso (sincronizar o navegador com a base de dados)
   7. RGPD (exportar e apagar)
   8. Administração
   9. Encaminhar o pedido

   Muita da lógica está na própria base de dados (sql/plusloin.sql):
   procedimentos registar_pagamento, renovar_subscricoes e
   reembolsar_pagamento, e triggers que criam as faturas e o
   histórico de atividade.

   Segurança:
   - palavras-passe com password_hash() (bcrypt), numa tabela à parte;
   - sessão do PHP num cookie HttpOnly;
   - todas as consultas usam parâmetros (?) → sem SQL injection;
   - os preços vêm da base de dados e são calculados aqui, nunca no navegador.

   Os pagamentos são SIMULADOS: nenhum valor é cobrado.
   ========================================================= */

declare(strict_types=1);


/* ---------- 1. Configuração e ligação ---------- */
$CONFIG = require __DIR__ . '/config.php';
date_default_timezone_set($CONFIG['fuso_horario']);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const METODOS = ['MB WAY', 'Cartão', 'Multibanco', 'PayPal'];
const LINGUAS = ['ingles', 'frances', 'espanhol', 'alemao', 'italiano'];
const DURACAO_SESSAO = 30 * 24 * 3600;

class Erro extends Exception
{
    public int $estado;
    public function __construct(int $estado, string $mensagem)
    {
        parent::__construct($mensagem);
        $this->estado = $estado;
    }
}

function bd(): PDO
{
    static $pdo = null;
    global $CONFIG;
    if ($pdo === null) {
        $dsn = "mysql:host={$CONFIG['servidor']};port={$CONFIG['porta']};dbname={$CONFIG['base_dados']};charset=utf8mb4";
        $pdo = new PDO($dsn, $CONFIG['utilizador'], $CONFIG['palavra_passe'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        // O MySQL usa a mesma hora que o PHP (hora de Portugal)
        $pdo->exec("SET time_zone = '" . date('P') . "'");
    }
    return $pdo;
}

// Atalhos para consultas com parâmetros
function consulta(string $sql, array $parametros = []): PDOStatement
{
    $q = bd()->prepare($sql);
    $q->execute($parametros);
    return $q;
}

function linha(string $sql, array $parametros = []): ?array
{
    $r = consulta($sql, $parametros)->fetch();
    return $r === false ? null : $r;
}

function valor(string $sql, array $parametros = [])
{
    return consulta($sql, $parametros)->fetchColumn();
}


/* ---------- 2. Utilitários ---------- */
function agora(): string
{
    return date('Y-m-d H:i:s');
}

// Data da base de dados → formato ISO que o JavaScript entende (com o fuso horário)
function para_api(?string $data): ?string
{
    return $data ? (new DateTime($data))->format(DATE_ATOM) : null;
}

function somar_dias(string $data, int $dias): string
{
    return (new DateTime($data))->modify("+$dias day")->format('Y-m-d H:i:s');
}

function responder(int $estado, array $dados): void
{
    http_response_code($estado);
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ler_json(int $limite = 20000): array
{
    $texto = file_get_contents('php://input') ?: '';
    if (strlen($texto) > $limite) throw new Erro(413, 'Pedido demasiado grande.');
    if ($texto === '') return [];
    $dados = json_decode($texto, true);
    if (!is_array($dados)) throw new Erro(400, 'Pedido inválido.');
    return $dados;
}

function texto($v, int $max): string
{
    return mb_substr(trim((string) ($v ?? '')), 0, $max);
}

function palavra_passe_valida(string $pp): bool
{
    return mb_strlen($pp) >= 8 && preg_match('/\d/', $pp) && preg_match('/\p{L}/u', $pp);
}

// Chama um procedimento da base de dados; os erros SIGNAL do MySQL viram mensagens para o utilizador
function chamar(string $sql, array $parametros = []): PDOStatement
{
    try {
        return consulta($sql, $parametros);
    } catch (PDOException $e) {
        if (($e->errorInfo[0] ?? '') === '45000') throw new Erro(400, $e->errorInfo[2]);
        throw $e;
    }
}

/* ---------- 3. Planos e pagamentos ---------- */
function planos(): array
{
    $lista = [];
    foreach (consulta('SELECT * FROM planos')->fetchAll() as $p) $lista[$p['id']] = $p;
    return $lista;
}

function codigo_ativo(string $codigo): ?array
{
    return linha('SELECT * FROM codigos WHERE codigo = ? AND ativo = TRUE', [$codigo]);
}

function subscricao_atual(int $uid): ?array
{
    return linha('SELECT s.*, p.tipo, p.nome AS plano_nome, p.preco_centimos, p.duracao_meses
                  FROM subscricoes s JOIN planos p ON p.id = s.plano_id
                  WHERE s.utilizador_id = ? ORDER BY s.id DESC LIMIT 1', [$uid]);
}

function ativa(?array $sub): bool
{
    return $sub !== null && $sub['fim'] > agora();
}

// Simula a renovação automática (uma vez por pedido): o procedimento cobra os períodos em atraso
function renovar_se_preciso(): void
{
    static $feito = false;
    if (!$feito) {
        consulta('CALL renovar_subscricoes()');   // procedimento da base de dados
        $feito = true;
    }
}

function descricao_pagamento(array $p): string
{
    return ($p['tipo'] === 'renovacao' ? 'Renovação · ' : '') . $p['plano_nome'] . ($p['codigo'] ? " (código {$p['codigo']})" : '');
}

// O plano no mesmo formato que o js/plano.js usa no navegador
function plano_json(int $uid): array
{
    renovar_se_preciso();
    $sub = subscricao_atual($uid);
    $pagamentos = consulta("SELECT pg.*, pl.nome AS plano_nome, CONCAT(f.serie, ' ', f.ano, '/', f.numero) AS fatura,
                                   (pg.tipo = 'nova' AND pg.estado = 'pago' AND pg.criado_em >= NOW() - INTERVAL 14 DAY) AS pode_reembolsar
                            FROM pagamentos pg JOIN planos pl ON pl.id = pg.plano_id LEFT JOIN faturas f ON f.pagamento_id = pg.id
                            WHERE pg.utilizador_id = ? ORDER BY pg.criado_em", [$uid])->fetchAll();
    $teste_usado = (bool) valor("SELECT 1 FROM subscricoes WHERE utilizador_id = ? AND plano_id = 'teste'", [$uid]);
    $codigos = consulta('SELECT codigo FROM subscricoes WHERE utilizador_id = ? AND codigo IS NOT NULL
                         UNION SELECT codigo FROM pagamentos WHERE utilizador_id = ? AND codigo IS NOT NULL', [$uid, $uid])->fetchAll(PDO::FETCH_COLUMN);
    $lista = array_map(fn($p) => [
        'data' => para_api($p['criado_em']), 'valor' => $p['valor_centimos'] / 100, 'descricao' => descricao_pagamento($p),
        'ref' => $p['referencia'], 'metodo' => $p['metodo'], 'estado' => $p['estado'], 'fatura' => $p['fatura'],
        'podeReembolsar' => (bool) $p['pode_reembolsar'],
    ], $pagamentos);
    if (!$sub) {
        return ['tipo' => null, 'ativo' => false, 'testeUsado' => $teste_usado, 'codigosUsados' => $codigos, 'pagamentos' => $lista];
    }
    return [
        'tipo' => $sub['tipo'], 'ciclo' => $sub['tipo'] === 'pago' ? $sub['plano_id'] : null,
        'nome' => $sub['plano_nome'], 'desde' => para_api($sub['inicio']), 'ate' => para_api($sub['fim']),
        'renovar' => (bool) $sub['renovacao_auto'], 'metodo' => $sub['metodo'], 'ativo' => ativa($sub),
        'testeUsado' => $teste_usado, 'codigosUsados' => $codigos, 'pagamentos' => $lista,
    ];
}

function utilizador_json(array $u): array
{
    return [
        'id' => (int) $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'papel' => $u['papel'],
        'criadoEm' => para_api($u['criado_em']), 'ultimoLogin' => para_api($u['ultimo_login']),
        'linguaPreferida' => $u['lingua_preferida'],
    ];
}

function resposta_eu(array $u): array
{
    return ['utilizador' => utilizador_json($u), 'plano' => plano_json((int) $u['id'])];
}


/* ---------- 4. Contas e segurança ---------- */
function iniciar_sessao_php(): void
{
    session_name('plusloin_sessao');
    session_set_cookie_params(['lifetime' => DURACAO_SESSAO, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    ini_set('session.gc_maxlifetime', (string) DURACAO_SESSAO);
    session_start();
}

function utilizador(bool $obrigatorio = true): ?array
{
    $u = isset($_SESSION['uid']) ? linha('SELECT * FROM utilizadores WHERE id = ?', [$_SESSION['uid']]) : null;
    if (!$u && $obrigatorio) throw new Erro(401, 'Tens de iniciar sessão.');
    return $u;
}

function entrar_como(int $uid): void
{
    session_regenerate_id(true);           // novo código de sessão (evita roubo de sessão)
    $_SESSION['uid'] = $uid;
    consulta('UPDATE utilizadores SET ultimo_login = ? WHERE id = ?', [agora(), $uid]);
}

function confirmar_palavra_passe(int $uid, string $pp): bool
{
    $hash = valor('SELECT palavra_passe_hash FROM credenciais WHERE utilizador_id = ?', [$uid]);
    return $hash && password_verify($pp, $hash);
}

function guardar_palavra_passe(int $uid, string $pp): void
{
    consulta('INSERT INTO credenciais (utilizador_id, palavra_passe_hash, alterada_em) VALUES (?, ?, ?)
              ON DUPLICATE KEY UPDATE palavra_passe_hash = VALUES(palavra_passe_hash), alterada_em = VALUES(alterada_em)',
        [$uid, password_hash($pp, PASSWORD_DEFAULT), agora()]);
}

function registar(array $d): array
{
    $nome = texto($d['nome'] ?? '', 80);
    $email = mb_strtolower(texto($d['email'] ?? '', 120));
    $pp = (string) ($d['palavra_passe'] ?? '');
    if (mb_strlen($nome) < 2) throw new Erro(400, 'Escreve o teu nome.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new Erro(400, 'Escreve um email válido.');
    if (!palavra_passe_valida($pp)) throw new Erro(400, 'A palavra-passe tem de ter pelo menos 8 caracteres, com letras e números.');
    if (empty($d['aceito'])) throw new Erro(400, 'Tens de aceitar a política de privacidade.');
    if (valor('SELECT 1 FROM utilizadores WHERE email = ?', [$email])) throw new Erro(409, 'Já existe uma conta com este email. Inicia sessão.');
    consulta('INSERT INTO utilizadores (nome, email, criado_em, privacidade_aceite) VALUES (?, ?, ?, ?)', [$nome, $email, agora(), agora()]);
    $uid = (int) bd()->lastInsertId();
    guardar_palavra_passe($uid, $pp);
    consulta('INSERT INTO inicios_sessao (utilizador_id, email, sucesso, ip, navegador) VALUES (?, ?, TRUE, ?, ?)',
        [$uid, $email, $_SERVER['REMOTE_ADDR'] ?? null, navegador()]);
    entrar_como($uid);
    return resposta_eu(utilizador());
}

function entrar(array $d): array
{
    $email = mb_strtolower(texto($d['email'] ?? '', 120));
    if ($email === '') throw new Erro(400, 'Escreve o email e a palavra-passe.');

    // Bloqueio: 5 palavras-passe erradas seguidas → esperar 15 minutos
    $falhas = consulta('SELECT criado_em FROM inicios_sessao
                        WHERE email = ? AND sucesso = FALSE AND criado_em > NOW() - INTERVAL 15 MINUTE
                          AND criado_em > COALESCE((SELECT MAX(criado_em) FROM inicios_sessao WHERE email = ? AND sucesso = TRUE), \'2000-01-01\')
                        ORDER BY criado_em DESC LIMIT 5', [$email, $email])->fetchAll(PDO::FETCH_COLUMN);
    if (count($falhas) >= 5) {
        $minutos = max(1, (int) ceil((strtotime(end($falhas)) + 15 * 60 - time()) / 60));
        throw new Erro(429, "Demasiadas tentativas erradas. Por segurança, espera $minutos " . ($minutos === 1 ? 'minuto' : 'minutos') . ' e tenta outra vez.');
    }

    $u = linha('SELECT * FROM utilizadores WHERE email = ?', [$email]);
    $certo = $u && confirmar_palavra_passe((int) $u['id'], (string) ($d['palavra_passe'] ?? ''));
    consulta('INSERT INTO inicios_sessao (utilizador_id, email, sucesso, ip, navegador) VALUES (?, ?, ?, ?, ?)',
        [$u ? $u['id'] : null, $email, $certo ? 1 : 0, $_SERVER['REMOTE_ADDR'] ?? null, navegador()]);
    // A mesma mensagem nos dois casos, para não revelar que emails têm conta
    if (!$certo) {
        $restam = 5 - (count($falhas) + 1);
        $aviso = match (true) {
            $restam === 0 => ' Por segurança, o início de sessão fica bloqueado durante 15 minutos.',
            $restam === 1 => ' Resta 1 tentativa.',
            $restam === 2 => ' Restam 2 tentativas.',
            default => '',
        };
        throw new Erro(401, 'Email ou palavra-passe errados.' . $aviso);
    }
    consulta('CALL limpar_dados_antigos()');
    entrar_como((int) $u['id']);
    return resposta_eu(utilizador());
}

// "Mozilla/5.0 (Windows NT 10.0…) … Chrome/131…" → "Chrome · Windows"
function navegador(): string
{
    $ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
    $nav = match (true) {
        str_contains($ua, 'Edg/') => 'Edge',
        str_contains($ua, 'OPR/') => 'Opera',
        str_contains($ua, 'Firefox/') => 'Firefox',
        str_contains($ua, 'Chrome/') => 'Chrome',
        str_contains($ua, 'Safari/') => 'Safari',
        default => 'Outro navegador',
    };
    $so = match (true) {
        str_contains($ua, 'Android') => 'Android',
        str_contains($ua, 'iPhone'), str_contains($ua, 'iPad') => 'iOS',
        str_contains($ua, 'Windows') => 'Windows',
        str_contains($ua, 'Mac OS') => 'macOS',
        str_contains($ua, 'Linux') => 'Linux',
        default => '?',
    };
    return "$nav · $so";
}

function sair(): array
{
    $_SESSION = [];
    session_destroy();
    setcookie('plusloin_sessao', '', ['expires' => time() - 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    return ['ok' => true];
}

function eu(): array
{
    $u = utilizador(false);
    return $u ? resposta_eu($u) : ['utilizador' => null, 'plano' => null];
}

function perfil(array $d): array
{
    $u = utilizador();
    $nome = texto($d['nome'] ?? $u['nome'], 80);
    $lingua = ($d['linguaPreferida'] ?? '') ?: null;
    if (mb_strlen($nome) < 2) throw new Erro(400, 'Escreve o teu nome.');
    if ($lingua !== null && !in_array($lingua, LINGUAS, true)) throw new Erro(400, 'Língua inválida.');
    consulta('UPDATE utilizadores SET nome = ?, lingua_preferida = ? WHERE id = ?', [$nome, $lingua, $u['id']]);
    return resposta_eu(utilizador());
}

function mudar_palavra_passe(array $d): array
{
    $u = utilizador();
    if (!confirmar_palavra_passe((int) $u['id'], (string) ($d['atual'] ?? ''))) throw new Erro(400, 'A palavra-passe atual está errada.');
    $nova = (string) ($d['nova'] ?? '');
    if (!palavra_passe_valida($nova)) throw new Erro(400, 'A nova palavra-passe tem de ter pelo menos 8 caracteres, com letras e números.');
    guardar_palavra_passe((int) $u['id'], $nova);
    session_regenerate_id(true);
    return ['ok' => true];
}


/* ---------- 5. Planos ---------- */
function checkout(array $d): array
{
    $u = utilizador();
    $codigo = strtoupper(texto($d['codigo'] ?? '', 20)) ?: null;
    $nif = preg_replace('/\D/', '', (string) ($d['nif'] ?? ''));
    if ($nif !== '' && !nif_valido($nif)) throw new Erro(400, 'O NIF não é válido.');

    // Toda a lógica (validar, calcular o preço, guardar subscrição + pagamento + fatura) está no procedimento
    chamar('CALL registar_pagamento(?, ?, ?, ?, ?, @ref, @valor, @desconto)',
        [$u['id'], (string) ($d['ciclo'] ?? ''), (string) ($d['metodo'] ?? ''), $codigo, $nif ?: null]);
    $r = linha('SELECT @ref AS ref, @valor AS valor, @desconto AS desconto');

    $resposta = resposta_eu($u);
    $resposta['pagamento'] = ['ref' => $r['ref'], 'valor' => $r['valor'] / 100, 'desconto' => $r['desconto'] / 100,
                              'data' => para_api(agora()), 'metodo' => $d['metodo']];
    return $resposta;
}

// NIF português: 9 algarismos e o último é um dígito de controlo
function nif_valido(string $nif): bool
{
    if (!preg_match('/^[1-35-9]\d{8}$/', $nif)) return false;
    $soma = 0;
    for ($i = 0; $i < 8; $i++) $soma += (int) $nif[$i] * (9 - $i);
    $controlo = 11 - $soma % 11;
    return (int) $nif[8] === ($controlo >= 10 ? 0 : $controlo);
}

function reembolso(array $d): array
{
    $u = utilizador();
    chamar('CALL reembolsar_pagamento(?, ?)', [texto($d['ref'] ?? '', 40), $u['id']]);
    return resposta_eu($u);
}

// Fatura de um pagamento (da própria pessoa, ou de qualquer pessoa se for administrador)
function fatura(): array
{
    $u = utilizador();
    $f = linha("SELECT f.*, pg.referencia, pg.metodo, pg.tipo, pg.desconto_centimos, pg.codigo, pg.utilizador_id, pg.estado AS estado_pagamento,
                       pg.reembolsado_em, pl.nome AS plano, u.email
                FROM faturas f JOIN pagamentos pg ON pg.id = f.pagamento_id JOIN planos pl ON pl.id = pg.plano_id
                JOIN utilizadores u ON u.id = pg.utilizador_id WHERE pg.referencia = ?", [texto($_GET['ref'] ?? '', 40)]);
    if (!$f || ((int) $f['utilizador_id'] !== (int) $u['id'] && $u['papel'] !== 'admin')) throw new Erro(404, 'Fatura não encontrada.');
    return [
        'numero' => "{$f['serie']} {$f['ano']}/{$f['numero']}", 'data' => para_api($f['emitida_em']),
        'cliente' => $f['nome_cliente'], 'email' => $f['email'], 'nif' => $f['nif'],
        'descricao' => ($f['tipo'] === 'renovacao' ? 'Renovação · ' : '') . $f['plano'],
        'referencia' => $f['referencia'], 'metodo' => $f['metodo'], 'codigo' => $f['codigo'],
        'desconto' => $f['desconto_centimos'] / 100, 'base' => $f['base_centimos'] / 100, 'iva' => $f['iva_centimos'] / 100,
        'total' => $f['total_centimos'] / 100, 'estado' => $f['estado'], 'reembolsadoEm' => para_api($f['reembolsado_em']),
    ];
}

// A minha atividade: últimos inícios de sessão e histórico (direito de acesso do RGPD)
function minha_atividade(): array
{
    $u = utilizador();
    return [
        'sessoes' => array_map(fn($r) => ['data' => para_api($r['criado_em']), 'sucesso' => (bool) $r['sucesso'], 'navegador' => $r['navegador']],
            consulta('SELECT criado_em, sucesso, navegador FROM inicios_sessao WHERE utilizador_id = ? ORDER BY criado_em DESC LIMIT 10', [$u['id']])->fetchAll()),
        'atividade' => array_map(fn($r) => ['data' => para_api($r['criado_em']), 'tipo' => $r['tipo'], 'descricao' => $r['descricao']],
            consulta('SELECT criado_em, tipo, descricao FROM registo_atividade WHERE utilizador_id = ? ORDER BY criado_em DESC, id DESC LIMIT 30', [$u['id']])->fetchAll()),
    ];
}

function dar_premium(int $uid, string $plano_id, int $dias, ?string $codigo = null): void
{
    consulta('INSERT INTO subscricoes (utilizador_id, plano_id, inicio, fim, codigo) VALUES (?, ?, ?, ?, ?)',
        [$uid, $plano_id, agora(), somar_dias(agora(), $dias), $codigo]);
}

function teste_gratis(): array
{
    $u = utilizador();
    if (valor("SELECT 1 FROM subscricoes WHERE utilizador_id = ? AND plano_id = 'teste'", [$u['id']])) throw new Erro(409, 'Já usaste o teste grátis.');
    if (ativa(subscricao_atual((int) $u['id']))) throw new Erro(409, 'A tua conta já é Premium.');
    dar_premium((int) $u['id'], 'teste', (int) planos()['teste']['duracao_dias']);
    return resposta_eu($u);
}

function usar_codigo(array $d): array
{
    $u = utilizador();
    $codigo = strtoupper(texto($d['codigo'] ?? '', 20));
    $c = codigo_ativo($codigo);
    if (!$c) throw new Erro(400, 'Código inválido.');
    if ($c['tipo'] === 'desconto') return ['tipo' => 'desconto', 'pct' => (int) $c['percentagem']];
    if (valor('SELECT 1 FROM subscricoes WHERE utilizador_id = ? AND codigo = ?', [$u['id'], $codigo])) throw new Erro(409, 'Já usaste este código.');
    if (ativa(subscricao_atual((int) $u['id']))) throw new Erro(409, 'A tua conta já é Premium. Guarda o código para mais tarde.');
    dar_premium((int) $u['id'], 'oferta', (int) $c['dias_oferta'], $codigo);
    return resposta_eu($u);
}

function renovacao(array $d): array
{
    $u = utilizador();
    $sub = subscricao_atual((int) $u['id']);
    if (!$sub || $sub['tipo'] !== 'pago') throw new Erro(400, 'Não tens nenhuma subscrição paga.');
    $renovar = !empty($d['renovar']);
    consulta('UPDATE subscricoes SET renovacao_auto = ?, cancelada_em = ? WHERE id = ?', [$renovar ? 1 : 0, $renovar ? null : agora(), $sub['id']]);
    return resposta_eu($u);
}

// Demonstração: volta já ao plano gratuito
function terminar(): array
{
    $u = utilizador();
    $sub = subscricao_atual((int) $u['id']);
    if ($sub) consulta('UPDATE subscricoes SET fim = ?, renovacao_auto = FALSE, cancelada_em = ? WHERE id = ?', [agora(), agora(), $sub['id']]);
    return resposta_eu($u);
}


/* ---------- 6. Progresso: sincronizar o navegador com a base de dados ---------- */
// O site guarda o progresso no navegador (localStorage). Com sessão iniciada, js/api.js envia
// cada alteração para aqui e, noutro computador, vai buscá-la. Fica a versão mais recente.
const CHAVES_NAO_SINCRONIZADAS = ['plusloin-tema', 'plusloin-lingua', 'plusloin-plano', 'plusloin-modo-servidor'];

function progresso_obter(): array
{
    $u = utilizador();
    $dados = [];
    foreach (consulta('SELECT chave, valor, atualizado_ms FROM progresso_dados WHERE utilizador_id = ?', [$u['id']])->fetchAll() as $r) {
        $dados[$r['chave']] = ['valor' => $r['valor'], 'ms' => (int) $r['atualizado_ms']];
    }
    return ['dados' => (object) $dados];
}

function progresso_guardar(array $d): array
{
    $u = utilizador();
    $uid = (int) $u['id'];
    $itens = $d['itens'] ?? [];
    if (!is_array($itens) || count($itens) > 300) throw new Erro(400, 'Pedido inválido.');
    $guardados = 0;
    foreach ($itens as $item) {
        $chave = (string) ($item['chave'] ?? '');
        $ms = (int) ($item['ms'] ?? 0);
        if (!preg_match('/^plusloin-[a-z0-9-]{1,70}$/', $chave) || in_array($chave, CHAVES_NAO_SINCRONIZADAS, true) || $ms <= 0) continue;
        if (!array_key_exists('valor', $item) || $item['valor'] === null) {
            // Apagado no navegador: apaga também aqui (se não houver uma versão mais recente)
            consulta('DELETE FROM progresso_dados WHERE utilizador_id = ? AND chave = ? AND atualizado_ms <= ?', [$uid, $chave, $ms]);
            continue;
        }
        $valor = (string) $item['valor'];
        if (strlen($valor) > 200000) continue;
        // Só substitui se o que chegou for mais recente do que o que já está guardado
        consulta('INSERT INTO progresso_dados (utilizador_id, chave, valor, atualizado_ms) VALUES (?, ?, ?, ?)
                  ON DUPLICATE KEY UPDATE valor = IF(VALUES(atualizado_ms) >= atualizado_ms, VALUES(valor), valor),
                                          atualizado_ms = GREATEST(atualizado_ms, VALUES(atualizado_ms))', [$uid, $chave, $valor, $ms]);
        if (preg_match('/^plusloin-progresso-(ingles|frances|espanhol|alemao|italiano)$/', $chave, $m)) resumir_progresso($uid, $m[1], $valor);
        $guardados++;
    }
    return ['ok' => true, 'guardados' => $guardados];
}

// Copia os números principais do progresso para a tabela "progresso" (para consultas e para o painel)
function resumir_progresso(int $uid, string $lingua, string $json): void
{
    $p = json_decode($json, true);
    if (!is_array($p)) return;
    $niveis = ['B1', 'B2', 'C1', 'C2'];
    $nivel = in_array($p['desbloqueado'] ?? null, $niveis, true) ? $p['desbloqueado'] : null;
    $concluidos = implode(',', array_values(array_intersect($niveis, (array) ($p['concluidos'] ?? []))));
    consulta('INSERT INTO progresso (utilizador_id, lingua, xp, nivel_atual, niveis_concluidos, respondidas, certas, dias_seguidos)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE xp = VALUES(xp), nivel_atual = VALUES(nivel_atual), niveis_concluidos = VALUES(niveis_concluidos),
                                      respondidas = VALUES(respondidas), certas = VALUES(certas), dias_seguidos = VALUES(dias_seguidos)',
        [$uid, $lingua, max(0, (int) ($p['xp'] ?? 0)), $nivel, $concluidos,
         max(0, (int) ($p['totais']['respondidas'] ?? 0)), max(0, (int) ($p['totais']['certas'] ?? 0)), max(0, (int) ($p['dias']['seguidos'] ?? 0))]);
}


/* ---------- 7. RGPD: os teus dados ---------- */
function exportar(): void
{
    $u = utilizador();
    $id = [$u['id']];
    $dados = [
        'exportado_em' => para_api(agora()),
        'conta' => utilizador_json($u) + ['privacidadeAceite' => para_api($u['privacidade_aceite'])],
        'subscricoes' => consulta('SELECT p.nome AS plano, s.inicio, s.fim, s.renovacao_auto, s.metodo, s.codigo, s.cancelada_em
                                   FROM subscricoes s JOIN planos p ON p.id = s.plano_id WHERE s.utilizador_id = ?', $id)->fetchAll(),
        'pagamentos' => consulta('SELECT referencia, plano_id AS plano, tipo, valor_centimos, desconto_centimos, metodo, codigo, estado, criado_em, reembolsado_em
                                  FROM pagamentos WHERE utilizador_id = ?', $id)->fetchAll(),
        'faturas' => consulta("SELECT CONCAT(f.serie, ' ', f.ano, '/', f.numero) AS numero, f.nif, f.total_centimos, f.estado, f.emitida_em
                               FROM faturas f JOIN pagamentos pg ON pg.id = f.pagamento_id WHERE pg.utilizador_id = ?", $id)->fetchAll(),
        'progresso' => consulta('SELECT lingua, xp, nivel_atual, niveis_concluidos, respondidas, certas, dias_seguidos, atualizado_em
                                 FROM progresso WHERE utilizador_id = ?', $id)->fetchAll(),
        'inicios_sessao' => consulta('SELECT criado_em, sucesso, ip, navegador FROM inicios_sessao WHERE utilizador_id = ?', $id)->fetchAll(),
        'atividade' => consulta('SELECT criado_em, tipo, descricao FROM registo_atividade WHERE utilizador_id = ?', $id)->fetchAll(),
    ];
    header('Content-Disposition: attachment; filename="plus-loin-os-meus-dados.json"');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

function apagar_conta(array $d): array
{
    $u = utilizador();
    if (!confirmar_palavra_passe((int) $u['id'], (string) ($d['palavra_passe'] ?? ''))) throw new Erro(400, 'A palavra-passe está errada.');
    consulta('DELETE FROM utilizadores WHERE id = ?', [$u['id']]);   // apaga também credenciais, planos e pagamentos (ON DELETE CASCADE)
    return sair();
}


/* ---------- 8. Administração ---------- */
function exigir_admin(): array
{
    $u = utilizador();
    if ($u['papel'] !== 'admin') throw new Erro(403, 'Esta página é só para administradores.');
    return $u;
}

function admin(): array
{
    exigir_admin();
    renovar_se_preciso();

    // Só os dados necessários para gerir o serviço: nada da tabela credenciais
    $utilizadores = [];
    foreach (consulta('SELECT * FROM utilizadores ORDER BY id')->fetchAll() as $r) {
        $sub = subscricao_atual((int) $r['id']);
        $ativo = ativa($sub);
        $utilizadores[] = [
            'id' => (int) $r['id'], 'nome' => $r['nome'], 'email' => $r['email'], 'papel' => $r['papel'],
            'lingua' => $r['lingua_preferida'], 'criadoEm' => para_api($r['criado_em']), 'ultimoLogin' => para_api($r['ultimo_login']),
            'privacidadeAceite' => para_api($r['privacidade_aceite']),
            'plano' => $ativo ? $sub['plano_nome'] : 'Gratuito', 'planoId' => $ativo ? $sub['plano_id'] : 'gratuito',
            'premium' => $ativo, 'planoAte' => $ativo ? para_api($sub['fim']) : null,
            'renova' => $ativo && $sub['renovacao_auto'],
            'totalPago' => (int) valor("SELECT COALESCE(SUM(valor_centimos), 0) FROM pagamentos WHERE utilizador_id = ? AND estado = 'pago'", [$r['id']]) / 100,
            'xp' => (int) valor('SELECT COALESCE(SUM(xp), 0) FROM progresso WHERE utilizador_id = ?', [$r['id']]),
        ];
    }
    $subscricoes = array_map(fn($s) => [
        'id' => (int) $s['id'], 'utilizadorId' => (int) $s['utilizador_id'], 'plano' => $s['plano_nome'],
        'inicio' => para_api($s['inicio']), 'fim' => para_api($s['fim']), 'ativa' => $s['fim'] > agora(),
        'renova' => (bool) $s['renovacao_auto'], 'metodo' => $s['metodo'], 'codigo' => $s['codigo'], 'canceladaEm' => para_api($s['cancelada_em']),
    ], consulta('SELECT s.*, p.nome AS plano_nome FROM subscricoes s JOIN planos p ON p.id = s.plano_id ORDER BY s.id DESC')->fetchAll());
    $pagamentos = array_map(fn($p) => [
        'ref' => $p['referencia'], 'data' => para_api($p['criado_em']), 'utilizadorId' => (int) $p['utilizador_id'],
        'utilizador' => $p['nome'], 'email' => $p['email'], 'plano' => $p['plano_nome'], 'tipo' => $p['tipo'],
        'valor' => $p['valor_centimos'] / 100, 'desconto' => $p['desconto_centimos'] / 100,
        'metodo' => $p['metodo'], 'codigo' => $p['codigo'], 'estado' => $p['estado'],
        'fatura' => $p['fatura'], 'reembolsadoEm' => para_api($p['reembolsado_em']),
    ], consulta("SELECT pg.*, u.nome, u.email, pl.nome AS plano_nome, CONCAT(f.serie, ' ', f.ano, '/', f.numero) AS fatura
                 FROM pagamentos pg JOIN utilizadores u ON u.id = pg.utilizador_id JOIN planos pl ON pl.id = pg.plano_id
                 LEFT JOIN faturas f ON f.pagamento_id = pg.id
                 ORDER BY pg.criado_em DESC, pg.id DESC")->fetchAll());
    $por_mes = array_map(fn($r) => ['mes' => $r['mes'], 'valor' => $r['total'] / 100, 'n' => (int) $r['n'], 'novas' => (int) $r['novas'], 'renovacoes' => (int) $r['renovacoes']],
        consulta("SELECT DATE_FORMAT(criado_em, '%Y-%m') AS mes, SUM(valor_centimos) AS total, COUNT(*) AS n,
                         SUM(tipo = 'nova') AS novas, SUM(tipo = 'renovacao') AS renovacoes
                  FROM pagamentos WHERE estado = 'pago' GROUP BY mes ORDER BY mes")->fetchAll());
    $por_plano = array_map(fn($r) => ['plano' => $r['nome'], 'n' => (int) $r['n']],
        consulta('SELECT p.nome, COUNT(*) AS n FROM subscricoes s JOIN planos p ON p.id = s.plano_id
                  WHERE s.fim > NOW() AND s.id IN (SELECT MAX(id) FROM subscricoes GROUP BY utilizador_id)
                  GROUP BY p.nome ORDER BY n DESC')->fetchAll());
    $por_metodo = array_map(fn($r) => ['metodo' => $r['metodo'], 'n' => (int) $r['n'], 'valor' => $r['total'] / 100],
        consulta("SELECT metodo, COUNT(*) AS n, SUM(valor_centimos) AS total FROM pagamentos WHERE estado = 'pago' GROUP BY metodo ORDER BY n DESC")->fetchAll());
    // Receita mensal recorrente: quanto entra por mês com as subscrições que renovam
    $mrr = (float) valor("SELECT COALESCE(SUM(p.preco_centimos / p.duracao_meses), 0) FROM subscricoes s JOIN planos p ON p.id = s.plano_id
                          WHERE p.tipo = 'pago' AND s.renovacao_auto = TRUE AND s.fim > NOW()") / 100;
    $receita = array_sum(array_map(fn($p) => $p['estado'] === 'pago' ? $p['valor'] : 0, $pagamentos));
    $progresso = array_map(fn($r) => [
        'utilizadorId' => (int) $r['utilizador_id'], 'lingua' => $r['lingua'], 'xp' => (int) $r['xp'], 'nivel' => $r['nivel_atual'],
        'concluidos' => $r['niveis_concluidos'] === '' ? [] : explode(',', $r['niveis_concluidos']),
        'respondidas' => (int) $r['respondidas'], 'certas' => (int) $r['certas'], 'dias' => (int) $r['dias_seguidos'], 'atualizado' => para_api($r['atualizado_em']),
    ], consulta('SELECT * FROM progresso ORDER BY xp DESC')->fetchAll());
    $atividade = array_map(fn($r) => [
        'data' => para_api($r['criado_em']), 'utilizadorId' => $r['utilizador_id'] === null ? null : (int) $r['utilizador_id'],
        'utilizador' => $r['nome'] ?? ('(conta apagada nº ' . $r['utilizador_id'] . ')'), 'tipo' => $r['tipo'], 'descricao' => $r['descricao'],
    ], consulta('SELECT a.*, u.nome FROM registo_atividade a LEFT JOIN utilizadores u ON u.id = a.utilizador_id
                 ORDER BY a.criado_em DESC, a.id DESC LIMIT 400')->fetchAll());
    $sessoes = array_map(fn($r) => [
        'data' => para_api($r['criado_em']), 'utilizadorId' => $r['utilizador_id'] === null ? null : (int) $r['utilizador_id'],
        'email' => $r['email'], 'sucesso' => (bool) $r['sucesso'], 'navegador' => $r['navegador'],
    ], consulta('SELECT * FROM inicios_sessao ORDER BY criado_em DESC LIMIT 300')->fetchAll());
    $limite = date('Y-m-d H:i:s', strtotime('-30 days'));

    return [
        'resumo' => [
            'utilizadores' => count($utilizadores),
            'premium' => count(array_filter($utilizadores, fn($x) => $x['premium'])),
            'receita' => round($receita, 2),
            'pagamentos' => count($pagamentos),
            'mrr' => round($mrr, 2),
            'novos30dias' => (int) valor('SELECT COUNT(*) FROM utilizadores WHERE criado_em > ?', [$limite]),
            'reembolsos' => count(array_filter($pagamentos, fn($p) => $p['estado'] === 'reembolsado')),
            'xp' => array_sum(array_column($progresso, 'xp')),
            'falhasLogin24h' => (int) valor('SELECT COUNT(*) FROM inicios_sessao WHERE sucesso = FALSE AND criado_em > NOW() - INTERVAL 1 DAY'),
        ],
        'porMes' => $por_mes, 'porPlano' => $por_plano, 'porMetodo' => $por_metodo,
        'utilizadores' => $utilizadores, 'subscricoes' => $subscricoes, 'pagamentos' => $pagamentos,
        'progresso' => $progresso, 'atividade' => $atividade, 'sessoes' => $sessoes,
        'esquema' => esquema(),
    ];
}

// Estrutura da base de dados (tabelas, colunas, ligações e vistas), lida do próprio MySQL
function esquema(): array
{
    global $CONFIG;
    $bd = $CONFIG['base_dados'];
    $ligacoes = [];
    foreach (consulta('SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
                       WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL', [$bd])->fetchAll() as $f) {
        $ligacoes[$f['TABLE_NAME'] . '.' . $f['COLUMN_NAME']] = $f['REFERENCED_TABLE_NAME'] . '.' . $f['REFERENCED_COLUMN_NAME'];
    }
    $tabelas = [];
    foreach (consulta("SELECT TABLE_NAME, TABLE_COMMENT, ENGINE FROM information_schema.TABLES
                       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME", [$bd])->fetchAll() as $t) {
        $nome = $t['TABLE_NAME'];
        $colunas = array_map(fn($c) => [
            'nome' => $c['COLUMN_NAME'], 'tipo' => $c['COLUMN_TYPE'], 'pk' => $c['COLUMN_KEY'] === 'PRI',
            'obrigatoria' => $c['IS_NULLABLE'] === 'NO', 'liga' => $ligacoes[$nome . '.' . $c['COLUMN_NAME']] ?? null,
        ], consulta('SELECT COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY, IS_NULLABLE FROM information_schema.COLUMNS
                     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [$bd, $nome])->fetchAll());
        $tabelas[] = ['nome' => $nome, 'descricao' => $t['TABLE_COMMENT'], 'motor' => $t['ENGINE'], 'colunas' => $colunas,
                      'linhas' => (int) valor("SELECT COUNT(*) FROM `$nome`")];
    }
    $vistas = consulta("SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME", [$bd])->fetchAll(PDO::FETCH_COLUMN);
    $triggers = array_map(fn($r) => ['nome' => $r['TRIGGER_NAME'], 'tabela' => $r['EVENT_OBJECT_TABLE'], 'quando' => $r['ACTION_TIMING'] . ' ' . $r['EVENT_MANIPULATION']],
        consulta('SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE, ACTION_TIMING, EVENT_MANIPULATION FROM information_schema.TRIGGERS
                  WHERE TRIGGER_SCHEMA = ? ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME', [$bd])->fetchAll());
    $rotinas = array_map(fn($r) => ['nome' => $r['ROUTINE_NAME'], 'tipo' => $r['ROUTINE_TYPE'], 'descricao' => $r['ROUTINE_COMMENT']],
        consulta('SELECT ROUTINE_NAME, ROUTINE_TYPE, ROUTINE_COMMENT FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ? ORDER BY ROUTINE_TYPE, ROUTINE_NAME', [$bd])->fetchAll());
    return ['tabelas' => $tabelas, 'vistas' => $vistas, 'triggers' => $triggers, 'rotinas' => $rotinas,
            'versao' => valor('SELECT VERSION()'), 'baseDados' => $bd];
}

function admin_reembolso(array $d): array
{
    exigir_admin();
    chamar('CALL reembolsar_pagamento(?, NULL)', [texto($d['ref'] ?? '', 40)]);
    return ['ok' => true];
}

// Um administrador pode dar ou tirar o papel de administrador a outra conta
function mudar_papel(array $d): array
{
    $eu = exigir_admin();
    $papel = $d['papel'] ?? '';
    $alvo = filter_var($d['id'] ?? null, FILTER_VALIDATE_INT);
    if (!in_array($papel, ['aluno', 'admin'], true)) throw new Erro(400, 'Tipo de conta inválido.');
    if (!$alvo) throw new Erro(400, 'Utilizador inválido.');
    if ($alvo === (int) $eu['id']) throw new Erro(400, 'Não podes mudar o tipo da tua própria conta.');
    if (!valor('SELECT 1 FROM utilizadores WHERE id = ?', [$alvo])) throw new Erro(404, 'Esse utilizador não existe.');
    consulta('UPDATE utilizadores SET papel = ? WHERE id = ?', [$papel, $alvo]);
    return ['ok' => true];
}


/* ---------- 9. Encaminhar o pedido ---------- */
$ROTAS = [
    'POST registar'       => fn($d) => registar($d),
    'POST entrar'         => fn($d) => entrar($d),
    'POST sair'           => fn($d) => sair(),
    'GET eu'              => fn($d) => eu(),
    'POST perfil'         => fn($d) => perfil($d),
    'POST palavra-passe'  => fn($d) => mudar_palavra_passe($d),
    'POST checkout'       => fn($d) => checkout($d),
    'POST teste-gratis'   => fn($d) => teste_gratis(),
    'POST codigo'         => fn($d) => usar_codigo($d),
    'POST renovacao'      => fn($d) => renovacao($d),
    'POST terminar'       => fn($d) => terminar(),
    'GET exportar'        => fn($d) => exportar(),
    'POST apagar-conta'   => fn($d) => apagar_conta($d),
    'POST reembolso'      => fn($d) => reembolso($d),
    'GET fatura'          => fn($d) => fatura(),
    'GET minha-atividade' => fn($d) => minha_atividade(),
    'GET progresso'       => fn($d) => progresso_obter(),
    'POST progresso'      => fn($d) => progresso_guardar($d),
    'GET admin'           => fn($d) => admin(),
    'POST admin/reembolso' => fn($d) => admin_reembolso($d),
    'POST admin/papel'    => fn($d) => mudar_papel($d),
];

$rota = trim($_SERVER['PATH_INFO'] ?? ($_GET['rota'] ?? ''), '/');
$chave = $_SERVER['REQUEST_METHOD'] . ' ' . $rota;

if (!isset($ROTAS[$chave])) responder(404, ['erro' => 'Endereço da API desconhecido.']);

try {
    bd();
} catch (PDOException $e) {
    // O MySQL está desligado ou a base de dados ainda não foi criada
    $semBase = str_contains($e->getMessage(), 'Unknown database');
    responder(503, [
        'erro' => $semBase ? 'A base de dados "plusloin" ainda não existe. Abre instalar.php.' : 'Não foi possível ligar ao MySQL. Confirma que está ligado no XAMPP.',
        'codigo' => $semBase ? 'sem_base_dados' : 'mysql_desligado',
    ]);
}

iniciar_sessao_php();

try {
    $dados = $_SERVER['REQUEST_METHOD'] === 'POST' ? ler_json($rota === 'progresso' ? 3000000 : 20000) : [];
    responder(200, $ROTAS[$chave]($dados));
} catch (Erro $e) {
    if (bd()->inTransaction()) bd()->rollBack();
    responder($e->estado, ['erro' => $e->getMessage()]);
} catch (Throwable $e) {
    if (bd()->inTransaction()) bd()->rollBack();
    error_log('Plus Loin: ' . $e->getMessage());
    responder(500, ['erro' => 'Erro no servidor.']);
}
