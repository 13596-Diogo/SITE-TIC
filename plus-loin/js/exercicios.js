/* =========================================================
   PLUS LOIN — Zona de exercícios
   ---------------------------------------------------------
   Os exercícios são criados a partir do banco de cada língua
   (js/exercicios/<lingua>.js). Há 6 tipos:
     escolha     → completar a frase (gramática)
     significado → escolher o significado de uma palavra
     traducao    → escolher como se diz uma palavra
     escrever    → escrever a palavra na língua estrangeira
     ordenar     → pôr as palavras de uma frase por ordem
     ouvir       → ouvir uma palavra e escolher a certa

   Modos de jogo:
     ronda   → 40 exercícios de um nível + teste final
     teste   → 15 perguntas; com 11 certas passa de nível
     treino  → 10 exercícios rápidos dos níveis desbloqueados
     revisao → até 20 exercícios do caderno de erros

   Índice:
   1. Configuração
   2. Progresso guardado (XP, dias seguidos, erros…)
   3. Utilitários
   4. Criar exercícios a partir do banco
   5. Montar rondas, testes, treinos e revisões
   6. Mapa dos níveis e estatísticas
   7. Mostrar um exercício
   8. Verificar respostas
   9. Pistas
   10. Fim da ronda, resultado do teste e celebração
   11. Teclado e arranque
   ========================================================= */

