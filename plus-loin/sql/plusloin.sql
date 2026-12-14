-- =========================================================
--  PLUS LOIN — Base de dados MySQL / MariaDB (XAMPP) · versão 3
--  ---------------------------------------------------------
--  Como usar (escolhe uma):
--   a) Abre http://localhost/plus-loin/instalar.php  (faz tudo sozinho)
--   b) phpMyAdmin → separador "Importar" → escolhe este ficheiro
--      (e depois, se quiseres, o dados_exemplo.sql)
--  Pode ser corrido outra vez: não apaga dados, só acrescenta o que falta.
--
--  TABELAS (10)
--    planos             catálogo dos planos e preços
--    codigos            códigos de desconto e de oferta
--    utilizadores       as contas (só dados de perfil)
--    credenciais        palavra-passe (hash bcrypt), à parte do perfil
--    subscricoes        que plano cada pessoa teve e quando
--    pagamentos         os pagamentos (simulados) e reembolsos
--    faturas            uma fatura por pagamento (criada por um trigger)
--    progresso          resumo do progresso por língua (XP, nível…)
--    progresso_dados    cópia do progresso do navegador (sincronização)
--    inicios_sessao     tentativas de início de sessão (segurança)
--    registo_atividade  histórico de tudo o que acontece (preenchido por triggers)
--
--  PROGRAMAÇÃO NA BASE DE DADOS
--    1 função      euros()
--    4 procedimentos registar_pagamento, renovar_subscricoes,
--                    reembolsar_pagamento, limpar_dados_antigos
--    9 triggers    preenchem o registo_atividade e criam as faturas
--
--  VISTAS (9) — começam por "v_" e estão prontas a ler
--
--  Datas: hora de Portugal.  Dinheiro: em cêntimos (números inteiros).
-- =========================================================

CREATE DATABASE IF NOT EXISTS plusloin
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE plusloin;


-- =========================================================
--  1. TABELAS
-- =========================================================

-- ---------- Catálogo ----------
CREATE TABLE IF NOT EXISTS planos (
    id               VARCHAR(10)  NOT NULL,                       -- 'mensal', 'anual', 'teste', 'oferta'
    nome             VARCHAR(40)  NOT NULL,
    tipo             ENUM('pago', 'teste', 'oferta') NOT NULL,
    preco_centimos   INT UNSIGNED NOT NULL DEFAULT 0,
    duracao_meses    TINYINT UNSIGNED NULL,                       -- planos pagos
    duracao_dias     SMALLINT UNSIGNED NULL,                      -- teste e oferta
    descricao        VARCHAR(120) NULL,
    PRIMARY KEY (id)
) ENGINE = InnoDB COMMENT = 'Catálogo dos planos e preços';

CREATE TABLE IF NOT EXISTS codigos (
    codigo           VARCHAR(20)  NOT NULL,
    tipo             ENUM('desconto', 'oferta') NOT NULL,
    percentagem      TINYINT UNSIGNED NULL,                       -- códigos de desconto (1 a 100)
    dias_oferta      SMALLINT UNSIGNED NULL,                      -- códigos de oferta
    descricao        VARCHAR(120) NOT NULL,
    ativo            BOOLEAN      NOT NULL DEFAULT TRUE,
    PRIMARY KEY (codigo),
    CONSTRAINT chk_codigo_pct CHECK (percentagem IS NULL OR percentagem BETWEEN 1 AND 100)
) ENGINE = InnoDB COMMENT = 'Códigos de desconto e de oferta';


-- ---------- Contas ----------
CREATE TABLE IF NOT EXISTS utilizadores (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nome               VARCHAR(80)  NOT NULL,
    email              VARCHAR(120) NOT NULL,
    papel              ENUM('aluno', 'admin') NOT NULL DEFAULT 'aluno',
    lingua_preferida   ENUM('ingles', 'frances', 'espanhol', 'alemao', 'italiano') NULL,
    criado_em          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ultimo_login       DATETIME     NULL,
    privacidade_aceite DATETIME     NOT NULL,                     -- quando aceitou a política de privacidade (RGPD)
    PRIMARY KEY (id),
    UNIQUE KEY uq_utilizadores_email (email)
) ENGINE = InnoDB COMMENT = 'As contas (só dados de perfil)';

