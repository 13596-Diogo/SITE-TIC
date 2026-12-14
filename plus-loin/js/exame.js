/* =========================================================
   PLUS LOIN — Simulador de exame
   ---------------------------------------------------------
   4 partes, 25 pontos cada (total 100; passa com 60):
     1. Compreensão escrita  → perguntas sobre um artigo
     2. Compreensão oral     → entrevista lida pela síntese de voz
                               (no máximo 2 audições)
     3. Uso da língua        → 12 exercícios do motor (6 tipos)
     4. Produção escrita     → texto + autoavaliação (0–5 × 4 critérios)
   Cronómetro opcional de 45 minutos. As tentativas ficam guardadas.
   ========================================================= */

(function () {
    const M = window.PlusLoinMotor;
    const raiz = document.getElementById("simulador");
    if (!M || !raiz) return;

    const lingua = document.body.dataset.lingua;
    const CHAVE_HISTORICO = "plusloin-exames-" + lingua;
    const DURACAO = 45 * 60;               // segundos
    const PERGUNTAS_USO = 12;
    const NOTA_MINIMA = 60;
    const MAX_AUDICOES = 2;

    const $ = function (id) { return document.getElementById(id); };
    const ecras = { inicio: $("sim-inicio"), exame: $("sim-exame"), avaliar: $("sim-avaliar"), resultado: $("sim-resultado") };
    const partes = raiz.querySelectorAll(".sim-parte");

    let estado = null;
    let relogio = null;

    function mostrar(nome) {
        Object.keys(ecras).forEach(function (k) { ecras[k].hidden = k !== nome; });
        raiz.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* ---------- Começar ---------- */
    // Sugere o nível do percurso de exercícios
    try {
        const p = JSON.parse(localStorage.getItem("plusloin-progresso-" + lingua));
        const t = localStorage.getItem("plusloin-nivel-" + lingua);
        const sugerido = (p && p.desbloqueado) || t;
        if (sugerido) $("sim-nivel").value = sugerido;
    } catch (erro) { /* ignorar */ }

    /* ---------- Plano gratuito: 1 simulação por semana (js/plano.js) ---------- */
    const PLANO = window.PlusLoinPlano;
    function desenharUsoPlano() {
        if (!PLANO || !$("sim-uso")) return;
        const texto = PLANO.textoUso("simulador");
        $("sim-uso").hidden = !texto;
        $("sim-uso").innerHTML = texto ? "⏳ " + texto + ' <a href="' + PLANO.RAIZ + 'planos.html">Ver o Premium</a>' : "";
    }
    desenharUsoPlano();

    $("sim-comecar").addEventListener("click", function () {
        if (PLANO && !PLANO.usar("simulador")) {
            const d = PLANO.diasAteLivre("simulador");
            return PLANO.paywall({
                titulo: "Já fizeste a simulação desta semana",
                texto: "No plano gratuito podes fazer 1 simulação de exame por semana. A próxima fica disponível daqui a " + d + (d === 1 ? " dia" : " dias") + ". Com o Premium, fazes as que quiseres."
            });
        }
        desenharUsoPlano();
        const nivel = $("sim-nivel").value;
        const tipos = M.criarItens(nivel);
        const uso = M.baralhar(
            M.sortear(tipos.escolha, 5)
                .concat(M.sortear(tipos.significado, 2))
                .concat(M.sortear(tipos.traducao, 2))
                .concat(M.sortear(tipos.escrever, 2))
                .concat(M.sortear(tipos.ordenar.length ? tipos.ordenar : tipos.escolha, 1))
        ).slice(0, PERGUNTAS_USO);

        estado = {
            nivel: nivel,
            parte: 1,
            uso: uso,
            usoIndice: 0,
            usoRespostas: [],
            audicoes: 0,
            inicio: Date.now(),
            restante: DURACAO,
            comTempo: $("sim-cronometro").checked,
            revisao: false
        };

        // Limpar respostas de uma tentativa anterior
        raiz.querySelectorAll(".sim-parte input[type='radio']").forEach(function (r) { r.checked = false; r.disabled = false; });
        raiz.querySelectorAll(".sim-parte .item").forEach(function (it) {
            it.classList.remove("certo", "errado", "vazio");
            it.querySelector(".item-correcao").hidden = true;
        });
        $("sim-escrita").value = "";
        $("sim-escrita").disabled = false;
        contarPalavras();
        $("sim-ouvir").disabled = false;
        $("sim-ouvir-restantes").textContent = "Audições restantes: " + MAX_AUDICOES;
        $("sim-ouvir-estado").textContent = "Carrega no botão para ouvir";
        $("sim-transcricao-caixa").hidden = M.temVoz;
        $("sim-transcricao-caixa").open = false;
        $("sim-aviso").textContent = "";

        $("sim-tempo").hidden = !estado.comTempo;
        if (estado.comTempo) iniciarRelogio();

        irParaParte(1);
        desenharUso();
        mostrar("exame");
    });

    /* ---------- Cronómetro ---------- */
    function formatar(segundos) {
        const m = Math.floor(segundos / 60);
        const s = segundos % 60;
        return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    }

    function iniciarRelogio() {
        clearInterval(relogio);
        $("sim-tempo").textContent = "⏱ " + formatar(estado.restante);
        relogio = setInterval(function () {
            estado.restante--;
            $("sim-tempo").textContent = "⏱ " + formatar(Math.max(0, estado.restante));
            $("sim-tempo").classList.toggle("sim-tempo-pouco", estado.restante <= 300);
            if (estado.restante <= 0) {
                clearInterval(relogio);
                $("sim-aviso").textContent = "⏰ O tempo acabou! O exame foi entregue automaticamente.";
                entregar();
            }
        }, 1000);
    }

    /* ---------- Navegação entre partes ---------- */
    function irParaParte(n) {
        estado.parte = n;
        partes.forEach(function (p) { p.hidden = Number(p.dataset.parte) !== n; });
        raiz.querySelectorAll("#sim-passos li").forEach(function (li) {
            const p = Number(li.dataset.parte);
            li.classList.toggle("atual", p === n);
            li.classList.toggle("feito", parteRespondida(p) && p !== n);
        });
        $("sim-anterior").disabled = n === 1;
        $("sim-seguinte").hidden = n === 4;
        $("sim-entregar").hidden = n !== 4;
        $("sim-entregar").textContent = estado.revisao ? "Voltar ao resultado" : "Entregar o exame";
        raiz.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function parteRespondida(n) {
        if (n === 1 || n === 2) {
            const itens = raiz.querySelectorAll('.sim-parte[data-parte="' + n + '"] .item');
            return Array.from(itens).every(function (it) { return it.querySelector("input:checked"); });
        }
        if (n === 3) return estado.usoIndice >= estado.uso.length;
        return $("sim-escrita").value.trim().split(/\s+/).length >= 30;
    }

    $("sim-anterior").addEventListener("click", function () { irParaParte(Math.max(1, estado.parte - 1)); });
    $("sim-seguinte").addEventListener("click", function () { irParaParte(Math.min(4, estado.parte + 1)); });
    raiz.querySelectorAll("#sim-passos li").forEach(function (li) {
        li.querySelector("button").addEventListener("click", function () { irParaParte(Number(li.dataset.parte)); });
    });
    raiz.addEventListener("change", function () { if (estado) irParaPassos(); });

    function irParaPassos() {
        raiz.querySelectorAll("#sim-passos li").forEach(function (li) {
            const p = Number(li.dataset.parte);
            li.classList.toggle("feito", parteRespondida(p) && p !== estado.parte);
        });
    }

    /* ---------- Parte 2: audição ---------- */
    const VOZES = { en: "en-GB", fr: "fr-FR", es: "es-ES", de: "de-DE", it: "it-IT" };

    $("sim-ouvir").addEventListener("click", function () {
        if (!M.temVoz || estado.audicoes >= MAX_AUDICOES || window.speechSynthesis.speaking) return;
        estado.audicoes++;
        const restantes = MAX_AUDICOES - estado.audicoes;
        $("sim-ouvir-restantes").textContent = "Audições restantes: " + restantes;
        $("sim-ouvir-estado").textContent = "🎧 A ouvir…";
        $("sim-ouvir").disabled = true;

        const codigo = VOZES[M.codigoLingua];
        const vozes = window.speechSynthesis.getVoices().filter(function (v) {
            return v.lang.replace("_", "-").toLowerCase().indexOf(codigo.slice(0, 2)) === 0;
        });
        const linhas = Array.from(document.querySelectorAll("#sim-transcricao li"));
        window.speechSynthesis.cancel();

        linhas.forEach(function (li, i) {
            const fala = new SpeechSynthesisUtterance(li.querySelector("span").textContent);
            fala.lang = codigo;
            fala.rate = 0.92;
            const falante = Number(li.dataset.falante);
            // Duas "pessoas": vozes diferentes quando existem, ou tons diferentes
            if (vozes.length > 1) fala.voice = vozes[falante % vozes.length];
            else if (vozes.length) fala.voice = vozes[0];
            fala.pitch = falante === 0 ? 1.15 : 0.85;
            if (i === linhas.length - 1) {
                fala.onend = fala.onerror = function () {
                    $("sim-ouvir-estado").textContent = restantes ? "Podes ouvir mais uma vez." : "Já ouviste o diálogo 2 vezes.";
                    $("sim-ouvir").disabled = restantes === 0;
                };
            }
            window.speechSynthesis.speak(fala);
        });
    });

    /* ---------- Parte 3: uso da língua ---------- */
    function desenharUso() {
        const total = estado.uso.length;
        if (estado.usoIndice >= total) {
            $("sim-uso-contador").textContent = "Parte concluída ✓ — avança para a parte 4.";
            $("sim-uso-barra").style.width = "100%";
            $("sim-uso-cartao").innerHTML = '<p class="sim-concluido">✅ Respondeste às ' + total + " perguntas desta parte.</p>";
            $("sim-uso-saltar").hidden = true;
            $("sim-uso-seguinte").hidden = true;
            irParaPassos();
            return;
        }
        $("sim-uso-contador").textContent = "Pergunta " + (estado.usoIndice + 1) + " de " + total + " · nível " + estado.nivel + " · sem correção até ao fim";
        $("sim-uso-barra").style.width = (estado.usoIndice / total) * 100 + "%";
        $("sim-uso-saltar").hidden = false;
        $("sim-uso-seguinte").hidden = true;

        const item = estado.uso[estado.usoIndice];
        M.desenhar($("sim-uso-cartao"), item, function (acertou, dada) {
            estado.usoRespostas[estado.usoIndice] = { item: item, acertou: acertou, dada: dada };
            $("sim-uso-saltar").hidden = true;
            $("sim-uso-seguinte").hidden = false;
            $("sim-uso-seguinte").focus({ preventScroll: true });
        });
    }

    $("sim-uso-seguinte").addEventListener("click", function () { estado.usoIndice++; desenharUso(); });
    $("sim-uso-saltar").addEventListener("click", function () {
        estado.usoRespostas[estado.usoIndice] = { item: estado.uso[estado.usoIndice], acertou: false, dada: "(sem resposta)" };
        estado.usoIndice++;
        desenharUso();
    });

    /* ---------- Parte 4: escrita ---------- */
    function contarPalavras() {
        const campo = $("sim-escrita");
        const texto = campo.value.trim();
        const n = texto ? texto.split(/\s+/).length : 0;
        const limites = campo.dataset.limite.split("-").map(Number);
        const c = $("sim-contador");
        c.textContent = n + (n === 1 ? " palavra" : " palavras") + " · pedido: " + limites[0] + "–" + limites[1];
        c.classList.toggle("dentro", n >= limites[0] && n <= limites[1]);
        c.classList.toggle("fora", n > limites[1]);
        return n;
    }
    $("sim-escrita").addEventListener("input", contarPalavras);

    /* ---------- Entregar ---------- */
    $("sim-entregar").addEventListener("click", function () {
        if (estado.revisao) { mostrar("resultado"); return; }
        // Aviso de partes por responder (dois cliques para confirmar)
        const faltam = [1, 2, 3, 4].filter(function (p) { return !parteRespondida(p); });
        const botao = $("sim-entregar");
        if (faltam.length && botao.dataset.confirmar !== "sim") {
            botao.dataset.confirmar = "sim";
            botao.textContent = "Entregar mesmo assim";
            $("sim-aviso").textContent = "⚠️ Ainda tens partes incompletas: " + faltam.join(", ") + ". Clica outra vez para entregar.";
            setTimeout(function () { botao.dataset.confirmar = ""; botao.textContent = "Entregar o exame"; }, 5000);
            return;
        }
        botao.dataset.confirmar = "";
        botao.textContent = "Entregar o exame";
        entregar();
    });

    function entregar() {
        clearInterval(relogio);
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        estado.duracao = Date.now() - estado.inicio;
        // Perguntas da parte 3 não respondidas contam como erradas
        for (let i = estado.usoIndice; i < estado.uso.length; i++) {
            estado.usoRespostas[i] = estado.usoRespostas[i] || { item: estado.uso[i], acertou: false, dada: "(sem resposta)" };
        }
        const texto = $("sim-escrita").value.trim();
        $("sim-meu-texto").textContent = texto || "(Não escreveste nenhum texto.)";
        desenharGrelha(!texto);
        mostrar("avaliar");
    }

    // Grelha de autoavaliação: 4 critérios de 0 a 5
    function desenharGrelha(vazio) {
        $("sim-grelha").querySelectorAll("fieldset").forEach(function (fs) {
            fs.querySelectorAll(".sim-nota").forEach(function (x) { x.remove(); });
            const linha = document.createElement("div");
            linha.className = "sim-nota";
            for (let v = 0; v <= 5; v++) {
                const label = document.createElement("label");
                label.innerHTML = '<input type="radio" name="sim-' + fs.dataset.criterio + '" value="' + v + '"' + (vazio && v === 0 ? " checked" : "") + (vazio ? " disabled" : "") + "> " + v;
                linha.appendChild(label);
            }
            fs.appendChild(linha);
        });
    }

    $("sim-ver-resultado").addEventListener("click", function () {
        let escrita = 0;
        let falta = false;
        $("sim-grelha").querySelectorAll("fieldset").forEach(function (fs) {
            const marcado = fs.querySelector("input:checked");
            if (!marcado) falta = true;
            else escrita += Number(marcado.value);
        });
        if (falta) {
            $("sim-ver-resultado").textContent = "Dá uma nota a cada critério";
            setTimeout(function () { $("sim-ver-resultado").textContent = "Ver o resultado"; }, 2000);
            return;
        }
        mostrarResultado(escrita);
    });

    /* ---------- Resultado ---------- */
    function corrigirParte(n) {
        let certas = 0;
        const itens = raiz.querySelectorAll('.sim-parte[data-parte="' + n + '"] .item');
        itens.forEach(function (it) {
            const marcado = it.querySelector("input:checked");
            const ok = marcado && marcado.value === it.dataset.certa;
            if (ok) certas++;
            it.classList.remove("certo", "errado", "vazio");
            it.classList.add(ok ? "certo" : marcado ? "errado" : "vazio");
            const c = it.querySelector(".item-correcao");
            c.textContent = ok ? "" : "Resposta certa: " + it.dataset.certa;
            c.hidden = ok;
            it.querySelectorAll("input").forEach(function (r) { r.disabled = true; });
        });
        return { certas: certas, total: itens.length };
    }

    function mostrarResultado(escrita) {
        const p1 = corrigirParte(1);
        const p2 = corrigirParte(2);
        const p3c = estado.usoRespostas.filter(function (r) { return r && r.acertou; }).length;
        const notas = [
            { nome: "📖 Compreensão escrita", pontos: (p1.certas / p1.total) * 25, detalhe: p1.certas + "/" + p1.total },
            { nome: "🎧 Compreensão oral", pontos: (p2.certas / p2.total) * 25, detalhe: p2.certas + "/" + p2.total },
            { nome: "📐 Uso da língua (" + estado.nivel + ")", pontos: (p3c / estado.uso.length) * 25, detalhe: p3c + "/" + estado.uso.length },
            { nome: "✍️ Produção escrita", pontos: (escrita / 20) * 25, detalhe: escrita + "/20" }
        ];
        const total = Math.round(notas.reduce(function (s, n) { return s + n.pontos; }, 0));
        const passou = total >= NOTA_MINIMA;

        $("sim-res-total").textContent = total + " / 100";
        $("sim-res-titulo").textContent = passou ? "Aprovado! 🎉" : "Ainda não foi desta";
        $("sim-res-texto").textContent = (passou
            ? "Com este resultado, estarias bem encaminhado para passar num exame real. "
            : "Precisas de " + NOTA_MINIMA + " pontos para passar. Revê as partes com nota mais baixa e volta a tentar. ") +
            "Duração: " + Math.max(1, Math.round(estado.duracao / 60000)) + " min.";

        const caixa = $("sim-res-partes");
        caixa.innerHTML = "";
        notas.forEach(function (n) {
            const linha = document.createElement("div");
            linha.className = "fim-tipo";
            const pct = (n.pontos / 25) * 100;
            linha.innerHTML = '<span class="fim-tipo-nome"></span><div class="barra"><div class="barra-preenchida" style="width:' + pct + '%"></div></div><span class="fim-tipo-valor">' + Math.round(n.pontos) + "/25</span>";
            linha.querySelector(".fim-tipo-nome").textContent = n.nome + " · " + n.detalhe;
            caixa.appendChild(linha);
        });

        // Erros da parte 3
        const erros = $("sim-res-erros");
        erros.innerHTML = "";
        const errados = estado.usoRespostas.filter(function (r) { return r && !r.acertou; });
        if (errados.length) {
            const h = document.createElement("h3");
            h.textContent = "Parte 3 — correção (" + errados.length + ")";
            erros.appendChild(h);
            const ul = document.createElement("ul");
            ul.className = "lista-erros";
            errados.forEach(function (r) {
                const li = document.createElement("li");
                const a = document.createElement("p");
                a.textContent = r.item.enunciado || "(compreensão oral)";
                const b = document.createElement("p");
                b.className = "texto-suave";
                b.textContent = "Respondeste: " + r.dada + " · Certa: " + r.item.certa + " — " + r.item.explicacao;
                li.appendChild(a);
                li.appendChild(b);
                ul.appendChild(li);
            });
            erros.appendChild(ul);
        }

        guardarTentativa(total, passou);
        desenharHistorico();
        mostrar("resultado");
        if (passou) celebrar();
    }

    // Rever as respostas: volta às partes 1 e 2 já corrigidas
    $("sim-rever").addEventListener("click", function () {
        estado.revisao = true;
        mostrar("exame");
        $("sim-tempo").hidden = true;
        $("sim-transcricao-caixa").hidden = false;
        $("sim-escrita").disabled = true;
        irParaParte(1);
        $("sim-aviso").textContent = "Modo de revisão: as respostas certas estão a verde. A transcrição do áudio já está disponível.";
    });

    $("sim-novo").addEventListener("click", function () {
        mostrar("inicio");
    });

    /* ---------- Histórico ---------- */
    function lerHistorico() {
        try { return JSON.parse(localStorage.getItem(CHAVE_HISTORICO)) || []; } catch (erro) { return []; }
    }

    function guardarTentativa(total, passou) {
        const h = lerHistorico();
        h.unshift({ data: new Date().toLocaleDateString("pt-PT"), nivel: estado.nivel, total: total, passou: passou });
        try { localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(h.slice(0, 5))); } catch (erro) { /* ignorar */ }
    }

    function desenharHistorico() {
        const h = lerHistorico();
        $("sim-historico-caixa").hidden = !h.length;
        const ul = $("sim-historico");
        ul.innerHTML = "";
        h.forEach(function (t) {
            const li = document.createElement("li");
            li.innerHTML = "<span>" + t.data + " · nível " + t.nivel + "</span><strong>" + t.total + "/100</strong><span class=\"" + (t.passou ? "sim-aprovado" : "sim-reprovado") + "\">" + (t.passou ? "Aprovado" : "Não aprovado") + "</span>";
            ul.appendChild(li);
        });
    }

    function celebrar() {
        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const caixa = $("sim-confetis");
        caixa.innerHTML = "";
        const cores = ["#2d7a55", "#2471a3", "#8e5bb5", "#c0392b", "#e07a5f", "#f2c94c"];
        for (let i = 0; i < 60; i++) {
            const c = document.createElement("span");
            c.className = "confeti";
            c.style.left = Math.random() * 100 + "%";
            c.style.backgroundColor = cores[i % cores.length];
            c.style.animationDelay = Math.random() * 0.6 + "s";
            c.style.animationDuration = 2 + Math.random() * 1.5 + "s";
            caixa.appendChild(c);
        }
        setTimeout(function () { caixa.innerHTML = ""; }, 4500);
    }

    desenharHistorico();
})();
