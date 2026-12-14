-- =========================================================
--  PLUS LOIN — Dados de exemplo (contas fictícias)
--  Importar DEPOIS do plusloin.sql.
--  Palavra-passe de todas as contas: Exemplo123
--  A Ana é administradora.
-- =========================================================
USE plusloin;

INSERT IGNORE INTO utilizadores (id, nome, email, papel, lingua_preferida, criado_em, ultimo_login, privacidade_aceite) VALUES
    (1, 'Ana Exemplo',      'ana@exemplo.pt',      'admin', 'ingles',   NOW() - INTERVAL 200 DAY, NOW() - INTERVAL 2 HOUR,  NOW() - INTERVAL 200 DAY),
    (2, 'Bruno Exemplo',    'bruno@exemplo.pt',    'aluno', 'frances',  NOW() - INTERVAL 95 DAY,  NOW() - INTERVAL 31 DAY,  NOW() - INTERVAL 95 DAY),
    (3, 'Carla Exemplo',    'carla@exemplo.pt',    'aluno', 'espanhol', NOW() - INTERVAL 40 DAY,  NOW() - INTERVAL 13 DAY,  NOW() - INTERVAL 40 DAY),
    (4, 'Duarte Exemplo',   'duarte@exemplo.pt',   'aluno', 'alemao',   NOW() - INTERVAL 20 DAY,  NOW() - INTERVAL 6 DAY,   NOW() - INTERVAL 20 DAY),
    (5, 'Eva Exemplo',      'eva@exemplo.pt',      'aluno', 'italiano', NOW() - INTERVAL 10 DAY,  NOW() - INTERVAL 3 DAY,   NOW() - INTERVAL 10 DAY),
    (6, 'Filipe Exemplo',   'filipe@exemplo.pt',   'aluno', 'ingles',   NOW() - INTERVAL 3 DAY,   NOW() - INTERVAL 1 DAY,   NOW() - INTERVAL 3 DAY),
    (7, 'Gabriela Exemplo', 'gabriela@exemplo.pt', 'aluno', 'frances',  NOW() - INTERVAL 150 DAY, NOW() - INTERVAL 50 DAY,  NOW() - INTERVAL 150 DAY);

INSERT IGNORE INTO credenciais (utilizador_id, palavra_passe_hash)
SELECT id, '$2y$10$BqCn40zu9v94e6DXuEmzVOGIfzuFwcPrtbntU2TuKu7BtygBFlP5O' FROM utilizadores WHERE id BETWEEN 1 AND 7;

INSERT IGNORE INTO subscricoes (id, utilizador_id, plano_id, inicio, fim, renovacao_auto, metodo, codigo, cancelada_em) VALUES
    (1, 1, 'anual',  NOW() - INTERVAL 200 DAY, NOW() - INTERVAL 200 DAY + INTERVAL 12 MONTH, TRUE,  'Cartão',     NULL,         NULL),
    (2, 2, 'mensal', NOW() - INTERVAL 95 DAY,  NOW() - INTERVAL 95 DAY + INTERVAL 1 MONTH,   TRUE,  'MB WAY',     NULL,         NULL),
    (3, 3, 'anual',  NOW() - INTERVAL 40 DAY,  NOW() - INTERVAL 40 DAY + INTERVAL 12 MONTH,  TRUE,  'PayPal',     'ESTUDANTE',  NULL),
    (4, 5, 'mensal', NOW() - INTERVAL 10 DAY,  NOW() - INTERVAL 10 DAY + INTERVAL 1 MONTH,   TRUE,  'Multibanco', 'PLUSLOIN10', NULL),
    (5, 6, 'teste',  NOW() - INTERVAL 3 DAY,   NOW() - INTERVAL 3 DAY + INTERVAL 7 DAY,      FALSE, NULL,         NULL,         NULL),
    (6, 7, 'mensal', NOW() - INTERVAL 150 DAY, NOW() - INTERVAL 150 DAY + INTERVAL 1 MONTH,  FALSE, 'Cartão',     NULL,         NOW() - INTERVAL 130 DAY);