-- A palavra-passe fica numa tabela à parte: quem consulta os perfis não vê nada de segurança
CREATE TABLE IF NOT EXISTS credenciais (
    utilizador_id      INT UNSIGNED NOT NULL,
    palavra_passe_hash VARCHAR(255) NOT NULL,                     -- password_hash() do PHP (bcrypt, já inclui o sal)
    alterada_em        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (utilizador_id),
    CONSTRAINT fk_credenciais_utilizador FOREIGN KEY (utilizador_id)
        REFERENCES utilizadores (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = 'Palavras-passe protegidas (hash) — nunca mostradas';

CREATE TABLE IF NOT EXISTS inicios_sessao (
    id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    utilizador_id      INT UNSIGNED NULL,                         -- NULL quando o email não tem conta
    email              VARCHAR(120) NOT NULL,                     -- o email que foi escrito
    sucesso            BOOLEAN      NOT NULL,
    ip                 VARCHAR(45)  NULL,
    navegador          VARCHAR(60)  NULL,                         -- ex.: "Chrome · Windows"
    criado_em          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_inicios_email_data (email, criado_em),
    KEY idx_inicios_utilizador (utilizador_id, criado_em),
    CONSTRAINT fk_inicios_utilizador FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = 'Tentativas de início de sessão (guardadas 90 dias)';


-- ---------- Planos, pagamentos e faturas ----------
CREATE TABLE IF NOT EXISTS subscricoes (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    utilizador_id      INT UNSIGNED NOT NULL,
    plano_id           VARCHAR(10)  NOT NULL,
    inicio             DATETIME     NOT NULL,
    fim                DATETIME     NOT NULL,
    renovacao_auto     BOOLEAN      NOT NULL DEFAULT FALSE,
    metodo             ENUM('MB WAY', 'Cartão', 'Multibanco', 'PayPal') NULL,
    codigo             VARCHAR(20)  NULL,
    cancelada_em       DATETIME     NULL,
    PRIMARY KEY (id),
    KEY idx_subscricoes_utilizador (utilizador_id, id),
    CONSTRAINT fk_subscricoes_utilizador FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id) ON DELETE CASCADE,
    CONSTRAINT fk_subscricoes_plano      FOREIGN KEY (plano_id)      REFERENCES planos (id),
    CONSTRAINT fk_subscricoes_codigo     FOREIGN KEY (codigo)        REFERENCES codigos (codigo)
) ENGINE = InnoDB COMMENT = 'Que plano cada pessoa teve e quando';

CREATE TABLE IF NOT EXISTS pagamentos (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    referencia         VARCHAR(40)  NOT NULL,
    utilizador_id      INT UNSIGNED NOT NULL,
    subscricao_id      INT UNSIGNED NULL,
    plano_id           VARCHAR(10)  NOT NULL,
    tipo               ENUM('nova', 'renovacao') NOT NULL DEFAULT 'nova',
    valor_centimos     INT UNSIGNED NOT NULL,
    desconto_centimos  INT UNSIGNED NOT NULL DEFAULT 0,
    metodo             ENUM('MB WAY', 'Cartão', 'Multibanco', 'PayPal') NOT NULL,
    codigo             VARCHAR(20)  NULL,
    estado             ENUM('pago', 'reembolsado') NOT NULL DEFAULT 'pago',
    criado_em          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reembolsado_em     DATETIME     NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_pagamentos_referencia (referencia),
    KEY idx_pagamentos_utilizador (utilizador_id),
    KEY idx_pagamentos_data (criado_em),
    CONSTRAINT fk_pagamentos_utilizador FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id) ON DELETE CASCADE,
    CONSTRAINT fk_pagamentos_subscricao FOREIGN KEY (subscricao_id) REFERENCES subscricoes (id) ON DELETE SET NULL,
    CONSTRAINT fk_pagamentos_plano      FOREIGN KEY (plano_id)      REFERENCES planos (id),
    CONSTRAINT fk_pagamentos_codigo     FOREIGN KEY (codigo)        REFERENCES codigos (codigo)
) ENGINE = InnoDB COMMENT = 'Pagamentos simulados e reembolsos';

-- Bases de dados da versão 2: acrescenta o que mudou
ALTER TABLE pagamentos MODIFY referencia VARCHAR(40) NOT NULL;
ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS reembolsado_em DATETIME NULL AFTER criado_em;

CREATE TABLE IF NOT EXISTS faturas (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    pagamento_id       INT UNSIGNED NOT NULL,
    serie              CHAR(2)      NOT NULL DEFAULT 'FT',
    ano                SMALLINT UNSIGNED NOT NULL,
    numero             INT UNSIGNED NOT NULL,                     -- 1, 2, 3… em cada ano
    nome_cliente       VARCHAR(80)  NOT NULL,
    nif                CHAR(9)      NULL,                         -- opcional
    base_centimos      INT UNSIGNED NOT NULL,                     -- valor sem IVA
    iva_centimos       INT UNSIGNED NOT NULL,                     -- IVA a 23%
    total_centimos     INT UNSIGNED NOT NULL,
    estado             ENUM('emitida', 'anulada') NOT NULL DEFAULT 'emitida',
    emitida_em         DATETIME     NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_faturas_pagamento (pagamento_id),
    UNIQUE KEY uq_faturas_numero (serie, ano, numero),
    CONSTRAINT fk_faturas_pagamento FOREIGN KEY (pagamento_id) REFERENCES pagamentos (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = 'Faturas (de demonstração), uma por pagamento';


-- ---------- Progresso nos estudos ----------
CREATE TABLE IF NOT EXISTS progresso (
    utilizador_id      INT UNSIGNED NOT NULL,
    lingua             ENUM('ingles', 'frances', 'espanhol', 'alemao', 'italiano') NOT NULL,
    xp                 INT UNSIGNED NOT NULL DEFAULT 0,
    nivel_atual        ENUM('B1', 'B2', 'C1', 'C2') NULL,
    niveis_concluidos  SET('B1', 'B2', 'C1', 'C2') NOT NULL DEFAULT '',
    respondidas        INT UNSIGNED NOT NULL DEFAULT 0,
    certas             INT UNSIGNED NOT NULL DEFAULT 0,
    dias_seguidos      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    atualizado_em      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (utilizador_id, lingua),
    CONSTRAINT fk_progresso_utilizador FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = 'Resumo do progresso de cada pessoa em cada língua';

CREATE TABLE IF NOT EXISTS progresso_dados (
    utilizador_id      INT UNSIGNED NOT NULL,
    chave              VARCHAR(80)  NOT NULL,                     -- ex.: plusloin-progresso-ingles
    valor              MEDIUMTEXT   NOT NULL,                     -- o que o navegador tinha guardado (JSON)
    atualizado_ms      BIGINT UNSIGNED NOT NULL,                  -- quando mudou (para saber qual é o mais recente)
    PRIMARY KEY (utilizador_id, chave),
    CONSTRAINT fk_progresso_dados_utilizador FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = 'Cópia do progresso do navegador, para continuar noutro computador';


-- ---------- Histórico ----------
-- Sem chave estrangeira de propósito: o histórico fica mesmo quando a conta é apagada,
-- mas só com o número da conta (os dados pessoais são apagados).
CREATE TABLE IF NOT EXISTS registo_atividade (
    id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    utilizador_id      INT UNSIGNED NULL,
    tipo               VARCHAR(30)  NOT NULL,
    descricao          VARCHAR(255) NOT NULL,
    criado_em          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_atividade_utilizador (utilizador_id, criado_em),
    KEY idx_atividade_tipo (tipo, criado_em)
) ENGINE = InnoDB COMMENT = 'Histórico de atividade (preenchido automaticamente por triggers)';


-- =========================================================
--  2. DADOS DO CATÁLOGO
-- =========================================================
INSERT IGNORE INTO planos (id, nome, tipo, preco_centimos, duracao_meses, duracao_dias, descricao) VALUES
    ('mensal', 'Premium mensal',    'pago',   1999,  1,    NULL, 'Tudo ilimitado, pago todos os meses'),
    ('anual',  'Premium anual',     'pago',   14999, 12,   NULL, 'Tudo ilimitado, pago uma vez por ano (−37%)'),
    ('teste',  'Teste grátis',      'teste',  0,     NULL, 7,    '7 dias de Premium, uma vez por conta'),
    ('oferta', 'Premium oferecido', 'oferta', 0,     NULL, 30,   'Premium oferecido com um código');

INSERT IGNORE INTO codigos (codigo, tipo, percentagem, dias_oferta, descricao) VALUES
    ('ESTUDANTE',  'desconto', 20,   NULL, '20% de desconto para estudantes'),
    ('PLUSLOIN10', 'desconto', 10,   NULL, '10% de desconto'),
    ('CIDADELA',   'oferta',   NULL, 30,   '30 dias de Premium oferecidos pela Escola Cidadela');


-- =========================================================
--  3. FUNÇÃO E PROCEDIMENTOS
--  (o DELIMITER muda o fim de comando de ; para $$, porque
--   o código lá dentro também tem ;)
-- =========================================================
DELIMITER $$

-- 1234 → "12,34 €"
DROP FUNCTION IF EXISTS euros $$
CREATE FUNCTION euros(centimos BIGINT) RETURNS VARCHAR(30)
    DETERMINISTIC NO SQL
    COMMENT 'Converte cêntimos em texto com euros (ex.: 1999 → 19,99 €)'
BEGIN
    RETURN CONCAT(FORMAT(COALESCE(centimos, 0) / 100, 2, 'pt_PT'), ' €');
END $$


-- Assinar o Premium: valida tudo, calcula o preço e guarda a subscrição + o pagamento
-- (a fatura é criada pelo trigger trg_pagamentos_ai)
DROP PROCEDURE IF EXISTS registar_pagamento $$
CREATE PROCEDURE registar_pagamento(
    IN  p_utilizador   INT UNSIGNED,
    IN  p_plano        VARCHAR(10),
    IN  p_metodo       VARCHAR(20),
    IN  p_codigo       VARCHAR(20),
    IN  p_nif          CHAR(9),
    OUT p_referencia   VARCHAR(40),
    OUT p_valor        INT,
    OUT p_desconto     INT
)
    COMMENT 'Regista uma subscrição paga, o pagamento e a fatura'
BEGIN
    DECLARE v_preco INT;
    DECLARE v_meses INT;
    DECLARE v_pct INT DEFAULT 0;
    DECLARE v_tipo_codigo VARCHAR(10);
    DECLARE v_subscricao INT UNSIGNED;
    DECLARE v_pagamento INT UNSIGNED;

    -- Se alguma coisa correr mal, desfaz tudo
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT preco_centimos, duracao_meses INTO v_preco, v_meses
    FROM planos WHERE id = p_plano AND tipo = 'pago';
    IF v_preco IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Plano inválido.';
    END IF;

    IF p_metodo NOT IN ('MB WAY', 'Cartão', 'Multibanco', 'PayPal') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forma de pagamento inválida.';
    END IF;

    IF EXISTS (SELECT 1 FROM subscricoes s JOIN planos p ON p.id = s.plano_id
               WHERE s.utilizador_id = p_utilizador AND p.tipo = 'pago' AND s.fim > NOW()) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Já tens uma subscrição Premium ativa.';
    END IF;

    IF p_codigo IS NOT NULL AND p_codigo <> '' THEN
        SELECT tipo, percentagem INTO v_tipo_codigo, v_pct
        FROM codigos WHERE codigo = p_codigo AND ativo = TRUE;
        IF v_tipo_codigo IS NULL OR v_tipo_codigo <> 'desconto' THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Código de desconto inválido.';
        END IF;
    ELSE
        SET p_codigo = NULL;
    END IF;

    SET p_valor = ROUND(v_preco * (100 - v_pct) / 100);
    SET p_desconto = v_preco - p_valor;

    START TRANSACTION;
        INSERT INTO subscricoes (utilizador_id, plano_id, inicio, fim, renovacao_auto, metodo, codigo)
        VALUES (p_utilizador, p_plano, NOW(), NOW() + INTERVAL v_meses MONTH, TRUE, p_metodo, p_codigo);
        SET v_subscricao = LAST_INSERT_ID();

        INSERT INTO pagamentos (referencia, utilizador_id, subscricao_id, plano_id, tipo, valor_centimos, desconto_centimos, metodo, codigo, criado_em)
        VALUES (UUID(), p_utilizador, v_subscricao, p_plano, 'nova', p_valor, p_desconto, p_metodo, p_codigo, NOW());
        SET v_pagamento = LAST_INSERT_ID();

        -- Referência bonita a partir do número do pagamento: PL-2026-000042
        SET p_referencia = CONCAT('PL-', YEAR(NOW()), '-', LPAD(v_pagamento, 6, '0'));
        UPDATE pagamentos SET referencia = p_referencia WHERE id = v_pagamento;
        UPDATE faturas SET nif = NULLIF(p_nif, '') WHERE pagamento_id = v_pagamento;
    COMMIT;
END $$


-- Renovação automática: cobra outro período a todas as subscrições que acabaram e têm a renovação ligada
DROP PROCEDURE IF EXISTS renovar_subscricoes $$
CREATE PROCEDURE renovar_subscricoes()
    COMMENT 'Cobra as renovações automáticas que estão em atraso'
BEGIN
    -- Repete enquanto houver subscrições em atraso (ex.: um mensal parado há 3 meses → 3 renovações)
    WHILE EXISTS (SELECT 1 FROM subscricoes s JOIN planos p ON p.id = s.plano_id
                  WHERE p.tipo = 'pago' AND s.renovacao_auto = TRUE AND s.fim <= NOW()) DO

        INSERT INTO pagamentos (referencia, utilizador_id, subscricao_id, plano_id, tipo, valor_centimos, metodo, criado_em)
        SELECT UUID(), s.utilizador_id, s.id, s.plano_id, 'renovacao', p.preco_centimos, COALESCE(s.metodo, 'MB WAY'), s.fim
        FROM subscricoes s JOIN planos p ON p.id = s.plano_id
        WHERE p.tipo = 'pago' AND s.renovacao_auto = TRUE AND s.fim <= NOW();

        UPDATE subscricoes s JOIN planos p ON p.id = s.plano_id
        SET s.fim = s.fim + INTERVAL p.duracao_meses MONTH
        WHERE p.tipo = 'pago' AND s.renovacao_auto = TRUE AND s.fim <= NOW();
    END WHILE;

    UPDATE pagamentos SET referencia = CONCAT('PL-', YEAR(criado_em), '-', LPAD(id, 6, '0'))
    WHERE CHAR_LENGTH(referencia) = 36;
END $$


-- Reembolso: pelo administrador (p_utilizador = NULL) ou pela própria pessoa até 14 dias depois da compra
DROP PROCEDURE IF EXISTS reembolsar_pagamento $$
CREATE PROCEDURE reembolsar_pagamento(IN p_referencia VARCHAR(40), IN p_utilizador INT UNSIGNED)
    COMMENT 'Reembolsa um pagamento, termina o plano e anula a fatura'
BEGIN
    DECLARE v_id INT UNSIGNED;
    DECLARE v_dono INT UNSIGNED;
    DECLARE v_estado VARCHAR(12);
    DECLARE v_tipo VARCHAR(10);
    DECLARE v_data DATETIME;
    DECLARE v_subscricao INT UNSIGNED;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT id, utilizador_id, estado, tipo, criado_em, subscricao_id
    INTO v_id, v_dono, v_estado, v_tipo, v_data, v_subscricao
    FROM pagamentos WHERE referencia = p_referencia;

    IF v_id IS NULL OR (p_utilizador IS NOT NULL AND v_dono <> p_utilizador) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pagamento não encontrado.';
    END IF;
    IF v_estado <> 'pago' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Este pagamento já foi reembolsado.';
    END IF;
    IF p_utilizador IS NOT NULL AND (v_tipo <> 'nova' OR v_data < NOW() - INTERVAL 14 DAY) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Só podes pedir o reembolso nos 14 dias a seguir à compra.';
    END IF;

    START TRANSACTION;
        UPDATE pagamentos SET estado = 'reembolsado', reembolsado_em = NOW() WHERE id = v_id;
        UPDATE faturas SET estado = 'anulada' WHERE pagamento_id = v_id;
        UPDATE subscricoes
        SET fim = LEAST(fim, NOW()), renovacao_auto = FALSE, cancelada_em = COALESCE(cancelada_em, NOW())
        WHERE id = v_subscricao;
    COMMIT;
END $$


-- RGPD: não guardar dados de segurança mais tempo do que o necessário
DROP PROCEDURE IF EXISTS limpar_dados_antigos $$
CREATE PROCEDURE limpar_dados_antigos()
    COMMENT 'Apaga os inícios de sessão com mais de 90 dias'
BEGIN
    DELETE FROM inicios_sessao WHERE criado_em < NOW() - INTERVAL 90 DAY;
END $$


-- =========================================================
--  4. TRIGGERS (correm sozinhos quando os dados mudam)
-- =========================================================

DROP TRIGGER IF EXISTS trg_utilizadores_ai $$
CREATE TRIGGER trg_utilizadores_ai AFTER INSERT ON utilizadores FOR EACH ROW
BEGIN
    INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
    VALUES (NEW.id, 'conta_criada', 'Conta criada');
END $$

DROP TRIGGER IF EXISTS trg_utilizadores_au $$
CREATE TRIGGER trg_utilizadores_au AFTER UPDATE ON utilizadores FOR EACH ROW
BEGIN
    IF OLD.papel <> NEW.papel THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.id, 'papel', CONCAT('Tipo de conta: ', OLD.papel, ' → ', NEW.papel));
    END IF;
    IF OLD.nome <> NEW.nome OR NOT (OLD.lingua_preferida <=> NEW.lingua_preferida) THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.id, 'perfil', 'Perfil atualizado');
    END IF;
END $$

DROP TRIGGER IF EXISTS trg_utilizadores_ad $$
CREATE TRIGGER trg_utilizadores_ad AFTER DELETE ON utilizadores FOR EACH ROW
BEGIN
    INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
    VALUES (OLD.id, 'conta_apagada', 'Conta apagada pela própria pessoa (dados pessoais removidos)');
END $$

DROP TRIGGER IF EXISTS trg_credenciais_au $$
CREATE TRIGGER trg_credenciais_au AFTER UPDATE ON credenciais FOR EACH ROW
BEGIN
    IF OLD.palavra_passe_hash <> NEW.palavra_passe_hash THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, 'palavra_passe', 'Palavra-passe alterada');
    END IF;
END $$

DROP TRIGGER IF EXISTS trg_subscricoes_ai $$
CREATE TRIGGER trg_subscricoes_ai AFTER INSERT ON subscricoes FOR EACH ROW
BEGIN
    INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
    VALUES (NEW.utilizador_id, 'plano_iniciado',
            CONCAT('Início do plano ', (SELECT nome FROM planos WHERE id = NEW.plano_id),
                   IF(NEW.codigo IS NULL, '', CONCAT(' (código ', NEW.codigo, ')'))));
END $$

DROP TRIGGER IF EXISTS trg_subscricoes_au $$
CREATE TRIGGER trg_subscricoes_au AFTER UPDATE ON subscricoes FOR EACH ROW
BEGIN
    IF OLD.renovacao_auto = TRUE AND NEW.renovacao_auto = FALSE AND NEW.fim > NOW() THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, 'renovacao_cancelada', CONCAT('Renovação automática cancelada (o plano termina a ', DATE_FORMAT(NEW.fim, '%d/%m/%Y'), ')'));
    ELSEIF OLD.renovacao_auto = FALSE AND NEW.renovacao_auto = TRUE THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, 'renovacao_retomada', 'Renovação automática retomada');
    END IF;
    IF OLD.fim > NOW() AND NEW.fim <= NOW() THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, 'plano_terminado', CONCAT('Fim do plano ', (SELECT nome FROM planos WHERE id = NEW.plano_id)));
    END IF;
