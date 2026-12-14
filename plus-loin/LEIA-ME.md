# Plus Loin — Aprende línguas do B1 ao C2

**Trabalho final de Diogo Miranda · Escola Cidadela**

Site de aprendizagem de línguas (inglês, francês, espanhol, alemão e italiano)
para quem já tem o nível A2 e quer chegar ao C1/C2.

---

## Como abrir o site

### ⭐ Com contas e base de dados: XAMPP (recomendado)
O XAMPP traz o **Apache** (servidor web), o **PHP** e o **MySQL** (base de dados).
1. Copia a pasta `plus-loin` para **`C:\xampp\htdocs`**. Tem de ficar `C:\xampp\htdocs\plus-loin\index.html`.
2. Abre o **XAMPP Control Panel** e carrega em **Start** no **Apache** e no **MySQL**.
3. **Só na primeira vez:** abre **http://localhost/plus-loin/instalar.php** e carrega em **Criar a base de dados**. Deixa a opção das contas de exemplo marcada.
4. Abre o site em **http://localhost/plus-loin/**.

> Contas de exemplo: `ana@exemplo.pt` (administradora), `bruno@exemplo.pt`… todas com a palavra-passe `Exemplo123`.
> Para veres as tabelas por dentro: **http://localhost/phpmyadmin** → base de dados `plusloin`.

**Alternativa ao passo 3:** no phpMyAdmin, separador **Importar**, importa `sql/plusloin.sql` e depois `sql/dados_exemplo.sql`.

**Se o MySQL do XAMPP tiver palavra-passe**, altera-a em `api/config.php`.

As formas abaixo também funcionam, mas **sem contas**: o plano fica guardado só no navegador.

### Forma 1 — no navegador (mais simples)
1. Extrai o ficheiro `plus-loin.zip` (botão direito → **Extrair tudo**).
2. Abre a pasta `plus-loin`.
3. Faz **duplo clique** em `index.html`.

### Forma 2 — no VS Code com o Live Server (recomendado para editar)
1. No VS Code: **File → Open Folder…** e escolhe a pasta `plus-loin`
   (a pasta que tem o `index.html` **diretamente** lá dentro).
2. Se aparecer *"Do you trust the authors?"*, clica em **Yes, I trust the authors**.
3. Instala a extensão **Live Server** (de Ritwick Dey).
4. Botão direito em `index.html` → **Open with Live Server**.

### Aparece "Forbidden. File does not reside within a trusted folder"?
Esse erro vem da pré-visualização interna do VS Code, não do site.
- Fecha esse separador e usa a **Forma 1** ou a **Forma 2**.
- Confirma que abriste a pasta certa em **File → Open Folder**
  (e não uma pasta antiga como `plus-loin (1)`).
- Se o VS Code mostrar **"Restricted Mode"** em baixo, clica nele e escolhe **Trust**.

**Dica:** usa o **Chrome** ou o **Edge**. São os navegadores onde a pronúncia (🔊)
e o progresso guardado funcionam melhor.

---

## Estrutura das pastas