-- O primeiro pagamento de cada subscrição paga (as faturas são criadas pelo trigger)
INSERT IGNORE INTO pagamentos (id, referencia, utilizador_id, subscricao_id, plano_id, tipo, valor_centimos, desconto_centimos, metodo, codigo, criado_em) VALUES
    (1, 'PL-2026-000001', 1, 1, 'anual',  'nova', 14999, 0,    'Cartão',     NULL,         NOW() - INTERVAL 200 DAY),
    (2, 'PL-2026-000002', 7, 6, 'mensal', 'nova', 1999,  0,    'Cartão',     NULL,         NOW() - INTERVAL 150 DAY),
    (3, 'PL-2026-000003', 2, 2, 'mensal', 'nova', 1999,  0,    'MB WAY',     NULL,         NOW() - INTERVAL 95 DAY),
    (4, 'PL-2026-000004', 3, 3, 'anual',  'nova', 11999, 3000, 'PayPal',     'ESTUDANTE',  NOW() - INTERVAL 40 DAY),
    (5, 'PL-2026-000005', 5, 4, 'mensal', 'nova', 1799,  200,  'Multibanco', 'PLUSLOIN10', NOW() - INTERVAL 10 DAY);

-- Progresso nos estudos
INSERT IGNORE INTO progresso (utilizador_id, lingua, xp, nivel_atual, niveis_concluidos, respondidas, certas, dias_seguidos) VALUES
    (1, 'ingles',   2480, 'C2', 'B1,B2,C1', 640, 571, 12),
    (1, 'frances',   320, 'B1', '',          90,  66,  2),
    (2, 'frances',   910, 'B2', 'B1',       260, 201,  4),
    (3, 'espanhol', 1340, 'C1', 'B1,B2',    380, 322,  9),
    (4, 'alemao',    150, 'B1', '',          45,  29,  1),
    (5, 'italiano',  560, 'B2', 'B1',       150, 121,  5),
    (6, 'ingles',     90, 'B1', '',          30,  24,  1);

-- Inícios de sessão
INSERT INTO inicios_sessao (utilizador_id, email, sucesso, ip, navegador, criado_em)
SELECT * FROM (
    SELECT 1 AS u, 'ana@exemplo.pt' AS e, TRUE AS s, '127.0.0.1' AS ip, 'Chrome · Windows' AS n, NOW() - INTERVAL 2 HOUR AS d UNION ALL
    SELECT 4, 'duarte@exemplo.pt', FALSE, '127.0.0.1', 'Edge · Windows', NOW() - INTERVAL 6 DAY - INTERVAL 5 MINUTE UNION ALL
    SELECT 4, 'duarte@exemplo.pt', TRUE,  '127.0.0.1', 'Edge · Windows', NOW() - INTERVAL 6 DAY UNION ALL
    SELECT 6, 'filipe@exemplo.pt', TRUE,  '127.0.0.1', 'Firefox · Android', NOW() - INTERVAL 1 DAY
) AS exemplos
WHERE NOT EXISTS (SELECT 1 FROM inicios_sessao);

-- Acerta as datas do histórico (os triggers usam a hora atual) e junta o cancelamento da Gabriela
UPDATE registo_atividade a JOIN utilizadores u ON u.id = a.utilizador_id
SET a.criado_em = u.criado_em
WHERE a.tipo IN ('conta_criada', 'plano_iniciado') AND a.criado_em > u.criado_em AND u.id BETWEEN 1 AND 7;

UPDATE registo_atividade a JOIN inicios_sessao i ON i.utilizador_id = a.utilizador_id
SET a.criado_em = i.criado_em
WHERE a.tipo IN ('login', 'login_falhado') AND a.criado_em > i.criado_em + INTERVAL 1 MINUTE
  AND ((a.tipo = 'login') = i.sucesso);

INSERT INTO registo_atividade (utilizador_id, tipo, descricao, criado_em)
SELECT 7, 'renovacao_cancelada', 'Renovação automática cancelada', NOW() - INTERVAL 130 DAY
WHERE NOT EXISTS (SELECT 1 FROM registo_atividade WHERE utilizador_id = 7 AND tipo = 'renovacao_cancelada');

-- Cobra já as renovações em atraso (ex.: o Bruno tem o plano mensal há mais de 3 meses)
CALL renovar_subscricoes();