END $$

-- Cada pagamento cria a sua fatura (numeração seguida em cada ano) e fica no histórico
DROP TRIGGER IF EXISTS trg_pagamentos_ai $$
CREATE TRIGGER trg_pagamentos_ai AFTER INSERT ON pagamentos FOR EACH ROW
BEGIN
    DECLARE v_base INT;
    DECLARE v_numero INT;
    DECLARE v_nome VARCHAR(80);

    SET v_base = ROUND(NEW.valor_centimos / 1.23);
    SELECT COALESCE(MAX(numero), 0) + 1 INTO v_numero FROM faturas WHERE serie = 'FT' AND ano = YEAR(NEW.criado_em);
    SELECT nome INTO v_nome FROM utilizadores WHERE id = NEW.utilizador_id;

    INSERT INTO faturas (pagamento_id, serie, ano, numero, nome_cliente, base_centimos, iva_centimos, total_centimos, emitida_em)
    VALUES (NEW.id, 'FT', YEAR(NEW.criado_em), v_numero, v_nome, v_base, NEW.valor_centimos - v_base, NEW.valor_centimos, NEW.criado_em);

    INSERT INTO registo_atividade (utilizador_id, tipo, descricao, criado_em)
    VALUES (NEW.utilizador_id, IF(NEW.tipo = 'renovacao', 'renovacao', 'pagamento'),
            CONCAT(IF(NEW.tipo = 'renovacao', 'Renovação', 'Pagamento'), ' de ', euros(NEW.valor_centimos),
                   ' · ', (SELECT nome FROM planos WHERE id = NEW.plano_id), ' · ', NEW.metodo),
            NEW.criado_em);