(function () {

    /* ---------- 1. Configuração ---------- */
    const NIVEIS = ["B1", "B2", "C1", "C2"];
    const NOMES_NIVEIS = { B1: "Limiar", B2: "Vantagem", C1: "Autonomia", C2: "Mestria" };

    // Quantos exercícios de cada tipo entram numa ronda (40) e num teste (15)
    const QUOTA_RONDA = { escolha: 14, significado: 7, traducao: 6, escrever: 5, ordenar: 5, ouvir: 3 };
    const QUOTA_TESTE = { escolha: 7, significado: 3, traducao: 2, escrever: 2, ordenar: 1 };
    const TAMANHO_TREINO = 10;
    const TAMANHO_REVISAO = 20;
    const MINIMO_PARA_PASSAR = 11;
    const OBJETIVO_DIARIO = 20;

    const XP_CERTA = 10;
    const XP_COM_PISTA = 5;
    const XP_BONUS_COMBO = 10;     // a cada 5 certas seguidas
    const XP_PASSAR_NIVEL = 50;

    const ROTULOS = {
        escolha: "Gramática",
        significado: "Vocabulário · significado",
        traducao: "Vocabulário · tradução",
        escrever: "Escrita",
        ordenar: "Ordem das palavras",
        ouvir: "Compreensão oral"
    };

    const banco = window.PLUSLOIN_EXERCICIOS;
    const raiz = document.getElementById("percurso");
    if (!banco || !raiz) return;

    const lingua = document.body.dataset.lingua;
    const codigoLingua = document.body.dataset.linguaCodigo || "en";
    const nomeLingua = document.body.dataset.linguaNome.toLowerCase();
    const CHAVE = "plusloin-progresso-" + lingua;
    const CHAVE_SESSAO = "plusloin-sessao2-" + lingua;

    const temVoz = !!(window.PlusLoinVoz && window.PlusLoinVoz.podeFalar());

    const $ = function (id) { return document.getElementById(id); };

    const ecras = {
        mapa: $("ecra-mapa"),
        exercicio: $("ecra-exercicio"),
        fimRonda: $("ecra-fim-ronda"),
        resultado: $("ecra-resultado")
    };


    /* ---------- 2. Progresso guardado ---------- */
    function progressoInicial() {
        return {
            desbloqueado: "B1",
            concluidos: [],
            rondas: {},
            vistos: {},
            erros: {},                                 // caderno de erros: { B1: [ids] }
            xp: 0,
            totais: { respondidas: 0, certas: 0 },
            dias: { ultimo: null, seguidos: 0 },       // dias seguidos a praticar
            hoje: { data: null, feitos: 0 }            // objetivo diário
        };
    }

    function lerProgresso() {
        try {
            const guardado = JSON.parse(localStorage.getItem(CHAVE)) || {};
            const p = Object.assign(progressoInicial(), guardado);
            // Garante que os campos novos existem em progressos antigos
            ["erros", "rondas", "vistos"].forEach(function (k) { if (!p[k]) p[k] = {}; });
            if (!p.totais) p.totais = { respondidas: 0, certas: 0 };
            if (!p.dias) p.dias = { ultimo: null, seguidos: 0 };
            if (!p.hoje) p.hoje = { data: null, feitos: 0 };
            return p;
        } catch (erro) {
            return progressoInicial();
        }
    }

    function guardarProgresso() {
        try { localStorage.setItem(CHAVE, JSON.stringify(progresso)); } catch (erro) { /* sem armazenamento */ }
    }

    let progresso = lerProgresso();

    // O teste de nível pode ter desbloqueado um nível mais alto
    try {
        const doTeste = localStorage.getItem("plusloin-nivel-" + lingua);
        if (doTeste && NIVEIS.indexOf(doTeste) > NIVEIS.indexOf(progresso.desbloqueado)) {
            progresso.desbloqueado = doTeste;
            guardarProgresso();
        }
    } catch (erro) { /* ignorar */ }

    function dataDeHoje() {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }

    function diasEntre(a, b) {
        return Math.round((new Date(b) - new Date(a)) / 86400000);
    }

    // Chamado a cada resposta: atualiza dias seguidos e objetivo diário
    function registarAtividade() {
        const hoje = dataDeHoje();
        if (progresso.dias.ultimo !== hoje) {
            const intervalo = progresso.dias.ultimo ? diasEntre(progresso.dias.ultimo, hoje) : null;
            progresso.dias.seguidos = intervalo === 1 ? progresso.dias.seguidos + 1 : 1;
            progresso.dias.ultimo = hoje;
        }
        if (progresso.hoje.data !== hoje) progresso.hoje = { data: hoje, feitos: 0 };
        progresso.hoje.feitos++;
    }

    function diasSeguidosAtuais() {
        if (!progresso.dias.ultimo) return 0;
        return diasEntre(progresso.dias.ultimo, dataDeHoje()) <= 1 ? progresso.dias.seguidos : 0;
    }

    function feitosHoje() {
        return progresso.hoje.data === dataDeHoje() ? progresso.hoje.feitos : 0;
    }


    /* ---------- 3. Utilitários ---------- */
    function baralhar(lista) {
        const copia = lista.slice();
        for (let i = copia.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
        return copia;
    }

    // Escolhe n itens: primeiro os nunca vistos, evitando os da lista "evitar"
    function sortear(itens, n, vistos, evitar) {
        return itens
            .map(function (item) {
                let p = Math.random();
                if (vistos && vistos.indexOf(item.id) !== -1) p += 1;
                if (evitar && evitar.indexOf(item.id) !== -1) p += 2;
                return { item: item, p: p };
            })
            .sort(function (a, b) { return a.p - b.p; })
            .slice(0, n)
            .map(function (x) { return x.item; });
    }

    // Normaliza uma resposta escrita: minúsculas, sem espaços a mais nem pontuação final
    function normalizar(texto) {
        return texto.toLowerCase()
            .replace(/[’`´]/g, "'")
            .replace(/\s+/g, " ")
            .replace(/[.!?¡¿,;:]+$/g, "")
            .replace(/^[¡¿]+/, "")
            .trim();
    }

    function semAcentos(texto) {
        return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
    }

    // Artigos e partículas que o aluno pode omitir ao escrever
    const PREFIXOS = {
        en: ["to ", "a ", "an ", "the "],
        fr: ["le ", "la ", "les ", "l'", "un ", "une ", "des ", "se ", "s'"],
        es: ["el ", "la ", "los ", "las ", "un ", "una ", "unos ", "unas ", "los "],
        de: ["der ", "die ", "das ", "ein ", "eine ", "sich "],
        it: ["il ", "lo ", "la ", "i ", "gli ", "le ", "l'", "un ", "uno ", "una ", "un'"]
    };

    function variantesAceites(resposta) {
        const base = normalizar(resposta);
        const lista = [base];
        (PREFIXOS[codigoLingua] || []).forEach(function (p) {
            if (base.indexOf(p) === 0 && base.length > p.length + 1) lista.push(base.slice(p.length));
        });
        return lista;
    }

    function textoCertas(n) {
        return n + (n === 1 ? " certa" : " certas");
    }

    function mostrarEcra(nome, semScroll) {
        Object.keys(ecras).forEach(function (chave) { ecras[chave].hidden = chave !== nome; });
        if (!semScroll) raiz.scrollIntoView({ behavior: "smooth", block: "start" });
    }


    /* ---------- 4. Criar exercícios a partir do banco ---------- */
    // Devolve todos os exercícios possíveis de um nível, agrupados por tipo
    function criarItens(nivel) {
        const gramatica = banco[nivel].gramatica;
        const pares = banco[nivel].vocabulario;
        const tipos = { escolha: [], significado: [], traducao: [], escrever: [], ordenar: [], ouvir: [] };

        gramatica.forEach(function (g, i) {
            const certa = g[1][g[2]];
            const frase = g[0].replace("___", certa);

            tipos.escolha.push({
                id: nivel + "-g" + i, nivel: nivel, modo: "escolha",
                instrucao: "Escolhe a opção que completa a frase.",
                enunciado: g[0], opcoes: baralhar(g[1]), certa: certa,
                explicacao: g[3], lingEnun: codigoLingua, lingOpc: codigoLingua, ouvir: frase
            });

            // Ordenar: só frases curtas, sem instruções entre parênteses
            const palavras = frase.split(" ");
            if (palavras.length >= 4 && palavras.length <= 9 && !/[()→«»]/.test(frase)) {
                tipos.ordenar.push({
                    id: nivel + "-o" + i, nivel: nivel, modo: "ordenar",
                    instrucao: "Clica nas palavras pela ordem certa para formar a frase.",
                    enunciado: "Pista gramatical: " + g[3],
                    palavras: baralharDiferente(palavras), certa: frase,
                    explicacao: "A frase certa é: «" + frase + "».",
                    lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: frase
                });
            }
        });

        pares.forEach(function (par, i) {
            const palavra = par[0];
            const significado = par[1];
            const outrosSignificados = baralhar(pares.filter(function (p) { return p[1] !== significado; })).slice(0, 2).map(function (p) { return p[1]; });
            const outrasPalavras = baralhar(pares.filter(function (p) { return p[0] !== palavra; })).slice(0, 2).map(function (p) { return p[0]; });

            tipos.significado.push({
                id: nivel + "-v" + i + "s", nivel: nivel, modo: "significado",
                instrucao: "O que significa esta palavra ou expressão?",
                enunciado: palavra, opcoes: baralhar([significado].concat(outrosSignificados)), certa: significado,
                explicacao: "«" + palavra + "» = " + significado + ".",
                lingEnun: codigoLingua, lingOpc: "pt-PT", ouvir: palavra
            });

            tipos.traducao.push({
                id: nivel + "-v" + i + "t", nivel: nivel, modo: "traducao",
                instrucao: "Como se diz em " + nomeLingua + "?",
                enunciado: significado, opcoes: baralhar([palavra].concat(outrasPalavras)), certa: palavra,
                explicacao: "«" + significado + "» diz-se «" + palavra + "».",
                lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
            });

            if (palavra.split(" ").length <= 3) {
                tipos.escrever.push({
                    id: nivel + "-v" + i + "e", nivel: nivel, modo: "escrever",
                    instrucao: "Escreve em " + nomeLingua + ":",
                    enunciado: significado, certa: palavra, aceitar: variantesAceites(palavra),
                    explicacao: "«" + significado + "» escreve-se «" + palavra + "».",
                    lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
                });
            }

            if (temVoz) {
                tipos.ouvir.push({
                    id: nivel + "-v" + i + "o", nivel: nivel, modo: "ouvir",
                    instrucao: "Ouve e escolhe a palavra que ouviste.",
                    enunciado: "", opcoes: baralhar([palavra].concat(outrasPalavras)), certa: palavra,
                    explicacao: "Ouviste «" + palavra + "» (" + significado + ").",
                    lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
                });
            }
        });

        return tipos;
    }

    // Baralha garantindo que a ordem não fica igual à original
    function baralharDiferente(palavras) {
        if (palavras.length < 2) return palavras.slice();
        let resultado;
        let tentativas = 0;
        do {
            resultado = baralhar(palavras);
            tentativas++;
        } while (resultado.join(" ") === palavras.join(" ") && tentativas < 10);
        return resultado;
    }

    function todosPorId(nivel) {
        const tipos = criarItens(nivel);
        const mapa = {};
        Object.keys(tipos).forEach(function (t) {
            tipos[t].forEach(function (item) { mapa[item.id] = item; });
        });
        return mapa;
    }


    /* ---------- 5. Montar rondas, testes, treinos e revisões ---------- */
    function montarComQuotas(tipos, quotas, vistos, evitar) {
        let lista = [];
        let falta = 0;
        Object.keys(quotas).forEach(function (t) {
            const escolhidos = sortear(tipos[t] || [], quotas[t], vistos, evitar);
            falta += quotas[t] - escolhidos.length;
            lista = lista.concat(escolhidos);
        });
        // Se algum tipo não tiver exercícios suficientes (ex.: sem voz), completa com gramática e tradução
        if (falta > 0) {
            const usados = lista.map(function (i) { return i.id; });
            const extra = tipos.escolha.concat(tipos.traducao).filter(function (i) { return usados.indexOf(i.id) === -1; });
            lista = lista.concat(sortear(extra, falta, vistos, evitar));
        }
        return baralhar(lista);
    }

    function criarRonda(nivel) {
        const tipos = criarItens(nivel);
        const total = Object.keys(tipos).reduce(function (s, t) { return s + tipos[t].length; }, 0);
        if ((progresso.vistos[nivel] || []).length >= total - 15) progresso.vistos[nivel] = [];
        const vistos = progresso.vistos[nivel] || [];

        const exercicios = montarComQuotas(tipos, QUOTA_RONDA, vistos);
        const ids = exercicios.map(function (e) { return e.id; });
        const teste = montarComQuotas(criarItens(nivel), QUOTA_TESTE, [], ids);
        return { exercicios: exercicios, teste: teste };
    }

    function criarTreino() {
        const disponiveis = NIVEIS.slice(0, NIVEIS.indexOf(progresso.desbloqueado) + 1).filter(nivelDoPlano);
        let todos = [];
        disponiveis.forEach(function (n) {
            const tipos = criarItens(n);
            Object.keys(tipos).forEach(function (t) { todos = todos.concat(tipos[t]); });
        });
        return sortear(todos, TAMANHO_TREINO);
    }

    function totalErros() {
        return NIVEIS.reduce(function (s, n) { return s + (progresso.erros[n] || []).length; }, 0);
    }

    function criarRevisao() {
        let lista = [];
        NIVEIS.forEach(function (n) {
            const ids = progresso.erros[n] || [];
            if (!ids.length) return;
            const mapa = todosPorId(n);
            ids.forEach(function (id) { if (mapa[id]) lista.push(mapa[id]); });
        });
        return baralhar(lista).slice(0, TAMANHO_REVISAO);
    }


    /* ---------- Plano gratuito / Premium (js/plano.js) ---------- */
    const PLANO = window.PlusLoinPlano;

    function nivelDoPlano(nivel) {
        return !PLANO || PLANO.nivelGratis(nivel);
    }

    // Gasta 1 das sessões diárias do plano gratuito; se já não houver, mostra a janela Premium
    function podeComecar() {
        if (!PLANO || PLANO.usar("exercicios")) return true;
        PLANO.paywall({
            titulo: "Chegaste ao limite de hoje",
            texto: "No plano gratuito podes fazer " + PLANO.LIMITES.exercicios.max + " sessões de exercícios por dia. Volta amanhã ou passa a Premium para praticares sem limites."
        });
        return false;
    }

    function desenharUsoPlano() {
        if (!PLANO) return;
        let linha = $("uso-plano");
        if (!linha) {
            linha = document.createElement("p");
            linha.id = "uso-plano";
            linha.className = "uso-plano";
            $("mapa-niveis").insertAdjacentElement("afterend", linha);
        }
        const texto = PLANO.textoUso("exercicios");
        linha.hidden = !texto;
        linha.innerHTML = texto ? "⏳ " + texto + ' <a href="' + PLANO.RAIZ + 'planos.html">Ver o Premium</a>' : "";
    }


    /* ---------- 6. Mapa dos níveis e estatísticas ---------- */
    function estadoNivel(nivel) {
        if (progresso.concluidos.indexOf(nivel) !== -1) return "concluido";
        if (NIVEIS.indexOf(nivel) <= NIVEIS.indexOf(progresso.desbloqueado)) return "disponivel";
        return "bloqueado";
    }

    function totalExercicios(nivel) {
        const tipos = criarItens(nivel);
        return Object.keys(tipos).reduce(function (s, t) { return s + tipos[t].length; }, 0);
    }

    function desenharEstatisticas() {
        const precisao = progresso.totais.respondidas ? Math.round((progresso.totais.certas / progresso.totais.respondidas) * 100) : 0;
        const hoje = feitosHoje();
        $("stat-xp").textContent = progresso.xp;
        $("stat-dias").textContent = diasSeguidosAtuais();
        $("stat-precisao").textContent = progresso.totais.respondidas ? precisao + "%" : "—";
        $("stat-hoje").textContent = Math.min(hoje, OBJETIVO_DIARIO) + "/" + OBJETIVO_DIARIO;
        $("stat-hoje-barra").style.width = Math.min(100, (hoje / OBJETIVO_DIARIO) * 100) + "%";
        $("stat-hoje-caixa").classList.toggle("stat-cumprido", hoje >= OBJETIVO_DIARIO);

        const nErros = totalErros();
        $("botao-revisao").disabled = nErros === 0;
        $("revisao-texto").textContent = nErros === 0
            ? "Ainda não tens erros guardados. Os exercícios que errares aparecem aqui."
            : nErros + (nErros === 1 ? " exercício" : " exercícios") + " para rever. Acerta-os para os tirares do caderno.";
    }

    function desenharMapa(semScroll) {
        const lista = $("mapa-niveis");
        lista.innerHTML = "";

        NIVEIS.forEach(function (nivel) {
            const estado = estadoNivel(nivel);
            const rondas = progresso.rondas[nivel] || 0;
            const total = totalExercicios(nivel);
            const vistos = (progresso.vistos[nivel] || []).length;
            const pct = Math.min(100, Math.round((vistos / total) * 100));

            const soPremium = !nivelDoPlano(nivel);
            const cartao = document.createElement("article");
            cartao.className = "cartao nivel-mapa nivel-mapa-" + estado + " nivel-" + nivel.toLowerCase() + (soPremium ? " nivel-mapa-premium" : "");
            const icone = { concluido: "🏅", disponivel: "▶️", bloqueado: "🔒" }[estado];
            const textoEstado = {
                concluido: "Concluído" + (rondas ? " · " + rondas + (rondas === 1 ? " ronda" : " rondas") : ""),
                disponivel: rondas ? rondas + (rondas === 1 ? " ronda feita" : " rondas feitas") : "Disponível",
                bloqueado: "Passa no teste do nível anterior"
            }[estado];

            cartao.innerHTML =
                '<div class="nivel-mapa-topo">' +
                    '<span class="nivel-codigo">' + nivel + '</span>' +
                    '<span class="nivel-mapa-icone" aria-hidden="true">' + icone + '</span>' +
                '</div>' +
                '<div class="nivel-nome">' + NOMES_NIVEIS[nivel] + '</div>' +
                '<p class="texto-suave">' + total + ' exercícios · 6 tipos · teste final de 15 perguntas</p>' +
                '<div class="barra" title="' + pct + '% vistos"><div class="barra-preenchida" style="width:' + pct + '%"></div></div>' +
                '<p class="nivel-mapa-pct">' + pct + '% dos exercícios vistos</p>' +
                '<p class="nivel-mapa-estado">' + (soPremium ? "⭐ Exclusivo Premium" : textoEstado) + '</p>';

            if (soPremium) {
                const link = document.createElement("a");
                link.className = "botao botao-contorno botao-pequeno";
                link.href = PLANO.RAIZ + "planos.html";
                link.textContent = "⭐ Ver o Premium";
                cartao.appendChild(link);
                lista.appendChild(cartao);
                return;
            }

            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "botao " + (estado === "disponivel" ? "botao-primario" : "botao-contorno") + " botao-pequeno";
            botao.textContent = estado === "concluido" ? "Praticar de novo" : estado === "disponivel" ? "Começar ronda" : "Bloqueado";
            botao.disabled = estado === "bloqueado";
            botao.addEventListener("click", function () { comecarRonda(nivel); });
            cartao.appendChild(botao);
            lista.appendChild(cartao);
        });

        // Aviso de sessão a meio
        const pendente = lerSessao();
        if (pendente) {
            const feitos = Math.min(pendente.indice, pendente.lista.length);
            const nomes = { ronda: "uma ronda do " + pendente.nivel, teste: "o teste final do " + pendente.nivel, treino: "um treino rápido", revisao: "uma revisão de erros" };
            $("ronda-pendente-texto").textContent = (pendente.tipoSessao === "ronda" && feitos >= pendente.lista.length)
                ? "Terminaste a ronda do " + pendente.nivel + ", mas ainda não fizeste o teste final."
                : "Tens " + nomes[pendente.tipoSessao] + " a meio (" + feitos + " de " + pendente.lista.length + ").";
            $("ronda-pendente").hidden = false;
        } else {
            $("ronda-pendente").hidden = true;
        }

        desenharEstatisticas();
        desenharUsoPlano();
        mostrarEcra("mapa", semScroll === true);
    }

    // Recomeçar tudo (confirmação na própria página, sem janelas)
    let pedidoRecomeco = false;
    $("mapa-recomecar").addEventListener("click", function () {
        const botao = $("mapa-recomecar");
        if (!pedidoRecomeco) {
            pedidoRecomeco = true;
            botao.textContent = "Tens a certeza? Clica outra vez para apagar o progresso";
            setTimeout(function () { pedidoRecomeco = false; botao.textContent = "Recomeçar o percurso do zero"; }, 4000);
            return;
        }
        pedidoRecomeco = false;
        botao.textContent = "Recomeçar o percurso do zero";
        progresso = progressoInicial();
        apagarSessao();
        try { localStorage.removeItem("plusloin-nivel-" + lingua); } catch (erro) { /* ignorar */ }
        guardarProgresso();
        desenharMapa(true);
    });


    /* ---------- 7. Sessões e exercícios ---------- */
    let sessao = null;

    function guardarSessao() {
        try { localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao)); } catch (erro) { /* ignorar */ }
    }

    function apagarSessao() {
        try { localStorage.removeItem(CHAVE_SESSAO); } catch (erro) { /* ignorar */ }
    }

    function lerSessao() {
        try {
            const s = JSON.parse(localStorage.getItem(CHAVE_SESSAO));
            return s && s.lista && (s.indice < s.lista.length || s.tipoSessao === "ronda") ? s : null;
        } catch (erro) {
            return null;
        }
    }

    function novaSessao(tipoSessao, nivel, lista, teste) {
        sessao = {
            tipoSessao: tipoSessao, nivel: nivel, lista: lista, teste: teste || [],
            indice: 0, certas: 0, erros: [], xpGanho: 0, combo: 0, melhorCombo: 0,
            inicio: Date.now(), porTipo: {}, respondido: false, pista: false
        };
        guardarSessao();
        mostrarEcra("exercicio");
        desenharExercicio();
    }

    function comecarRonda(nivel) {
        if (!nivelDoPlano(nivel)) return PLANO.paywall({ titulo: "O nível " + nivel + " é Premium", texto: "No plano gratuito tens acesso aos níveis B1 e B2." });
        if (!podeComecar()) return;
        const ronda = criarRonda(nivel);
        progresso.rondas[nivel] = (progresso.rondas[nivel] || 0) + 1;
        guardarProgresso();
        novaSessao("ronda", nivel, ronda.exercicios, ronda.teste);
    }

    function comecarTeste() {
        novaSessao("teste", sessao.nivel, sessao.teste);
    }

    $("botao-treino").addEventListener("click", function () {
        if (podeComecar()) novaSessao("treino", null, criarTreino());
    });
    $("botao-revisao").addEventListener("click", function () {
        const lista = criarRevisao();
        if (lista.length && podeComecar()) novaSessao("revisao", null, lista);
    });

    $("ronda-continuar").addEventListener("click", function () {
        sessao = lerSessao();
        if (!sessao) return desenharMapa();
        if (sessao.indice >= sessao.lista.length) return mostrarFimRonda();
        sessao.respondido = false;
        mostrarEcra("exercicio");
        desenharExercicio();
    });

    $("ronda-descartar").addEventListener("click", function () {
        apagarSessao();
        desenharMapa(true);
    });

    function tituloSessao() {
        return {
            ronda: "Ronda " + (progresso.rondas[sessao.nivel] || 1) + " · " + sessao.nivel,
            teste: "Teste final · " + sessao.nivel,
            treino: "⚡ Treino rápido",
            revisao: "📕 Revisão de erros"
        }[sessao.tipoSessao];
    }

    function desenharExercicio() {
        const ex = sessao.lista[sessao.indice];
        const total = sessao.lista.length;
        const emTeste = sessao.tipoSessao === "teste";
        sessao.respondido = false;
        sessao.pista = false;

        $("ex-titulo").textContent = tituloSessao();
        $("ex-contador").textContent = (emTeste ? "Pergunta " : "Exercício ") + (sessao.indice + 1) + " de " + total;
        $("ex-barra").style.width = (sessao.indice / total) * 100 + "%";
        $("ex-aviso-teste").hidden = !emTeste;
        atualizarPontuacao();

        $("ex-tipo").textContent = ROTULOS[ex.modo] + (ex.nivel && sessao.tipoSessao !== "ronda" && !emTeste ? " · " + ex.nivel : "");
        $("ex-instrucao").textContent = ex.instrucao;

        const enunciado = $("ex-enunciado");
        enunciado.textContent = ex.enunciado;
        enunciado.setAttribute("lang", ex.lingEnun);
        enunciado.hidden = !ex.enunciado;
        enunciado.className = "ex-enunciado" + (ex.modo === "ordenar" ? " ex-enunciado-pequeno" : "");

        // Esconde todas as áreas e mostra a do tipo atual
        ["ex-opcoes", "ex-escrita", "ex-ordenar", "ex-ouvir"].forEach(function (id) { $(id).hidden = true; });
        $("ex-feedback").hidden = true;
        $("ex-seguinte").hidden = true;
        $("ex-pista").hidden = emTeste;
        $("ex-pista").disabled = false;
        $("ex-xp-flutuante").hidden = true;
        $("ex-pista-nota").hidden = true;

        if (ex.modo === "escrever") desenharEscrita(ex);
        else if (ex.modo === "ordenar") desenharOrdenar(ex);
        else desenharOpcoes(ex);

        if (ex.modo === "ouvir") {
            $("ex-ouvir").hidden = false;
            setTimeout(function () { window.PlusLoinVoz.falar(ex.ouvir, codigoLingua, $("ex-ouvir-botao")); }, 300);
        }
    }

    function desenharOpcoes(ex) {
        const caixa = $("ex-opcoes");
        caixa.hidden = false;
        caixa.setAttribute("lang", ex.lingOpc);
        caixa.innerHTML = "";
        ex.opcoes.forEach(function (texto, i) {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "ex-opcao";
            botao.dataset.valor = texto;
            botao.innerHTML = '<span class="ex-letra">' + (i + 1) + "</span>";
            botao.appendChild(document.createTextNode(texto));
            botao.addEventListener("click", function () { verificar(texto === ex.certa, botao, texto); });
            caixa.appendChild(botao);
        });
        if (ex.modo !== "ouvir") caixa.querySelector("button").focus({ preventScroll: true });
    }

    function desenharEscrita(ex) {
        $("ex-escrita").hidden = false;
        const campo = $("ex-resposta");
        campo.value = "";
        campo.disabled = false;
        campo.setAttribute("lang", ex.lingOpc);
        campo.className = "ex-campo";
        $("ex-verificar-escrita").disabled = false;
        campo.focus({ preventScroll: true });
    }

    function desenharOrdenar(ex) {
        $("ex-ordenar").hidden = false;
        sessao.ordem = [];
        const resposta = $("ex-ordem-resposta");
        const palavras = $("ex-ordem-palavras");
        resposta.innerHTML = "";
        resposta.setAttribute("lang", ex.lingOpc);
        palavras.setAttribute("lang", ex.lingOpc);
        resposta.className = "ex-ordem-resposta";
        palavras.innerHTML = "";
        ex.palavras.forEach(function (p, i) {
            const ficha = document.createElement("button");
            ficha.type = "button";
            ficha.className = "ex-ficha";
            ficha.textContent = p;
            ficha.dataset.indice = i;
            ficha.addEventListener("click", function () { moverFicha(ficha); });
            palavras.appendChild(ficha);
        });
        $("ex-verificar-ordem").disabled = true;
        atualizarDicaOrdem();
    }

    // Clicar numa ficha move-a entre a frase e as palavras disponíveis
    function moverFicha(ficha) {
        if (sessao.respondido) return;
        const resposta = $("ex-ordem-resposta");
        const palavras = $("ex-ordem-palavras");
        if (ficha.parentElement === palavras) resposta.appendChild(ficha);
        else palavras.appendChild(ficha);
        $("ex-verificar-ordem").disabled = palavras.children.length > 0;
        atualizarDicaOrdem();
    }

    function atualizarDicaOrdem() {
        $("ex-ordem-resposta").dataset.vazio = $("ex-ordem-resposta").children.length ? "nao" : "sim";
    }

    $("ex-form-escrita").addEventListener("submit", function (evento) {
        evento.preventDefault();
        if (sessao.respondido) return;
        const ex = sessao.lista[sessao.indice];
        const escrito = normalizar($("ex-resposta").value);
        if (!escrito) return;
        const exato = ex.aceitar.indexOf(escrito) !== -1;
        const quase = !exato && ex.aceitar.map(semAcentos).indexOf(semAcentos(escrito)) !== -1;
        $("ex-resposta").disabled = true;
        $("ex-verificar-escrita").disabled = true;
        $("ex-resposta").classList.add(exato || quase ? "correta" : "errada");
        verificar(exato || quase, null, escrito, quase ? "Atenção aos acentos: escreve-se «" + ex.certa + "»." : "");
    });

    $("ex-verificar-ordem").addEventListener("click", function () {
        if (sessao.respondido) return;
        const ex = sessao.lista[sessao.indice];
        const frase = Array.from($("ex-ordem-resposta").children).map(function (f) { return f.textContent; }).join(" ");
        const certo = frase === ex.certa;
        $("ex-ordem-resposta").classList.add(certo ? "correta" : "errada");
        $("ex-verificar-ordem").disabled = true;
        verificar(certo, null, frase);
    });

    $("ex-ouvir-botao").addEventListener("click", function () {
        const ex = sessao && sessao.lista[sessao.indice];
        if (ex) window.PlusLoinVoz.falar(ex.ouvir, codigoLingua, $("ex-ouvir-botao"));
    });

    $("ex-ouvir-lento").addEventListener("click", function () {
        const ex = sessao && sessao.lista[sessao.indice];
        if (!ex || !temVoz) return;
        const fala = new SpeechSynthesisUtterance(ex.ouvir);
        fala.lang = { en: "en-GB", fr: "fr-FR", es: "es-ES", de: "de-DE", it: "it-IT" }[codigoLingua];
        fala.rate = 0.55;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(fala);
    });


    /* ---------- 8. Verificar respostas ---------- */
    function atualizarPontuacao() {
        const emTeste = sessao.tipoSessao === "teste";
        $("ex-pontos").textContent = emTeste ? "" : textoCertas(sessao.certas);
        $("ex-combo").textContent = !emTeste && sessao.combo >= 3 ? "🔥 " + sessao.combo + " seguidas" : "";
        $("ex-xp").textContent = emTeste ? "" : "+" + sessao.xpGanho + " XP";
    }

    function verificar(acertou, botao, respostaDada, avisoExtra) {
        if (sessao.respondido) return;
        sessao.respondido = true;
        const ex = sessao.lista[sessao.indice];
        const emTeste = sessao.tipoSessao === "teste";

        // Estatísticas
        if (!sessao.porTipo[ex.modo]) sessao.porTipo[ex.modo] = { certas: 0, total: 0 };
        sessao.porTipo[ex.modo].total++;
        progresso.totais.respondidas++;
        registarAtividade();

        const vistos = progresso.vistos[ex.nivel] || (progresso.vistos[ex.nivel] = []);
        if (vistos.indexOf(ex.id) === -1) vistos.push(ex.id);

        const caderno = progresso.erros[ex.nivel] || (progresso.erros[ex.nivel] = []);
        let ganho = 0;

        if (acertou) {
            sessao.certas++;
            sessao.porTipo[ex.modo].certas++;
            progresso.totais.certas++;
            sessao.combo++;
            sessao.melhorCombo = Math.max(sessao.melhorCombo, sessao.combo);
            if (!emTeste) {
                ganho = sessao.pista ? XP_COM_PISTA : XP_CERTA;
                if (sessao.combo % 5 === 0) ganho += XP_BONUS_COMBO;
            }
            // Acertar na revisão tira o exercício do caderno de erros
            if (sessao.tipoSessao === "revisao") {
                const pos = caderno.indexOf(ex.id);
                if (pos !== -1) caderno.splice(pos, 1);
            }
        } else {
            sessao.combo = 0;
            sessao.erros.push({ enunciado: ex.enunciado || "(exercício de compreensão oral)", certa: ex.certa, explicacao: ex.explicacao, dada: respostaDada, ouvir: ex.ouvir });
            if (caderno.indexOf(ex.id) === -1) caderno.push(ex.id);
        }

        sessao.xpGanho += ganho;
        progresso.xp += ganho;
        guardarProgresso();

        // Desativar opções
        document.querySelectorAll("#ex-opcoes .ex-opcao").forEach(function (b) { b.disabled = true; });
        document.querySelectorAll(".ex-ficha").forEach(function (f) { f.disabled = true; });
        $("ex-pista").hidden = true;

        if (!emTeste) {
            // Correção imediata
            document.querySelectorAll("#ex-opcoes .ex-opcao").forEach(function (b) {
                if (b.dataset.valor === ex.certa) b.classList.add("correta");
            });
            if (!acertou && botao) botao.classList.add("errada");

            const feedback = $("ex-feedback");
            feedback.className = "ex-feedback " + (acertou ? "ex-feedback-certo" : "ex-feedback-errado");
            feedback.innerHTML = "";
            const titulo = document.createElement("strong");
            titulo.textContent = acertou ? elogio() : "Não é bem assim.";
            feedback.appendChild(titulo);
            if (!acertou && (ex.modo === "escrever" || ex.modo === "ordenar")) {
                const certa = document.createElement("span");
                certa.className = "ex-resposta-certa";
                certa.setAttribute("lang", ex.lingOpc);
                certa.textContent = "Resposta certa: " + ex.certa;
                feedback.appendChild(certa);
            }
            feedback.appendChild(document.createTextNode(" " + (avisoExtra ? avisoExtra + " " : "") + ex.explicacao));
            if (temVoz) feedback.appendChild(window.PlusLoinVoz.criarBotao(ex.ouvir, codigoLingua, "Ouvir: " + ex.ouvir));
            feedback.hidden = false;

            if (ganho) mostrarXp(ganho);
        } else if (botao) {
            botao.classList.add("escolhida");
        }

        atualizarPontuacao();
        const seguinte = $("ex-seguinte");
        const ultimo = sessao.indice + 1 >= sessao.lista.length;
        seguinte.textContent = !ultimo ? "Seguinte →" : sessao.tipoSessao === "teste" ? "Ver resultado do teste" : "Ver resumo";
        seguinte.hidden = false;
        seguinte.focus({ preventScroll: true });
        guardarSessao();
    }

    function elogio() {
        if (sessao.combo >= 10) return "Imparável! 🔥";
        if (sessao.combo >= 5) return "Excelente sequência!";
        return ["Certo!", "Muito bem!", "Exato!", "Boa!"][Math.floor(Math.random() * 4)];
    }

    function mostrarXp(ganho) {
        const xp = $("ex-xp-flutuante");
        xp.textContent = "+" + ganho + " XP";
        xp.hidden = false;
        xp.classList.remove("animar");
        void xp.offsetWidth;            // reinicia a animação
        xp.classList.add("animar");
    }

    $("ex-seguinte").addEventListener("click", function () {
        sessao.indice++;
        if (sessao.indice < sessao.lista.length) {
            guardarSessao();
            desenharExercicio();
        } else if (sessao.tipoSessao === "teste") {
            apagarSessao();
            mostrarResultadoTeste();
        } else {
            if (sessao.tipoSessao === "ronda") guardarSessao(); else apagarSessao();
            mostrarFimRonda();
        }
    });

    $("ex-sair").addEventListener("click", function () {
        guardarProgresso();
        guardarSessao();
        desenharMapa();
    });


    /* ---------- 9. Pistas ---------- */
    $("ex-pista").addEventListener("click", function () {
        const ex = sessao.lista[sessao.indice];
        if (sessao.respondido || sessao.pista) return;
        sessao.pista = true;
        $("ex-pista").disabled = true;

        if (ex.modo === "escrever") {
            // Mostra as primeiras letras
            const n = Math.max(1, Math.ceil(ex.certa.length / 3));
            const campo = $("ex-resposta");
            campo.value = ex.certa.slice(0, n);
            campo.focus();
        } else if (ex.modo === "ordenar") {
            // Coloca a próxima palavra certa
            const resposta = $("ex-ordem-resposta");
            const corretas = ex.certa.split(" ");
            // Devolve as fichas mal colocadas
            Array.from(resposta.children).forEach(function (f, i) {
                if (f.textContent !== corretas[i]) $("ex-ordem-palavras").appendChild(f);
            });
            const seguinte = corretas[resposta.children.length];
            const ficha = Array.from($("ex-ordem-palavras").children).find(function (f) { return f.textContent === seguinte; });
            if (ficha) moverFicha(ficha);
        } else {
            // Elimina uma opção errada
            const erradas = Array.from(document.querySelectorAll("#ex-opcoes .ex-opcao")).filter(function (b) {
                return b.dataset.valor !== ex.certa && !b.disabled;
            });
            if (erradas.length) {
                const b = erradas[Math.floor(Math.random() * erradas.length)];
                b.disabled = true;
                b.classList.add("eliminada");
            }
        }
        $("ex-pista-nota").hidden = false;
    });


    /* ---------- 10. Fim da ronda, resultado do teste e celebração ---------- */
    function listaErros(erros) {
        const ul = document.createElement("ul");
        ul.className = "lista-erros";
        erros.forEach(function (e) {
            const li = document.createElement("li");
            const p = document.createElement("p");
            p.textContent = e.enunciado;
            const r = document.createElement("p");
            r.className = "texto-suave";
            r.textContent = (e.dada ? "Respondeste: " + e.dada + " · " : "") + "Certa: " + e.certa + " — " + e.explicacao;
            li.appendChild(p);
            li.appendChild(r);
            if (temVoz) r.appendChild(window.PlusLoinVoz.criarBotao(e.ouvir, codigoLingua, "Ouvir: " + e.ouvir));
            ul.appendChild(li);
        });
        return ul;
    }

    function formatarTempo(ms) {
        const min = Math.floor(ms / 60000);
        const seg = Math.round((ms % 60000) / 1000);
        return min ? min + " min " + seg + " s" : seg + " s";
    }

    function mostrarFimRonda() {
        const total = sessao.lista.length;
        const pct = Math.round((sessao.certas / total) * 100);
        const ronda = sessao.tipoSessao === "ronda";

        $("fim-titulo-pequeno").textContent = ronda ? "Ronda terminada" : sessao.tipoSessao === "treino" ? "Treino terminado" : "Revisão terminada";
        $("fim-pontos").textContent = sessao.certas + " / " + total;
        $("fim-xp").textContent = "+" + sessao.xpGanho;
        $("fim-precisao").textContent = pct + "%";
        $("fim-combo").textContent = sessao.melhorCombo;
        $("fim-tempo").textContent = formatarTempo(Date.now() - sessao.inicio);

        $("fim-texto").textContent = ronda
            ? (pct >= 75 ? "Excelente ronda! Estás pronto para o teste final do " + sessao.nivel + "."
                : pct >= 50 ? "Boa ronda. Revê os erros abaixo antes de fazeres o teste final."
                    : "Esta ronda foi difícil. Revê os erros com calma — no teste precisas de " + MINIMO_PARA_PASSAR + " certas em 15.")
            : sessao.tipoSessao === "revisao"
                ? "Os exercícios que acertaste saíram do caderno de erros. Faltam " + totalErros() + "."
                : "Bom treino! Continua a praticar todos os dias para manteres a sequência.";

        // Resultado por tipo de exercício
        const tabela = $("fim-tipos");
        tabela.innerHTML = "";
        Object.keys(sessao.porTipo).forEach(function (t) {
            const d = sessao.porTipo[t];
            const linha = document.createElement("div");
            linha.className = "fim-tipo";
            const p = Math.round((d.certas / d.total) * 100);
            linha.innerHTML = '<span class="fim-tipo-nome"></span><div class="barra"><div class="barra-preenchida" style="width:' + p + '%"></div></div><span class="fim-tipo-valor">' + d.certas + "/" + d.total + "</span>";
            linha.querySelector(".fim-tipo-nome").textContent = ROTULOS[t];
            tabela.appendChild(linha);
        });

        $("fim-botao-teste").hidden = !ronda;
        $("fim-botao-teste").textContent = "Fazer o teste final do " + sessao.nivel;
        $("fim-botao-repetir").hidden = ronda;
        $("fim-botao-repetir").textContent = sessao.tipoSessao === "treino" ? "Novo treino rápido" : "Continuar a rever";
        $("fim-botao-repetir").disabled = sessao.tipoSessao === "revisao" && totalErros() === 0;

        const caixa = $("fim-erros");
        caixa.innerHTML = "";
        if (sessao.erros.length) {
            const h = document.createElement("h3");
            h.textContent = "Para rever (" + sessao.erros.length + ")";
            caixa.appendChild(h);
            caixa.appendChild(listaErros(sessao.erros));
        }
        mostrarEcra("fimRonda");
    }

    $("fim-botao-teste").addEventListener("click", comecarTeste);
    $("fim-botao-repetir").addEventListener("click", function () {
        if (sessao.tipoSessao === "treino") novaSessao("treino", null, criarTreino());
        else { const l = criarRevisao(); if (l.length) novaSessao("revisao", null, l); else desenharMapa(); }
    });

    function mostrarResultadoTeste() {
        const nivel = sessao.nivel;
        const passou = sessao.certas >= MINIMO_PARA_PASSAR;
        const seguinte = NIVEIS[NIVEIS.indexOf(nivel) + 1];

        const circulo = $("res-nivel");
        circulo.textContent = nivel;
        circulo.className = "resultado-nivel " + (passou ? "resultado-passou" : "resultado-chumbou");
        $("res-pontos").textContent = "Acertaste " + sessao.certas + " de " + sessao.lista.length + " (mínimo: " + MINIMO_PARA_PASSAR + ")";

        $("res-certificado").hidden = !passou;
        const titulo = $("res-titulo");
        const texto = $("res-texto");
        const botao = $("res-botao");

        if (passou) {
            const primeiraVez = progresso.concluidos.indexOf(nivel) === -1;
            if (primeiraVez) {
                progresso.concluidos.push(nivel);
                progresso.xp += XP_PASSAR_NIVEL;
            }
            if (seguinte && NIVEIS.indexOf(seguinte) > NIVEIS.indexOf(progresso.desbloqueado)) progresso.desbloqueado = seguinte;

            if (seguinte) {
                titulo.textContent = "Parabéns! Passaste o " + nivel + " 🎉";
                texto.textContent = (primeiraVez ? "Ganhaste +" + XP_PASSAR_NIVEL + " XP e desbloqueaste" : "Já tinhas desbloqueado") + " o nível " + seguinte + ". Tens 40 exercícios novos à tua espera.";
                botao.textContent = "Começar o " + seguinte;
                botao.onclick = function () { comecarRonda(seguinte); };
            } else {
                titulo.textContent = "Concluíste o percurso completo! 🏆";
                texto.textContent = "Passaste o teste do C2 em " + nomeLingua + ". Estás pronto para um exame oficial de nível C2.";
                botao.textContent = "Ver os exames oficiais";
                botao.onclick = function () { window.location.href = "exames.html"; };
            }
            celebrar();
        } else {
            titulo.textContent = "Ainda não foi desta.";
            texto.textContent = "Não faz mal! Preparámos uma nova ronda de 40 exercícios do " + nivel + ", com prioridade para os que ainda não viste. Os que erraste ficaram no caderno de erros.";
            botao.textContent = "Começar nova ronda do " + nivel;
            botao.onclick = function () { comecarRonda(nivel); };
        }
        guardarProgresso();

        const caixa = $("res-erros");
        caixa.innerHTML = "";
        if (sessao.erros.length) {
            const h = document.createElement("h3");
            h.textContent = "Correção das respostas erradas";
            caixa.appendChild(h);
            caixa.appendChild(listaErros(sessao.erros));
        }
        mostrarEcra("resultado");
    }

    // Confetis em CSS (não aparecem se o utilizador preferir menos animações)
    function celebrar() {
        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const caixa = $("confetis");
        caixa.innerHTML = "";
        const cores = ["#2d7a55", "#2471a3", "#8e5bb5", "#c0392b", "#e07a5f", "#f2c94c"];
        for (let i = 0; i < 60; i++) {
            const c = document.createElement("span");
            c.className = "confeti";
            c.style.left = Math.random() * 100 + "%";
            c.style.backgroundColor = cores[i % cores.length];
            c.style.animationDelay = Math.random() * 0.6 + "s";
            c.style.animationDuration = 2 + Math.random() * 1.5 + "s";
            c.style.transform = "rotate(" + Math.random() * 360 + "deg)";
            caixa.appendChild(c);
        }
        setTimeout(function () { caixa.innerHTML = ""; }, 4500);
    }

    $("res-mapa").addEventListener("click", function () { desenharMapa(); });
    $("fim-mapa").addEventListener("click", function () { desenharMapa(); });


    /* ---------- 11. Teclado e arranque ---------- */
    // 1, 2, 3 respondem; Enter avança; P pede pista
    document.addEventListener("keydown", function (evento) {
        if (ecras.exercicio.hidden || evento.ctrlKey || evento.metaKey || evento.altKey) return;
        if (document.activeElement && document.activeElement.tagName === "INPUT") return;
        const tecla = evento.key.toLowerCase();
        const botoes = document.querySelectorAll("#ex-opcoes .ex-opcao");
        const i = { "1": 0, "2": 1, "3": 2 }[tecla];
        if (i !== undefined && !$("ex-opcoes").hidden && botoes[i] && !botoes[i].disabled) botoes[i].click();
        else if (tecla === "p" && !$("ex-pista").hidden && !$("ex-pista").disabled) $("ex-pista").click();
    });

    // Sem voz no navegador: esconde o aviso de compreensão oral
    if (!temVoz) $("aviso-sem-voz").hidden = false;

    desenharMapa(true);

})();
