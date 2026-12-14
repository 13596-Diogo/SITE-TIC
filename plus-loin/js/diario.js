/* =========================================================
   PLUS LOIN — Palavra do dia e desafio diário
   ---------------------------------------------------------
   Na página inicial de cada língua:
   - Palavra do dia: escolhida a partir da data, por isso é a
     mesma para toda a gente durante o dia e muda à meia-noite.
   - Desafio diário: 5 exercícios rápidos (motor partilhado).
     Ao terminar, ganha XP e conta para os dias seguidos.
   ========================================================= */

(function () {
    const banco = window.PLUSLOIN_EXERCICIOS;
    const M = window.PlusLoinMotor;
    const zona = document.getElementById("hoje");
    if (!banco || !M || !zona) return;

    const lingua = document.body.dataset.lingua;
    const codigo = document.body.dataset.linguaCodigo || "en";
    const NIVEIS = ["B1", "B2", "C1", "C2"];
    const XP_DESAFIO = 20;
    const $ = function (id) { return document.getElementById(id); };

    /* ---------- Data de hoje e número "aleatório" fixo para o dia ---------- */
    function hoje() {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }

    function semente(texto) {
        let h = 0;
        for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
        return h;
    }

    // Gerador pseudoaleatório com semente (o mesmo dia dá sempre os mesmos resultados)
    function gerador(s) {
        return function () {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 4294967296;
        };
    }

    /* ---------- Palavra do dia ---------- */
    const todas = [];
    NIVEIS.forEach(function (n) {
        banco[n].vocabulario.forEach(function (p) { todas.push({ palavra: p[0], traducao: p[1], nivel: n }); });
    });
    const palavra = todas[semente(hoje() + lingua) % todas.length];

    $("pdd-palavra").textContent = palavra.palavra;
    $("pdd-traducao").textContent = palavra.traducao;
    $("pdd-nivel").textContent = palavra.nivel;
    $("pdd-nivel").className = "etiqueta etiqueta-" + palavra.nivel.toLowerCase();
    $("pdd-data").textContent = new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" });
    if (window.PlusLoinVoz && window.PlusLoinVoz.podeFalar()) {
        $("pdd-ouvir").appendChild(window.PlusLoinVoz.criarBotao(palavra.palavra, codigo, "Ouvir: " + palavra.palavra));
    }
    $("pdd-mostrar").addEventListener("click", function () {
        $("pdd-traducao").hidden = false;
        $("pdd-mostrar").hidden = true;
    });

    /* ---------- Desafio diário ---------- */
    const CHAVE = "plusloin-desafio-" + lingua;

    function lerDesafios() {
        try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (erro) { return {}; }
    }

    function guardarDesafio(certas) {
        const d = lerDesafios();
        d[hoje()] = certas;
        try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (erro) { /* ignorar */ }
    }

    // Dias seguidos com o desafio feito
    function sequencia() {
        const d = lerDesafios();
        let n = 0;
        const dia = new Date();
        if (d[hoje()] === undefined) dia.setDate(dia.getDate() - 1);   // ainda pode fazer o de hoje
        while (true) {
            const chave = dia.getFullYear() + "-" + String(dia.getMonth() + 1).padStart(2, "0") + "-" + String(dia.getDate()).padStart(2, "0");
            if (d[chave] === undefined) break;
            n++;
            dia.setDate(dia.getDate() - 1);
        }
        return n;
    }

    // Soma XP ao progresso da zona de exercícios
    function darXp() {
        try {
            const chave = "plusloin-progresso-" + lingua;
            const p = JSON.parse(localStorage.getItem(chave)) || { desbloqueado: "B1", concluidos: [], rondas: {}, vistos: {}, erros: {} };
            p.xp = (p.xp || 0) + XP_DESAFIO;
            localStorage.setItem(chave, JSON.stringify(p));
        } catch (erro) { /* ignorar */ }
    }

    function nivelDoAluno() {
        try {
            const p = JSON.parse(localStorage.getItem("plusloin-progresso-" + lingua));
            return (p && p.desbloqueado) || localStorage.getItem("plusloin-nivel-" + lingua) || "B1";
        } catch (erro) { return "B1"; }
    }

    function mostrarEstado() {
        const feito = lerDesafios()[hoje()];
        const seq = sequencia();
        $("desafio-sequencia").textContent = seq ? "🔥 " + seq + (seq === 1 ? " dia seguido" : " dias seguidos") : "";
        if (feito !== undefined) {
            $("desafio-inicio").hidden = true;
            $("desafio-jogo").hidden = true;
            $("desafio-fim").hidden = false;
            $("desafio-resultado").textContent = "Fizeste o desafio de hoje: " + feito + "/5 certas.";
        } else {
            $("desafio-inicio").hidden = false;
            $("desafio-fim").hidden = true;
            $("desafio-nivel").textContent = nivelDoAluno();
        }
    }

    let lista = [];
    let indice = 0;
    let certas = 0;

    $("desafio-comecar").addEventListener("click", function () {
        const nivel = nivelDoAluno();
        const tipos = M.criarItens(nivel);
        const aleatorio = gerador(semente(hoje() + lingua + "desafio"));
        const escolher = function (l) { return l.length ? l[Math.floor(aleatorio() * l.length)] : null; };
        lista = [escolher(tipos.escolha), escolher(tipos.significado), escolher(tipos.traducao), escolher(tipos.escrever), escolher(tipos.ordenar.length ? tipos.ordenar : tipos.escolha)]
            .filter(Boolean);
        indice = 0;
        certas = 0;
        $("desafio-inicio").hidden = true;
        $("desafio-jogo").hidden = false;
        desenhar();
    });

    function desenhar() {
        $("desafio-contador").textContent = "Exercício " + (indice + 1) + " de " + lista.length;
        $("desafio-barra").style.width = (indice / lista.length) * 100 + "%";
        $("desafio-seguinte").hidden = true;
        $("desafio-feedback").hidden = true;
        const item = lista[indice];
        M.desenhar($("desafio-cartao"), item, function (acertou) {
            if (acertou) certas++;
            const f = $("desafio-feedback");
            f.className = "ex-feedback " + (acertou ? "ex-feedback-certo" : "ex-feedback-errado");
            f.textContent = (acertou ? "Certo! " : "Resposta certa: " + item.certa + ". ") + item.explicacao;
            f.hidden = false;
            $("desafio-seguinte").hidden = false;
            $("desafio-seguinte").textContent = indice + 1 < lista.length ? "Seguinte →" : "Terminar";
            $("desafio-seguinte").focus({ preventScroll: true });
        });
    }

    $("desafio-seguinte").addEventListener("click", function () {
        indice++;
        if (indice < lista.length) {
            desenhar();
        } else {
            guardarDesafio(certas);
            darXp();
            mostrarEstado();
            $("desafio-resultado").textContent = "Desafio concluído: " + certas + "/" + lista.length + " certas · +" + XP_DESAFIO + " XP. Volta amanhã para um novo desafio!";
        }
    });

    mostrarEstado();
})();