END $$

DROP TRIGGER IF EXISTS trg_pagamentos_au $$
CREATE TRIGGER trg_pagamentos_au AFTER UPDATE ON pagamentos FOR EACH ROW
BEGIN
    IF OLD.estado = 'pago' AND NEW.estado = 'reembolsado' THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, 'reembolso', CONCAT('Reembolso de ', euros(NEW.valor_centimos), ' (', NEW.referencia, ')'));
    END IF;
END $$

DROP TRIGGER IF EXISTS trg_inicios_sessao_ai $$
CREATE TRIGGER trg_inicios_sessao_ai AFTER INSERT ON inicios_sessao FOR EACH ROW
BEGIN
    IF NEW.utilizador_id IS NOT NULL THEN
        INSERT INTO registo_atividade (utilizador_id, tipo, descricao)
        VALUES (NEW.utilizador_id, IF(NEW.sucesso, 'login', 'login_falhado'),
                CONCAT(IF(NEW.sucesso, 'Início de sessão', 'Palavra-passe errada'), ' · ', COALESCE(NEW.navegador, 'navegador desconhecido')));
    END IF;
END $$

DELIMITER ;


-- Bases de dados antigas: cria as faturas que faltam aos pagamentos feitos antes desta versão
INSERT INTO faturas (pagamento_id, serie, ano, numero, nome_cliente, base_centimos, iva_centimos, total_centimos, estado, emitida_em)
SELECT pg.id, 'FT', YEAR(pg.criado_em),
       COALESCE((SELECT MAX(f2.numero) FROM faturas f2 WHERE f2.serie = 'FT' AND f2.ano = YEAR(pg.criado_em)), 0)
         + ROW_NUMBER() OVER (PARTITION BY YEAR(pg.criado_em) ORDER BY pg.criado_em, pg.id),
       u.nome, ROUND(pg.valor_centimos / 1.23), pg.valor_centimos - ROUND(pg.valor_centimos / 1.23), pg.valor_centimos,
       IF(pg.estado = 'pago', 'emitida', 'anulada'), pg.criado_em
