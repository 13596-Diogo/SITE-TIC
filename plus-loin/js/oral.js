/* =========================================================
   PLUS LOIN — Pronúncia (microfone) e ditado
   ---------------------------------------------------------
   As frases vêm do banco de exercícios da língua
   (frases de gramática já completas, com 4 a 12 palavras).

   1. Pronúncia: o aluno lê a frase em voz alta; o navegador
      reconhece o que foi dito (Web Speech API) e o site
      compara palavra a palavra.
      → Funciona no Chrome e no Edge, com internet e com
        o site aberto através de um servidor (Live Server
        ou online). Não funciona ao abrir o ficheiro direto.
   2. Ditado: o site lê a frase em voz alta e o aluno
      escreve o que ouviu; a correção é palavra a palavra.
   ========================================================= */

(function () {
    const banco = window.PLUSLOIN_EXERCICIOS;
    const zonaPron = document.getElementById("pronuncia");
    const zonaDitado = document.getElementById("ditado");
    if (!banco || (!zonaPron && !zonaDitado)) return;

    const codigo = document.body.dataset.linguaCodigo || "en";
    const VOZES = { en: "en-GB", fr: "fr-FR", es: "es-ES", de: "de-DE", it: "it-IT" };
    const temVoz = !!(window.PlusLoinVoz && window.PlusLoinVoz.podeFalar());
    const $ = function (id) { return document.getElementById(id); };

    /* ---------- Frases por nível ---------- */
    function frasesDoNivel(nivel) {
        return banco[nivel].gramatica
            .map(function (g) { return g[0].replace("___", g[1][g[2]]); })
            .filter(function (f) {
                const n = f.split(" ").length;
                return n >= 4 && n <= 12 && !/[()→«»]/.test(f);
            });
    }

    function sortearFrase(nivel, anterior) {
        const lista = frasesDoNivel(nivel);
        let f;
        let tentativas = 0;
        do {
            f = lista[Math.floor(Math.random() * lista.length)];
            tentativas++;
        } while (f === anterior && tentativas < 10);
        return f;
    }

    /* ---------- Comparar palavra a palavra ---------- */
    function palavras(texto) {
        return texto.toLowerCase()
            .replace(/[’`´]/g, "'")
            .replace(/[.,;:!?¡¿«»"“”„()–—]/g, " ")
            .split(/\s+/)
            .filter(Boolean);
    }

    function semAcentos(p) {
        return p.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
    }

    // Maior subsequência comum: marca as palavras da frase certa que aparecem, pela ordem, no texto dado.
    // estado de cada palavra: "certo", "quase" (só acentos) ou "falta"
    function comparar(alvo, dado, ignorarAcentos) {
        const a = palavras(alvo);
        const d = palavras(dado);
        const igual = function (x, y) {
            if (x === y) return 2;
            if (semAcentos(x) === semAcentos(y)) return ignorarAcentos ? 2 : 1;
            return 0;
        };
        const tabela = [];
        for (let i = 0; i <= a.length; i++) tabela.push(new Array(d.length + 1).fill(0));
        for (let i = a.length - 1; i >= 0; i--) {
            for (let j = d.length - 1; j >= 0; j--) {
                tabela[i][j] = igual(a[i], d[j]) ? 1 + tabela[i + 1][j + 1] : Math.max(tabela[i + 1][j], tabela[i][j + 1]);
            }
        }
        const estados = a.map(function () { return "falta"; });
        let i = 0;
        let j = 0;
        while (i < a.length && j < d.length) {
            const r = igual(a[i], d[j]);
            if (r) {
                estados[i] = r === 2 ? "certo" : "quase";
                i++;
                j++;
            } else if (tabela[i + 1][j] >= tabela[i][j + 1]) {
                i++;
            } else {
                j++;
            }
        }
        // Mostra as palavras com a pontuação original da frase
        const originais = alvo.split(/\s+/);
        const certas = estados.filter(function (e) { return e === "certo"; }).length + estados.filter(function (e) { return e === "quase"; }).length * 0.5;
        return {
            palavras: originais.map(function (p, k) { return { texto: p, estado: estados[k] || "falta" }; }),
            pct: a.length ? Math.round((certas / a.length) * 100) : 0
        };
    }

    function desenharComparacao(caixa, resultado) {
        caixa.innerHTML = "";
        caixa.setAttribute("lang", codigo);
        resultado.palavras.forEach(function (p) {
            const s = document.createElement("span");
            s.className = "palavra palavra-" + p.estado;
            s.textContent = p.texto;
            caixa.appendChild(s);
            caixa.appendChild(document.createTextNode(" "));
        });
    }

    function falar(texto, velocidade, botao) {
        if (!temVoz) return;
        window.speechSynthesis.cancel();
        const fala = new SpeechSynthesisUtterance(texto);
        fala.lang = VOZES[codigo];
        fala.rate = velocidade;
        if (botao) {
            botao.classList.add("a-falar");
            fala.onend = fala.onerror = function () { botao.classList.remove("a-falar"); };
        }
        window.speechSynthesis.speak(fala);
    }

    function ligarFiltros(zona, aoMudar) {
        zona.querySelectorAll(".filtro").forEach(function (b) {
            b.addEventListener("click", function () {
                zona.querySelectorAll(".filtro").forEach(function (x) {
                    x.classList.toggle("ativo", x === b);
                    x.setAttribute("aria-pressed", x === b ? "true" : "false");
                });
                aoMudar(b.dataset.nivel);
            });
        });
    }

    function mensagemPct(pct) {
        return pct === 100 ? "Perfeito! 🏆" : pct >= 80 ? "Muito bem! 👏" : pct >= 50 ? "Quase! Tenta outra vez." : "Ouve outra vez e tenta de novo.";
    }


    /* ---------- Plano gratuito: 5 frases por dia (js/plano.js) ---------- */
    const PLANO = window.PlusLoinPlano;
    const MSG_LIMITE = {
        titulo: "Chegaste ao limite de hoje",
        texto: "No plano gratuito podes praticar " + (PLANO ? PLANO.LIMITES.oral.max : 5) + " frases de pronúncia e ditado por dia. Volta amanhã ou passa a Premium para praticares sem limites."
    };

    function temFrasesHoje() {
        if (!PLANO || PLANO.restantes("oral") > 0) return true;
        PLANO.paywall(MSG_LIMITE);
        return false;
    }

    function gastarFrase() {
        if (PLANO) PLANO.usar("oral");
        desenharUsoPlano();
    }

    function desenharUsoPlano() {
        if (!PLANO) return;
        [zonaPron, zonaDitado].forEach(function (zona) {
            if (!zona) return;
            let linha = zona.querySelector(".uso-plano");
            if (!linha) {
                linha = document.createElement("p");
                linha.className = "uso-plano";
                (zona.querySelector(".container") || zona).appendChild(linha);
            }
            const texto = PLANO.textoUso("oral");
            linha.hidden = !texto;
            linha.innerHTML = texto ? "⏳ " + texto + ' <a href="' + PLANO.RAIZ + 'planos.html">Ver o Premium</a>' : "";
        });
    }
    desenharUsoPlano();


    /* ========== 1. PRONÚNCIA ========== */
    if (zonaPron) {
        const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
        let nivel = "B1";
        let frase = "";
        let reconhecimento = null;
        let aOuvir = false;

        function novaFrase() {
            frase = sortearFrase(nivel, frase);
            $("pron-frase").textContent = frase;
            $("pron-resultado").hidden = true;
            $("pron-estado").textContent = "Carrega no microfone e lê a frase em voz alta.";
        }

        function terminar() {
            aOuvir = false;
            $("pron-gravar").classList.remove("a-gravar");
            $("pron-gravar").setAttribute("aria-label", "Começar a gravar");
            $("pron-gravar-texto").textContent = "Falar";
        }

        function mostrarResultado(alternativas) {
            // Escolhe a alternativa reconhecida que mais se parece com a frase
            let melhor = null;
            let melhorTexto = "";
            alternativas.forEach(function (t) {
                const r = comparar(frase, t, true);
                if (!melhor || r.pct > melhor.pct) { melhor = r; melhorTexto = t; }
            });
            desenharComparacao($("pron-comparacao"), melhor);
            $("pron-ouvi").textContent = "O que ouvi: «" + melhorTexto + "»";
            $("pron-pct").textContent = melhor.pct + "%";
            $("pron-mensagem").textContent = mensagemPct(melhor.pct);
            $("pron-resultado").hidden = false;
            $("pron-estado").textContent = "Podes tentar outra vez ou passar à frase seguinte.";
        }

        if (!Reconhecimento) {
            $("pron-sem-suporte").hidden = false;
            $("pron-gravar").disabled = true;
        } else if (location.protocol === "file:") {
            $("pron-aviso-ficheiro").hidden = false;
        }

        $("pron-gravar").addEventListener("click", function () {
            if (!Reconhecimento) return;
            if (aOuvir && reconhecimento) { reconhecimento.stop(); return; }
            if (!temFrasesHoje()) return;

            if (window.speechSynthesis) window.speechSynthesis.cancel();
            reconhecimento = new Reconhecimento();
            reconhecimento.lang = VOZES[codigo];
            reconhecimento.interimResults = false;
            reconhecimento.maxAlternatives = 3;

            reconhecimento.onresult = function (evento) {
                const alternativas = Array.from(evento.results[0]).map(function (a) { return a.transcript; });
                mostrarResultado(alternativas);
                gastarFrase();
            };
            reconhecimento.onerror = function (evento) {
                const mensagens = {
                    "not-allowed": "O microfone não foi autorizado. Permite o acesso ao microfone no navegador e abre o site com o Live Server ou online.",
                    "service-not-allowed": "O reconhecimento de voz não está disponível. Abre o site com o Live Server ou online, no Chrome ou no Edge.",
                    "no-speech": "Não ouvi nada. Fala um pouco mais alto e mais perto do microfone.",
                    "audio-capture": "Não encontrei nenhum microfone ligado.",
                    "network": "O reconhecimento de voz precisa de ligação à internet."
                };
                $("pron-estado").textContent = mensagens[evento.error] || "Houve um problema com o reconhecimento de voz (" + evento.error + ").";
                terminar();
            };
            reconhecimento.onend = terminar;

            try {
                reconhecimento.start();
                aOuvir = true;
                $("pron-gravar").classList.add("a-gravar");
                $("pron-gravar").setAttribute("aria-label", "Parar de gravar");
                $("pron-gravar-texto").textContent = "A ouvir…";
                $("pron-estado").textContent = "🎙️ Estou a ouvir… lê a frase agora.";
            } catch (erro) {
                $("pron-estado").textContent = "Não foi possível ligar o microfone.";
                terminar();
            }
        });

        $("pron-ouvir").addEventListener("click", function () { falar(frase, 0.9, $("pron-ouvir")); });
        $("pron-outra").addEventListener("click", novaFrase);
        if (!temVoz) $("pron-ouvir").hidden = true;
        ligarFiltros(zonaPron, function (n) { nivel = n; novaFrase(); });
        novaFrase();
    }


    /* ========== 2. DITADO ========== */
    if (zonaDitado) {
        let nivel = "B1";
        let frase = "";
        let feitas = 0;
        let somaPct = 0;

        function novaFrase() {
            frase = sortearFrase(nivel, frase);
            $("ditado-campo").value = "";
            $("ditado-campo").disabled = false;
            $("ditado-corrigir").disabled = false;
            $("ditado-resultado").hidden = true;
            $("ditado-seguinte").hidden = true;
            $("ditado-numero").textContent = "Frase " + (feitas + 1);
            setTimeout(function () { falar(frase, 0.85, $("ditado-ouvir")); }, 250);
        }

        if (!temVoz) {
            $("ditado-sem-voz").hidden = false;
            zonaDitado.querySelectorAll("button, textarea").forEach(function (e) { e.disabled = true; });
            return;
        }

        $("ditado-ouvir").addEventListener("click", function () { falar(frase, 0.85, $("ditado-ouvir")); });
        $("ditado-lento").addEventListener("click", function () { falar(frase, 0.55, $("ditado-ouvir")); });

        $("ditado-form").addEventListener("submit", function (evento) {
            evento.preventDefault();
            const escrito = $("ditado-campo").value.trim();
            if (!escrito) return;
            if (!temFrasesHoje()) return;
            gastarFrase();
            const r = comparar(frase, escrito, false);
            feitas++;
            somaPct += r.pct;
            desenharComparacao($("ditado-comparacao"), r);
            $("ditado-pct").textContent = r.pct + "%";
            $("ditado-mensagem").textContent = mensagemPct(r.pct);
            $("ditado-media").textContent = "Média nesta sessão: " + Math.round(somaPct / feitas) + "% em " + feitas + (feitas === 1 ? " frase" : " frases");
            $("ditado-resultado").hidden = false;
            $("ditado-campo").disabled = true;
            $("ditado-corrigir").disabled = true;
            $("ditado-seguinte").hidden = false;
            $("ditado-seguinte").focus({ preventScroll: true });
        });

        // Enter corrige (Shift+Enter muda de linha)
        $("ditado-campo").addEventListener("keydown", function (evento) {
            if (evento.key === "Enter" && !evento.shiftKey) {
                evento.preventDefault();
                $("ditado-form").requestSubmit();
            }
        });

        $("ditado-seguinte").addEventListener("click", novaFrase);
        ligarFiltros(zonaDitado, function (n) { nivel = n; novaFrase(); });

        // A primeira frase só é lida quando o aluno carrega em ouvir (os navegadores bloqueiam som automático)
        frase = sortearFrase(nivel, "");
        $("ditado-numero").textContent = "Frase 1";
    }
})();