```
plus-loin/
├── index.html              Página inicial (escolher a língua)
├── progresso.html          O meu progresso: conquistas e certificados
├── sobre.html              Sobre o projeto, créditos e privacidade
├── 404.html                Página "não encontrada" (quando o site está online)
├── planos.html / checkout.html   Planos e pagamento simulado
├── entrar.html / conta.html      Entrar, criar conta e definições da conta
├── admin.html              Painel da base de dados (só administradores)
├── fatura.html             Fatura de um pagamento (imprimir / PDF)
├── instalar.php            Cria a base de dados no MySQL (só funciona em localhost)
├── api/
│   ├── index.php           API em PHP (contas, planos, pagamentos, administração)
│   └── config.php          Ligação ao MySQL (servidor, utilizador, palavra-passe)
├── sql/
│   ├── plusloin.sql        Tabelas, chaves, vistas, função, procedimentos, triggers, planos e códigos
│   └── dados_exemplo.sql   Contas e pagamentos de exemplo
├── LEIA-ME.md              Este ficheiro
├── css/
│   └── style.css           Todos os estilos (comentados por secções)
├── js/
│   ├── tema.js             Modo escuro (corre antes de a página aparecer)
│   ├── main.js             Menu, animações, teste de nível, pronúncia, progresso
│   ├── exercicios.js       Zona de exercícios (6 tipos, rondas, testes, XP, erros)
│   ├── motor.js            Motor partilhado (cria e mostra exercícios para o teste e o exame)
│   ├── teste.js            Teste de nível
│   ├── exame.js            Simulador de exame
│   ├── cartoes.js          Cartões de vocabulário
│   ├── glossario.js        Glossário com pesquisa
│   ├── livro.js            Correção das fichas do livro de gramática
│   ├── oral.js             Pronúncia com microfone e ditado
│   ├── diario.js           Palavra do dia e desafio diário
│   ├── progresso.js        Conquistas e certificados
│   └── exercicios/         Bancos de exercícios (um ficheiro por língua)
├── img/
│   ├── favicon.svg         Ícone do separador
│   └── bandeiras/          Bandeiras em SVG (os emojis de bandeiras não aparecem no Windows)
├── ingles/   frances/   espanhol/   alemao/   italiano/
│   ├── index.html                 Início da língua
│   ├── teste-nivel.html           Teste de nível (20 perguntas, 6 tipos)
│   ├── exercicios.html            Percurso de exercícios B1 → C2
│   ├── gramatica.html             Livro de gramática com fichas
│   ├── vocabulario.html           Cartões, vocabulário e expressões
│   ├── compreensao.html           Podcasts, vídeos e textos
│   ├── escrita-conversacao.html   Redação, contador de palavras e diálogos
│   └── exames.html                Simulador de exame + exames oficiais
```

---

## Funcionalidades

- **Escolha da língua**: o site inteiro adapta-se à língua escolhida.
- **Botão da bandeira** (canto superior direito): muda de língua sem sair da página.
- **Teste de nível**: 20 perguntas (5 por nível, B1 → C2) de 6 tipos, diferentes em cada tentativa;
  resultado por nível e por tipo, correção das erradas; desbloqueia o nível nos exercícios.
- **Simulador de exame** (página Exames): 4 partes como num exame real — leitura, audição
  (máximo 2 audições), uso da língua e produção escrita com autoavaliação —, cronómetro de
  45 minutos, nota sobre 100 (passa com 60), revisão das respostas e histórico de tentativas.
- **Zona de exercícios**:
  - 6 tipos: gramática, significado, tradução, escrever a palavra, ordenar a frase e compreensão oral;
  - rondas de 40 exercícios e teste final de 15 perguntas (passa com 11);
    se passar, desbloqueia o nível seguinte; se chumbar, recebe uma nova ronda;
  - pontos (XP), sequências de acertos 🔥, dias seguidos e objetivo diário de 20 exercícios;
  - pistas 💡 (eliminam uma opção, mostram as primeiras letras ou colocam a próxima palavra);
  - **caderno de erros** 📕 para rever os exercícios errados e **treino rápido** ⚡ de 10 exercícios;
  - resumo no fim de cada ronda (acertos por tipo, melhor sequência, tempo);
  - as sessões ficam guardadas: pode sair e continuar mais tarde.
- **Livro de gramática** (página Gramática de cada língua): 4 unidades, cada uma com objetivos,
  explicação, quadro da regra, exemplos com pronúncia, erros frequentes e uma **ficha de exercícios**
  (A. escolha múltipla, B. completar, C. reescrever frases, D. produção escrita).
  As partes A, B e C são corrigidas automaticamente; a D tem uma proposta de resposta.
  As respostas e a melhor nota ficam guardadas, e cada unidade pode ser impressa.
- **Palavra do dia e desafio diário** (início de cada língua): uma palavra nova e 5 exercícios por dia, +20 XP.
- **Compreensão escrita por nível**: um texto para cada nível (B1, B2, C1, C2), com perguntas corrigidas.
- **Pronúncia com microfone** 🎙️ (Escrita e oral): lês a frase em voz alta e o site compara palavra a palavra.
  Precisa do Chrome ou do Edge, de internet e de abrir o site com o Live Server ou online.
- **Ditado** ✍️ (Escrita e oral): ouves uma frase e escreves; correção palavra a palavra.
- **O meu progresso** (`progresso.html`): resumo de todas as línguas, 12 conquistas e
  certificados para imprimir de cada nível concluído.