FROM pagamentos pg
JOIN utilizadores u ON u.id = pg.utilizador_id
WHERE NOT EXISTS (SELECT 1 FROM faturas f WHERE f.pagamento_id = pg.id);


-- =========================================================
--  5. VISTAS — para ler a base de dados sem fazer contas
-- =========================================================
CREATE OR REPLACE VIEW v_utilizadores AS
SELECT
    u.id                                                          AS `Nº`,
    u.nome                                                        AS `Nome`,
    u.email                                                       AS `Email`,
    IF(u.papel = 'admin', 'Administrador', 'Aluno')               AS `Tipo de conta`,
    COALESCE((SELECT p.nome FROM subscricoes s JOIN planos p ON p.id = s.plano_id
              WHERE s.utilizador_id = u.id AND s.fim > NOW()
              ORDER BY s.id DESC LIMIT 1), 'Gratuito')            AS `Plano atual`,
    (SELECT DATE_FORMAT(s.fim, '%d/%m/%Y') FROM subscricoes s
     WHERE s.utilizador_id = u.id AND s.fim > NOW()
     ORDER BY s.id DESC LIMIT 1)                                  AS `Válido até`,
    euros((SELECT SUM(valor_centimos) FROM pagamentos
           WHERE utilizador_id = u.id AND estado = 'pago'))       AS `Total pago`,
    COALESCE((SELECT SUM(xp) FROM progresso WHERE utilizador_id = u.id), 0) AS `XP total`,
    DATE_FORMAT(u.criado_em, '%d/%m/%Y')                          AS `Registo`,
    DATE_FORMAT(u.ultimo_login, '%d/%m/%Y %H:%i')                 AS `Último login`
