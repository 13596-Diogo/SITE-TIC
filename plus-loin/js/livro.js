/* =========================================================
   PLUS LOIN — Livro de gramática: fichas de exercícios
   ---------------------------------------------------------
   Cada ficha (.ficha) tem 4 grupos:
     A. escolha múltipla   → data-tipo="escolha"     data-certa="…"
     B. completar          → data-tipo="completar"   data-aceitar="a|b|c"
     C. reescrever         → data-tipo="transformar" data-aceitar="a|b|c"
     D. produção escrita   → sem correção automática (proposta de resposta)

   Botões: Corrigir · Ver soluções · Apagar respostas · Imprimir
   As respostas e a melhor nota ficam guardadas no navegador.
   ========================================================= */

(function () {
    const fichas = document.querySelectorAll(".ficha");
    if (!fichas.length) return;

    /* ---------- Comparar respostas ---------- */
    // Ignora maiúsculas, espaços a mais e pontuação (vírgulas, pontos, aspas…)
    function normalizar(texto) {
        return texto.toLowerCase()
            .replace(/[’`´]/g, "'")
            .replace(/[.,;:!?¡¿«»"“”„()–—]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function semAcentos(texto) {
        return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
    }

    // Devolve "certo", "quase" (só faltam acentos) ou "errado"
    function avaliar(resposta, aceites) {
        const r = normalizar(resposta);
        if (!r) return "vazio";
        const lista = aceites.map(normalizar);
        if (lista.indexOf(r) !== -1) return "certo";
        if (lista.map(semAcentos).indexOf(semAcentos(r)) !== -1) return "quase";
        return "errado";
    }

    /* ---------- Guardar e recuperar respostas ---------- */
    function chave(ficha) {
        return "plusloin-livro-" + ficha.dataset.ficha;
    }

    function guardar(ficha) {
        const dados = { respostas: {}, aberta: "", melhor: lerGuardado(ficha).melhor || null };
        ficha.querySelectorAll(".item").forEach(function (item, i) {
            const marcado = item.querySelector("input[type='radio']:checked");
            const campo = item.querySelector("input[type='text']");
            dados.respostas[i] = marcado ? marcado.value : campo ? campo.value : "";
        });
        dados.aberta = ficha.querySelector(".ficha-aberta").value;
        try { localStorage.setItem(chave(ficha), JSON.stringify(dados)); } catch (erro) { /* sem armazenamento */ }
        return dados;
    }

    function lerGuardado(ficha) {
        try { return JSON.parse(localStorage.getItem(chave(ficha))) || {}; } catch (erro) { return {}; }
    }

    function restaurar(ficha) {
        const dados = lerGuardado(ficha);
        if (!dados.respostas) return;
        ficha.querySelectorAll(".item").forEach(function (item, i) {
            const valor = dados.respostas[i];
            if (!valor) return;
            const radio = Array.from(item.querySelectorAll("input[type='radio']")).find(function (r) { return r.value === valor; });
            if (radio) radio.checked = true;
            const campo = item.querySelector("input[type='text']");
            if (campo) campo.value = valor;
        });
        ficha.querySelector(".ficha-aberta").value = dados.aberta || "";
    }

    /* ---------- Progresso no índice ---------- */
    function atualizarIndice(ficha) {
        const dados = lerGuardado(ficha);
        const alvo = document.querySelector('[data-progresso="' + ficha.dataset.ficha + '"]');
        if (!alvo) return;
        if (dados.melhor) {
            alvo.textContent = dados.melhor.certas === dados.melhor.total ? "✓" : dados.melhor.certas + "/" + dados.melhor.total;
            alvo.className = "indice-progresso" + (dados.melhor.certas / dados.melhor.total >= 0.7 ? " indice-bom" : "");
        } else {
            alvo.textContent = "";
        }
    }

    /* ---------- Correção ---------- */
    function limparMarcas(item) {
        item.classList.remove("certo", "quase", "errado", "vazio");
        const correcao = item.querySelector(".item-correcao");
        correcao.hidden = true;
        correcao.textContent = "";
    }

    function respostaCerta(item) {
        return item.dataset.tipo === "escolha" ? item.dataset.certa : item.dataset.aceitar.split("|")[0];
    }

    function corrigir(ficha) {
        let certas = 0;
        let total = 0;

        ficha.querySelectorAll(".item").forEach(function (item) {
            limparMarcas(item);
            total++;
            let estado;

            if (item.dataset.tipo === "escolha") {
                const marcado = item.querySelector("input[type='radio']:checked");
                estado = !marcado ? "vazio" : marcado.value === item.dataset.certa ? "certo" : "errado";
            } else {
                estado = avaliar(item.querySelector("input[type='text']").value, item.dataset.aceitar.split("|"));
            }

            item.classList.add(estado);
            const correcao = item.querySelector(".item-correcao");
            if (estado === "certo") {
                certas++;
            } else if (estado === "quase") {
                certas++;
                correcao.textContent = "Quase perfeito! Atenção aos acentos: " + respostaCerta(item);
                correcao.hidden = false;
            } else {
                correcao.textContent = (estado === "vazio" ? "Sem resposta. " : "") + "Resposta certa: " + respostaCerta(item);
                correcao.hidden = false;
            }
        });

        const pct = Math.round((certas / total) * 100);
        const resultado = ficha.querySelector(".ficha-resultado");
        const mensagem = pct === 100 ? "Perfeito! 🏆" : pct >= 70 ? "Muito bem! 👏" : pct >= 50 ? "Bom trabalho, mas revê os erros." : "Relê a explicação da unidade e tenta outra vez.";
        resultado.textContent = "Resultado: " + certas + " / " + total + " (" + pct + "%) — " + mensagem;
        resultado.className = "ficha-resultado " + (pct >= 70 ? "ficha-resultado-bom" : "ficha-resultado-fraco");
        resultado.hidden = false;
        ficha.querySelector(".ficha-nota").textContent = certas + "/" + total;

        // Guarda a melhor nota
        const dados = guardar(ficha);
        if (!dados.melhor || certas > dados.melhor.certas) {
            dados.melhor = { certas: certas, total: total };
            try { localStorage.setItem(chave(ficha), JSON.stringify(dados)); } catch (erro) { /* ignorar */ }
        }
        atualizarIndice(ficha);
        resultado.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function mostrarSolucoes(ficha) {
        ficha.querySelectorAll(".item").forEach(function (item) {
            const correcao = item.querySelector(".item-correcao");
            const aceites = item.dataset.tipo === "escolha" ? [item.dataset.certa] : item.dataset.aceitar.split("|");
            correcao.textContent = "Solução: " + aceites[0] + (aceites.length > 1 ? "  (também: " + aceites.slice(1).join(" / ") + ")" : "");
            correcao.hidden = false;
            correcao.classList.add("solucao");
        });
        ficha.querySelector(".resposta").open = true;
    }

    // Apagar pede confirmação na própria página (dois cliques)
    function limpar(ficha, botao) {
        if (botao.dataset.confirmar !== "sim") {
            botao.dataset.confirmar = "sim";
            botao.textContent = "Clica outra vez para apagar";
            setTimeout(function () { botao.dataset.confirmar = ""; botao.textContent = "↺ Apagar respostas"; }, 3000);
            return;
        }
        botao.dataset.confirmar = "";
        botao.textContent = "↺ Apagar respostas";
        ficha.querySelectorAll("input[type='radio']").forEach(function (r) { r.checked = false; });
        ficha.querySelectorAll("input[type='text']").forEach(function (c) { c.value = ""; });
        ficha.querySelector(".ficha-aberta").value = "";
        ficha.querySelectorAll(".item").forEach(function (item) {
            limparMarcas(item);
            item.querySelector(".item-correcao").classList.remove("solucao");
        });
        ficha.querySelector(".ficha-resultado").hidden = true;
        ficha.querySelector(".ficha-nota").textContent = "";
        ficha.querySelector(".resposta").open = false;
        guardar(ficha);
    }

    // Imprime só esta ficha (com a unidade)
    function imprimir(ficha) {
        const unidade = ficha.closest(".unidade");
        document.body.classList.add("a-imprimir-unidade");
        unidade.classList.add("unidade-a-imprimir");
        window.print();
        setTimeout(function () {
            document.body.classList.remove("a-imprimir-unidade");
            unidade.classList.remove("unidade-a-imprimir");
        }, 500);
    }

    /* ---------- Ligar tudo ---------- */
    fichas.forEach(function (ficha) {
        restaurar(ficha);
        atualizarIndice(ficha);

        let temporizador = null;
        ficha.addEventListener("input", function (evento) {
            // Ao mudar uma resposta, tira a marca de corrigido desse item
            const item = evento.target.closest(".item");
            if (item) limparMarcas(item);
            clearTimeout(temporizador);
            temporizador = setTimeout(function () { guardar(ficha); }, 400);
        });
        ficha.addEventListener("change", function () { guardar(ficha); });

        // Enter num campo de texto passa para o campo seguinte
        ficha.querySelectorAll("input[type='text']").forEach(function (campo, i, todos) {
            campo.addEventListener("keydown", function (evento) {
                if (evento.key !== "Enter") return;
                evento.preventDefault();
                if (todos[i + 1]) todos[i + 1].focus();
                else ficha.querySelector('[data-acao="corrigir"]').focus();
            });
        });

        ficha.querySelectorAll("[data-acao]").forEach(function (botao) {
            botao.addEventListener("click", function () {
                const acao = botao.dataset.acao;
                if (acao === "corrigir") corrigir(ficha);
                else if (acao === "solucoes") mostrarSolucoes(ficha);
                else if (acao === "limpar") limpar(ficha, botao);
                else if (acao === "imprimir") imprimir(ficha);
            });
        });
    });
})();