- **Cartões de vocabulário**: vira o cartão para ver a tradução; as palavras que não sabe repetem-se.
- **Glossário com pesquisa**: todas as palavras da língua, com filtro por nível e pronúncia.
- **Escrita**: contador de palavras, rascunhos guardados automaticamente e lista de autoavaliação.
- **Pronúncia 🔊**: ouve palavras, frases, diálogos e textos (síntese de voz do navegador).
- **Progresso**: a página de cada língua mostra os níveis concluídos e a percentagem de exercícios vistos.
- **Modo escuro 🌙**: botão no cabeçalho; a escolha fica guardada.
- **Impressão**: as páginas imprimem sem menus nem botões.

O progresso fica guardado **no navegador** (localStorage). Se usares outro computador
ou outro navegador, começas do zero.

---

## Modelo de negócio: Gratuito e Premium

O site tem um modelo **freemium**: o plano gratuito é para sempre, mas tem limites; o Premium é ilimitado.

| | Gratuito | Premium |
|---|---|---|
| Níveis do percurso | B1 e B2 | B1 a C2 |
| Sessões de exercícios | 3 por dia | Ilimitadas |
| Livro de gramática | Unidades 1 e 2 | As 4 |
| Textos de compreensão | B1 e B2 | B1 a C2 |
| Pronúncia e ditado | 5 frases por dia | Ilimitados |
| Simulador de exame | 1 por semana | Ilimitado |
| Certificados | — | ✔ |

- **Preços:** 19,99 €/mês ou 149,99 €/ano (equivale a 12,50 €/mês, −37%). Teste grátis de 7 dias.
- **Páginas:** `planos.html` (planos, a minha conta, códigos, comparação) e `checkout.html` (pagamento simulado com recibo).
- **Códigos para testar:** `ESTUDANTE` (−20%), `PLUSLOIN10` (−10%), `CIDADELA` (30 dias de Premium grátis, para o professor avaliar).
- **Ficheiros:** `js/plano.js` (limites, bloqueios e janela Premium, em todas as páginas) e `js/planos.js` (páginas de planos e checkout).
- Para bloquear qualquer zona no plano gratuito, basta pôr `data-premium="Nome da zona"` no HTML.
- **Pagamento simulado:** não é cobrado nada nem são pedidos dados bancários. Num site real usaria-se um serviço como o Stripe ou a SIBS e a conta ficaria guardada num servidor.

## Contas e base de dados (MySQL + PHP)

- **`api/index.php`** é a API em PHP. O JavaScript (`js/api.js`) faz-lhe pedidos como `api/index.php/entrar` ou `api/index.php/checkout`, e ela lê e escreve no MySQL com **PDO**.
- **`sql/plusloin.sql`** cria a base de dados `plusloin` (pode ser corrido outra vez sem apagar nada):

| Tipo | Nome | Para que serve |
|---|---|---|
| Tabela | `utilizadores` | Perfil de cada conta |
| Tabela | `credenciais` | Palavra-passe (hash bcrypt), à parte do perfil |
| Tabela | `inicios_sessao` | Inícios de sessão (data, navegador, IP), para o bloqueio e para o RGPD |
| Tabela | `subscricoes` | Planos de cada pessoa |
| Tabela | `pagamentos` | Pagamentos simulados e reembolsos |
| Tabela | `faturas` | Uma fatura por pagamento (FT 2026/1, FT 2026/2…) |
| Tabela | `planos` / `codigos` | Catálogo de preços e códigos de desconto |
| Tabela | `progresso` | XP, nível e acertos de cada aluno em cada língua |
| Tabela | `progresso_dados` | Cópia do progresso do navegador (para continuar noutro computador) |
| Tabela | `registo_atividade` | Histórico de tudo o que acontece |
| Função | `euros()` | 1999 → "19,99 €" |
| Procedimento | `registar_pagamento` | Valida, calcula o preço e guarda subscrição + pagamento (numa transação) |
| Procedimento | `renovar_subscricoes` | Cobra as renovações automáticas em atraso |
| Procedimento | `reembolsar_pagamento` | Reembolsa, anula a fatura e termina o plano |
| Procedimento | `limpar_dados_antigos` | Apaga inícios de sessão com mais de 90 dias |
| 9 triggers | `trg_…` | Criam as faturas e escrevem o `registo_atividade` sozinhos |
| 9 vistas | `v_…` | Tabelas prontas a ler, com datas e euros (no phpMyAdmin aparecem ao lado das tabelas) |