FROM utilizadores u
ORDER BY u.id;

CREATE OR REPLACE VIEW v_pagamentos AS
SELECT
    DATE_FORMAT(pg.criado_em, '%d/%m/%Y %H:%i')                   AS `Data`,
    pg.referencia                                                 AS `Referência`,
    CONCAT(f.serie, ' ', f.ano, '/', f.numero)                    AS `Fatura`,
    u.nome                                                        AS `Cliente`,
    pl.nome                                                       AS `Plano`,
    IF(pg.tipo = 'renovacao', 'Renovação', 'Nova subscrição')     AS `Tipo`,
    pg.metodo                                                     AS `Método`,
    COALESCE(pg.codigo, '—')                                      AS `Código`,
    euros(pg.desconto_centimos)                                   AS `Desconto`,
    euros(pg.valor_centimos)                                      AS `Valor`,
    IF(pg.estado = 'pago', 'Pago', CONCAT('Reembolsado a ', DATE_FORMAT(pg.reembolsado_em, '%d/%m/%Y'))) AS `Estado`
FROM pagamentos pg
JOIN utilizadores u   ON u.id = pg.utilizador_id
JOIN planos pl        ON pl.id = pg.plano_id
LEFT JOIN faturas f   ON f.pagamento_id = pg.id
ORDER BY pg.criado_em DESC;

