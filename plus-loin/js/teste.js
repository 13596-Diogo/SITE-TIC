/* =========================================================
   PLUS LOIN — Teste de nível
   ---------------------------------------------------------
   20 perguntas: 5 de cada nível (B1 → C2), de 6 tipos
   diferentes, criadas a partir do banco de exercícios.
   Não há correção durante o teste. No fim:
     - o nível recomendado para começar;
     - os acertos por nível e por tipo de exercício;
     - a revisão das respostas erradas.
   O nível fica guardado e desbloqueia a zona de exercícios.
   ========================================================= */

(function () {
    const M = window.PlusLoinMotor;
    const raiz = document.getElementById("teste-nivel");
    if (!M || !raiz) return;

    const NIVEIS = ["B1", "B2", "C1", "C2"];
    const POR_NIVEL = 5;
    const MINIMO_NIVEL = 3;                 // 3 em 5 para "dominar" um nível
    const lingua = document.body.dataset.lingua;
    const CHAVE_RESULTADO = "plusloin-teste-" + lingua;

    const $ = function (id) { return document.getElementById(id); };
    const ecras = { inicio: $("tn-inicio"), pergunta: $("tn-pergunta"), resultado: $("tn-resultado") };

    let perguntas = [];
    let indice = 0;
    let respostas = [];
    let inicio = 0;

    function mostrar(nome) {
        Object.keys(ecras).forEach(function (k) { ecras[k].hidden = k !== nome; });
        raiz.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // 5 perguntas por nível, com tipos variados
    function montarTeste() {
        let lista = [];
        NIVEIS.forEach(function (nivel) {
            const t = M.criarItens(nivel);
            const oralOuOrdem = M.temVoz && Math.random() < 0.5 && t.ouvir.length ? t.ouvir : t.ordenar;
            const vocab = Math.random() < 0.5 ? t.significado : t.traducao;
            const grupo = M.sortear(t.escolha, 2)
                .concat(M.sortear(vocab, 1))
                .concat(M.sortear(t.escrever, 1))
                .concat(M.sortear(oralOuOrdem.length ? oralOuOrdem : t.escolha, 1));
            lista = lista.concat(M.baralhar(grupo));
        });
        return lista;
    }

    function comecar() {
        perguntas = montarTeste();
        indice = 0;
        respostas = [];
        inicio = Date.now();
        mostrar("pergunta");
        desenharPergunta();
    }

    function desenharPergunta() {
        const item = perguntas[indice];
        const nivelAtual = item.nivel;
        $("tn-contador").textContent = "Pergunta " + (indice + 1) + " de " + perguntas.length;
        $("tn-nivel").textContent = "Secção " + nivelAtual;
        $("tn-nivel").className = "etiqueta etiqueta-" + nivelAtual.toLowerCase();
        $("tn-barra").style.width = (indice / perguntas.length) * 100 + "%";
        $("tn-seguinte").hidden = true;
        $("tn-nao-sei").hidden = false;

        M.desenhar($("tn-cartao"), item, function (acertou, dada) {
            respostas[indice] = { item: item, acertou: acertou, dada: dada };
            $("tn-nao-sei").hidden = true;
            $("tn-seguinte").hidden = false;
            $("tn-seguinte").textContent = indice + 1 < perguntas.length ? "Seguinte →" : "Ver o meu nível";
            $("tn-seguinte").focus({ preventScroll: true });
        });
    }

    $("tn-comecar").addEventListener("click", comecar);
    $("tn-repetir").addEventListener("click", comecar);

    $("tn-nao-sei").addEventListener("click", function () {
        respostas[indice] = { item: perguntas[indice], acertou: false, dada: "(não sei)" };
        avancar();
    });

    $("tn-seguinte").addEventListener("click", avancar);

    function avancar() {
        indice++;
        if (indice < perguntas.length) desenharPergunta();
        else mostrarResultado();
    }

    /* ---------- Resultado ---------- */
    const TEXTOS = {
        B1: "Começa pelo B1: consolida os tempos do passado, as condicionais e o vocabulário do dia a dia.",
        B2: "Já dominas o B1. Começa pelo B2: voz passiva, conjuntivo e conectores vão fazer-te avançar.",
        C1: "Já dominas o B2. Começa pelo C1: inversões, colocações e textos autênticos são o teu próximo passo.",
        C2: "Excelente! Dominas até ao C1. Começa pelo C2 e prepara um exame de nível avançado."
    };

    function mostrarResultado() {
        const porNivel = {};
        const porTipo = {};
        NIVEIS.forEach(function (n) { porNivel[n] = 0; });
        respostas.forEach(function (r) {
            if (r.acertou) porNivel[r.item.nivel]++;
            const t = porTipo[r.item.modo] || (porTipo[r.item.modo] = { certas: 0, total: 0 });
            t.total++;
            if (r.acertou) t.certas++;
        });

        // O nível recomendado é o primeiro que ainda não domina
        let recomendado = "C2";
        for (let i = 0; i < NIVEIS.length; i++) {
            if (porNivel[NIVEIS[i]] < MINIMO_NIVEL) { recomendado = NIVEIS[i]; break; }
        }
        const total = respostas.filter(function (r) { return r.acertou; }).length;

        $("tn-res-nivel").textContent = recomendado;
        $("tn-res-nivel").className = "resultado-nivel resultado-" + recomendado.toLowerCase();
        $("tn-res-pontos").textContent = "Acertaste " + total + " de " + respostas.length + " perguntas em " + Math.max(1, Math.round((Date.now() - inicio) / 60000)) + " min.";
        $("tn-res-texto").textContent = TEXTOS[recomendado];
        $("tn-res-exercicios").textContent = "Começar os exercícios do " + recomendado;

        // Barras por nível
        const niveis = $("tn-res-niveis");
        niveis.innerHTML = "";
        NIVEIS.forEach(function (n) {
            const linha = document.createElement("div");
            linha.className = "fim-tipo";
            const pct = (porNivel[n] / POR_NIVEL) * 100;
            linha.innerHTML = '<span class="fim-tipo-nome"><span class="etiqueta etiqueta-' + n.toLowerCase() + '">' + n + '</span> ' +
                (porNivel[n] >= MINIMO_NIVEL ? "dominado ✓" : "a trabalhar") + '</span><div class="barra"><div class="barra-preenchida" style="width:' + pct + '%"></div></div><span class="fim-tipo-valor">' + porNivel[n] + "/" + POR_NIVEL + "</span>";
            niveis.appendChild(linha);
        });

        // Por tipo de exercício
        const tipos = $("tn-res-tipos");
        tipos.innerHTML = "";
        Object.keys(porTipo).forEach(function (t) {
            const d = porTipo[t];
            const li = document.createElement("li");
            li.textContent = M.ROTULOS[t] + ": " + d.certas + "/" + d.total;
            tipos.appendChild(li);
        });

        // Revisão das erradas
        const revisao = $("tn-res-erros");
        revisao.innerHTML = "";
        const erradas = respostas.filter(function (r) { return !r.acertou; });
        if (erradas.length) {
            const h = document.createElement("h3");
            h.textContent = "Revisão das respostas erradas (" + erradas.length + ")";
            revisao.appendChild(h);
            const ul = document.createElement("ul");
            ul.className = "lista-erros";
            erradas.forEach(function (r) {
                const li = document.createElement("li");
                const p1 = document.createElement("p");
                p1.textContent = "[" + r.item.nivel + "] " + (r.item.enunciado || "(compreensão oral)");
                const p2 = document.createElement("p");
                p2.className = "texto-suave";
                p2.textContent = "Respondeste: " + r.dada + " · Certa: " + r.item.certa + " — " + r.item.explicacao;
                li.appendChild(p1);
                li.appendChild(p2);
                ul.appendChild(li);
            });
            revisao.appendChild(ul);
        }

        // Guardar: desbloqueia o nível na zona de exercícios
        try {
            localStorage.setItem("plusloin-nivel-" + lingua, recomendado);
            localStorage.setItem(CHAVE_RESULTADO, JSON.stringify({ nivel: recomendado, total: total, data: new Date().toLocaleDateString("pt-PT") }));
        } catch (erro) { /* ignorar */ }

        mostrar("resultado");
    }

    // Último resultado guardado
    try {
        const anterior = JSON.parse(localStorage.getItem(CHAVE_RESULTADO));
        if (anterior) {
            $("tn-anterior").textContent = "O teu último resultado (" + anterior.data + "): nível " + anterior.nivel + " · " + anterior.total + "/20 certas.";
            $("tn-anterior").hidden = false;
        }
    } catch (erro) { /* ignorar */ }
})();