- **Páginas:**
  - `entrar.html`: entrar e criar conta.
  - `conta.html`: Perfil, O meu plano, Pagamentos (com fatura e pedido de reembolso até 14 dias), Segurança (inícios de sessão e atividade) e Privacidade.
  - `fatura.html`: a fatura, pronta a imprimir ou a guardar em PDF.
  - `admin.html`: só para administradores, com 6 separadores: **Resumo**, **Utilizadores**, **Pagamentos** (com reembolsos), **Progresso**, **Atividade** e **Estrutura** (diagrama entidade-relação, procedimentos e triggers).
- **Progresso sincronizado:** com a sessão iniciada, tudo o que o site guarda no navegador vai também para a base de dados. Noutro computador, ao entrares, o site vai buscá-lo. Ao terminares sessão, é apagado do navegador.

**Tornar uma conta administradora** (ninguém se consegue tornar admin a si próprio):
- No painel: entra com `ana@exemplo.pt` → **Base de dados** → **Utilizadores** → clica na pessoa → **🛡️ Tornar administrador**.
- Ou em `instalar.php`, no passo 3.
- Ou no phpMyAdmin: na tabela `utilizadores`, muda a coluna `papel` para `admin`.

**Segurança e RGPD**
- As palavras-passe são guardadas com `password_hash()` (bcrypt) na tabela `credenciais`. Ninguém as consegue ler, nem o administrador.
- Depois de **5 palavras-passe erradas** seguidas, o início de sessão fica bloqueado 15 minutos.
- A sessão é a do PHP, num cookie `HttpOnly`, e o código da sessão muda ao iniciar sessão.
- Todas as consultas usam **consultas preparadas** (`?`), o que evita SQL injection.
- O preço é calculado **na base de dados** (procedimento `registar_pagamento`) a partir da tabela `planos`, dentro de uma **transação**.
- O painel de administração mostra só o necessário. Os emails ficam ocultos por defeito e nunca aparecem palavras-passe nem dados bancários.
- Cada pessoa pode ver a sua atividade, **descarregar os seus dados** (JSON) e **apagar a conta**: as chaves estrangeiras `ON DELETE CASCADE` apagam tudo o que lhe pertence. No histórico fica só o número da conta.
- Os inícios de sessão são apagados ao fim de 90 dias (procedimento `limpar_dados_antigos`).
- Os ficheiros `.htaccess` impedem que o navegador abra a pasta `sql/` e o `api/config.php`. O `instalar.php` só funciona no próprio computador.

**Já tinhas a base de dados instalada?** Abre `instalar.php` e carrega em **Atualizar a base de dados**. Acrescenta as tabelas, os procedimentos e os triggers novos sem apagar nada, e cria as faturas dos pagamentos antigos.

## Como acrescentar exercícios

Abre o ficheiro da língua em `js/exercicios/` (por exemplo, `frances.js`) e copia uma linha.

**Gramática** — frase, 3 opções, número da certa (0, 1 ou 2) e explicação:
```js
["Il faut que tu ___ à l'heure.", ["es", "sois", "seras"], 1, "«Il faut que» + subjonctif."],
```

**Vocabulário** — palavra e tradução (cada palavra dá até 4 exercícios, 1 cartão e 1 linha no glossário):
```js
["la bibliothèque", "a biblioteca"],
```

Não te esqueças da vírgula no fim de cada linha. Os exercícios novos aparecem
automaticamente nas rondas, nos testes, nos cartões, no glossário e no painel de progresso.
As frases de gramática curtas (4 a 9 palavras) também são usadas nos exercícios de ordenar.

---

## Notas

- A página **Sobre o projeto** (`sobre.html`) tem o autor, o objetivo, as tecnologias usadas,
  os créditos e fontes, e a secção de privacidade com um botão para apagar os dados guardados.
- O ficheiro `404.html` é mostrado quando o site está online e alguém abre um endereço que não existe.
- As cores cumprem as regras de contraste de acessibilidade (WCAG AA).