CREATE OR REPLACE VIEW v_faturas AS
SELECT
    CONCAT(f.serie, ' ', f.ano, '/', f.numero)                    AS `Fatura`,
    DATE_FORMAT(f.emitida_em, '%d/%m/%Y')                         AS `Data`,
    f.nome_cliente                                                AS `Cliente`,
    COALESCE(f.nif, '—')                                          AS `NIF`,
    euros(f.base_centimos)                                        AS `Sem IVA`,
    euros(f.iva_centimos)                                         AS `IVA (23%)`,
    euros(f.total_centimos)                                       AS `Total`,
    IF(f.estado = 'emitida', 'Emitida', 'Anulada (reembolso)')    AS `Estado`,
    pg.referencia                                                 AS `Pagamento`
FROM faturas f
JOIN pagamentos pg ON pg.id = f.pagamento_id
ORDER BY f.ano DESC, f.numero DESC;

CREATE OR REPLACE VIEW v_subscricoes AS
SELECT
    s.id                                                          AS `Nº`,
    u.nome                                                        AS `Cliente`,
    p.nome                                                        AS `Plano`,
    DATE_FORMAT(s.inicio, '%d/%m/%Y')                             AS `Início`,
    DATE_FORMAT(s.fim, '%d/%m/%Y')                                AS `Fim`,
    IF(s.fim > NOW(), 'Ativa', 'Terminada')                       AS `Estado`,
    IF(s.renovacao_auto, 'Sim', 'Não')                            AS `Renova`,
    COALESCE(s.metodo, '—')                                       AS `Método`,
    COALESCE(s.codigo, '—')                                       AS `Código`
