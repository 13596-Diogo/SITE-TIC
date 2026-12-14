/* =========================================================
   PLUS LOIN — O meu progresso (conquistas e certificados)
   ---------------------------------------------------------
   Junta o progresso guardado de todas as línguas:
   1. Resumo geral (XP, níveis, exercícios, precisão)
   2. Progresso por língua
   3. Conquistas (medalhas desbloqueadas pelos objetivos)
   4. Certificados para imprimir (um por nível concluído)
   ========================================================= */

(function () {
    const raiz = document.getElementById("meu-progresso");
    if (!raiz) return;

    const $ = function (id) { return document.getElementById(id); };
    const NIVEIS = ["B1", "B2", "C1", "C2"];
    const UNIDADES = ["tempos", "conjuntivo", "passiva", "conectores"];
    const NOMES_NIVEIS = { B1: "Limiar", B2: "Vantagem", C1: "Autonomia", C2: "Mestria" };

    // Línguas (vêm dos atributos data- dos cartões gerados no HTML)
    const linguas = Array.from(document.querySelectorAll("[data-lingua-cartao]")).map(function (el) {
        return { pasta: el.dataset.linguaCartao, nome: el.dataset.nome, bandeira: el.dataset.bandeira, cartao: el };
    });

    function ler(chave) {
        try { return JSON.parse(localStorage.getItem(chave)); } catch (erro) { return null; }
    }

    /* ---------- Recolher os dados ---------- */
    const dados = linguas.map(function (l) {
        const p = ler("plusloin-progresso-" + l.pasta) || {};
        const exames = ler("plusloin-exames-" + l.pasta) || [];
        const desafios = ler("plusloin-desafio-" + l.pasta) || {};
        const fichas = UNIDADES.map(function (u) {
            const f = ler("plusloin-livro-" + l.pasta + "-" + u);
            return f && f.melhor ? f.melhor : null;
        });
        let nivelTeste = null;
        try { nivelTeste = localStorage.getItem("plusloin-nivel-" + l.pasta); } catch (erro) { /* ignorar */ }
        return {
            lingua: l,
            xp: p.xp || 0,
            concluidos: p.concluidos || [],
            desbloqueado: p.desbloqueado || nivelTeste || null,
            respondidas: (p.totais && p.totais.respondidas) || 0,
            certas: (p.totais && p.totais.certas) || 0,
            dias: (p.dias && p.dias.seguidos) || 0,
            exames: exames,
            desafios: Object.keys(desafios).length,
            fichas: fichas,
            usada: !!(p.xp || p.totais || exames.length || Object.keys(desafios).length || nivelTeste || fichas.some(Boolean))
        };
    });

    const total = {
        xp: dados.reduce(function (s, d) { return s + d.xp; }, 0),
        niveis: dados.reduce(function (s, d) { return s + d.concluidos.length; }, 0),
        respondidas: dados.reduce(function (s, d) { return s + d.respondidas; }, 0),
        certas: dados.reduce(function (s, d) { return s + d.certas; }, 0),
        dias: Math.max.apply(null, dados.map(function (d) { return d.dias; }).concat(0)),
        desafios: dados.reduce(function (s, d) { return s + d.desafios; }, 0),
        linguasUsadas: dados.filter(function (d) { return d.usada; }).length,
        examesPassados: dados.reduce(function (s, d) { return s + d.exames.filter(function (e) { return e.passou; }).length; }, 0),
        gramaticaCompleta: dados.some(function (d) { return d.fichas.every(function (f) { return f && f.certas / f.total >= 0.7; }); }),
        c2: dados.some(function (d) { return d.concluidos.indexOf("C2") !== -1; })
    };
    const precisao = total.respondidas ? Math.round((total.certas / total.respondidas) * 100) : 0;

    /* ---------- 1. Resumo ---------- */
    $("total-xp").textContent = total.xp;
    $("total-niveis").textContent = total.niveis;
    $("total-exercicios").textContent = total.respondidas;
    $("total-precisao").textContent = total.respondidas ? precisao + "%" : "—";
    $("sem-progresso").hidden = total.linguasUsadas > 0;

    /* ---------- 2. Por língua ---------- */
    dados.forEach(function (d) {
        const c = d.lingua.cartao;
        const fichasFeitas = d.fichas.filter(Boolean).length;
        const ultimoExame = d.exames[0];
        c.querySelector("[data-campo='nivel']").textContent = d.desbloqueado || "—";
        c.querySelector("[data-campo='xp']").textContent = d.xp;
        c.querySelector("[data-campo='fichas']").textContent = fichasFeitas + "/4";
        c.querySelector("[data-campo='exame']").textContent = ultimoExame ? ultimoExame.total + "/100" : "—";
        const selos = c.querySelector("[data-campo='niveis']");
        NIVEIS.forEach(function (n) {
            const s = document.createElement("span");
            const feito = d.concluidos.indexOf(n) !== -1;
            s.className = "selo-nivel" + (feito ? " selo-feito etiqueta-" + n.toLowerCase() : "");
            s.textContent = (feito ? "✓ " : "") + n;
            s.title = feito ? "Nível concluído" : "Ainda não concluído";
            selos.appendChild(s);
        });
        c.classList.toggle("lingua-por-comecar", !d.usada);
    });

    /* ---------- 3. Conquistas ---------- */
    const CONQUISTAS = [
        { icone: "👣", nome: "Primeiros passos", texto: "Responde ao primeiro exercício", atual: total.respondidas, meta: 1 },
        { icone: "💯", nome: "Cem à primeira", texto: "Responde a 100 exercícios", atual: total.respondidas, meta: 100 },
        { icone: "🏋️", nome: "Treino de campeão", texto: "Responde a 1000 exercícios", atual: total.respondidas, meta: 1000 },
        { icone: "⭐", nome: "Colecionador de XP", texto: "Junta 1000 XP", atual: total.xp, meta: 1000 },
        { icone: "🔥", nome: "Semana de fogo", texto: "Pratica 7 dias seguidos", atual: total.dias, meta: 7 },
        { icone: "⚡", nome: "Desafiador", texto: "Faz 7 desafios diários", atual: total.desafios, meta: 7 },
        { icone: "🎯", nome: "Pontaria", texto: "Mantém 80% de acertos (com pelo menos 50 respostas)", atual: total.respondidas >= 50 ? precisao : 0, meta: 80 },
        { icone: "🔓", nome: "Nível superado", texto: "Passa no teste final de um nível", atual: total.niveis, meta: 1 },
        { icone: "🌍", nome: "Poliglota", texto: "Pratica 3 línguas diferentes", atual: total.linguasUsadas, meta: 3 },
        { icone: "📐", nome: "Gramático", texto: "Tira 70% ou mais nas 4 fichas de gramática de uma língua", atual: total.gramaticaCompleta ? 1 : 0, meta: 1 },
        { icone: "🎓", nome: "Pronto para o exame", texto: "Passa num simulador de exame", atual: total.examesPassados, meta: 1 },
        { icone: "👑", nome: "Mestria", texto: "Conclui o nível C2 numa língua", atual: total.c2 ? 1 : 0, meta: 1 }
    ];

    const grelha = $("conquistas");
    let desbloqueadas = 0;
    CONQUISTAS.forEach(function (q) {
        const feita = q.atual >= q.meta;
        if (feita) desbloqueadas++;
        const el = document.createElement("div");
        el.className = "conquista" + (feita ? " conquista-feita" : "");
        const pct = Math.min(100, Math.round((q.atual / q.meta) * 100));
        el.innerHTML = '<span class="conquista-icone" aria-hidden="true"></span><div><strong></strong><span class="conquista-texto"></span>' +
            (feita ? '<span class="conquista-estado">Desbloqueada ✓</span>' : '<div class="barra"><div class="barra-preenchida" style="width:' + pct + '%"></div></div>') + "</div>";
        el.querySelector(".conquista-icone").textContent = q.icone;
        el.querySelector("strong").textContent = q.nome;
        el.querySelector(".conquista-texto").textContent = q.texto;
        grelha.appendChild(el);
    });
    $("conquistas-contador").textContent = desbloqueadas + " de " + CONQUISTAS.length + " desbloqueadas";

    /* ---------- 4. Certificados ---------- */
    const campoNome = $("cert-nome");
    try { campoNome.value = localStorage.getItem("plusloin-nome") || ""; } catch (erro) { /* ignorar */ }
    campoNome.addEventListener("input", function () {
        try { localStorage.setItem("plusloin-nome", campoNome.value.trim()); } catch (erro) { /* ignorar */ }
        if (!$("certificado").hidden) $("cert-aluno").textContent = campoNome.value.trim() || "O teu nome";
    });

    const listaCert = $("certificados-lista");
    let n = 0;
    dados.forEach(function (d) {
        d.concluidos.slice().sort().forEach(function (nivel) {
            n++;
            const b = document.createElement("button");
            b.type = "button";
            b.className = "cartao certificado-mini";
            b.innerHTML = '<img src="img/bandeiras/' + d.lingua.bandeira + '.svg" alt="" class="bandeira" width="21" height="14"> <strong></strong><span class="etiqueta etiqueta-' + nivel.toLowerCase() + '">' + nivel + "</span><span class=\"texto-suave\">Ver e imprimir →</span>";
            b.querySelector("strong").textContent = d.lingua.nome;
            b.addEventListener("click", function () { abrirCertificado(d.lingua, nivel); });
            listaCert.appendChild(b);
        });
    });
    $("sem-certificados").hidden = n > 0;

    function abrirCertificado(lingua, nivel) {
        if (!campoNome.value.trim()) {
            campoNome.focus();
            $("cert-aviso").hidden = false;
            return;
        }
        $("cert-aviso").hidden = true;
        $("cert-aluno").textContent = campoNome.value.trim();
        $("cert-lingua").textContent = lingua.nome.toLowerCase();
        $("cert-nivel").textContent = nivel;
        $("cert-nivel-nome").textContent = NOMES_NIVEIS[nivel];
        $("cert-data").textContent = new Date().toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
        $("cert-bandeira").src = "img/bandeiras/" + lingua.bandeira + ".svg";
        $("certificado").hidden = false;
        $("certificado").scrollIntoView({ behavior: "smooth", block: "center" });
    }

    $("cert-imprimir").addEventListener("click", function () {
        document.body.classList.add("a-imprimir-certificado");
        window.print();
        setTimeout(function () { document.body.classList.remove("a-imprimir-certificado"); }, 500);
    });
    $("cert-fechar").addEventListener("click", function () { $("certificado").hidden = true; });
})();