FROM subscricoes s
JOIN utilizadores u ON u.id = s.utilizador_id
JOIN planos p       ON p.id = s.plano_id
ORDER BY s.id DESC;

CREATE OR REPLACE VIEW v_progresso AS
SELECT
    u.nome                                                        AS `Aluno`,
    CASE pr.lingua WHEN 'ingles' THEN 'Inglês' WHEN 'frances' THEN 'Francês' WHEN 'espanhol' THEN 'Espanhol'
                   WHEN 'alemao' THEN 'Alemão' ELSE 'Italiano' END AS `Língua`,
    COALESCE(pr.nivel_atual, '—')                                 AS `Nível atual`,
    IF(pr.niveis_concluidos = '', '—', REPLACE(pr.niveis_concluidos, ',', ', ')) AS `Níveis concluídos`,
    pr.xp                                                         AS `XP`,
    pr.respondidas                                                AS `Respostas`,
    IF(pr.respondidas = 0, '—', CONCAT(ROUND(pr.certas / pr.respondidas * 100), '%')) AS `Acerto`,
    pr.dias_seguidos                                              AS `Dias seguidos`,
    DATE_FORMAT(pr.atualizado_em, '%d/%m/%Y %H:%i')               AS `Atualizado`
FROM progresso pr
JOIN utilizadores u ON u.id = pr.utilizador_id
ORDER BY pr.xp DESC;

CREATE OR REPLACE VIEW v_atividade AS
SELECT
    DATE_FORMAT(a.criado_em, '%d/%m/%Y %H:%i')                    AS `Data`,
    COALESCE(u.nome, CONCAT('(conta apagada nº ', a.utilizador_id, ')')) AS `Utilizador`,
    a.tipo                                                        AS `Tipo`,
    a.descricao                                                   AS `Descrição`
FROM registo_atividade a
LEFT JOIN utilizadores u ON u.id = a.utilizador_id
ORDER BY a.criado_em DESC, a.id DESC;

CREATE OR REPLACE VIEW v_inicios_sessao AS
SELECT
    DATE_FORMAT(i.criado_em, '%d/%m/%Y %H:%i')                    AS `Data`,
    COALESCE(u.nome, '(sem conta)')                               AS `Utilizador`,
    i.email                                                       AS `Email escrito`,
    IF(i.sucesso, 'Sim', 'Não')                                   AS `Conseguiu entrar`,
    COALESCE(i.navegador, '—')                                    AS `Navegador`,
    COALESCE(i.ip, '—')                                           AS `IP`
FROM inicios_sessao i
LEFT JOIN utilizadores u ON u.id = i.utilizador_id
ORDER BY i.criado_em DESC;

CREATE OR REPLACE VIEW v_receita_por_mes AS
SELECT
    DATE_FORMAT(criado_em, '%Y-%m')                               AS `Mês`,
    COUNT(*)                                                      AS `Pagamentos`,
    SUM(tipo = 'nova')                                            AS `Novas subscrições`,
    SUM(tipo = 'renovacao')                                       AS `Renovações`,
    SUM(estado = 'reembolsado')                                   AS `Reembolsos`,
    euros(SUM(IF(estado = 'pago', valor_centimos, 0)))            AS `Receita`
FROM pagamentos
GROUP BY DATE_FORMAT(criado_em, '%Y-%m')
ORDER BY 1;

CREATE OR REPLACE VIEW v_resumo AS
SELECT
    (SELECT COUNT(*) FROM utilizadores)                           AS `Utilizadores`,
    (SELECT COUNT(DISTINCT utilizador_id) FROM subscricoes WHERE fim > NOW()) AS `Premium ativos`,
    (SELECT COUNT(*) FROM pagamentos WHERE estado = 'pago')       AS `Pagamentos`,
    (SELECT COUNT(*) FROM pagamentos WHERE estado = 'reembolsado') AS `Reembolsos`,
    euros((SELECT SUM(valor_centimos) FROM pagamentos WHERE estado = 'pago')) AS `Receita total`,
    (SELECT COUNT(*) FROM faturas WHERE estado = 'emitida')       AS `Faturas emitidas`,
    COALESCE((SELECT SUM(xp) FROM progresso), 0)                  AS `XP de todos os alunos`;
