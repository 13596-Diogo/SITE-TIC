/* =========================================================
   PLUS LOIN — Cartões de vocabulário (flashcards)
   ---------------------------------------------------------
   Usa as palavras do banco de exercícios (js/exercicios/<lingua>.js).
   1. Escolhes um nível (ou todos).
   2. Vês a palavra; clicas no cartão para ver a tradução.
   3. Marcas «Já sabia» ou «Ainda não sei».
      As que não sabes voltam a aparecer até as acertares.
   ========================================================= */

(function () {
    const banco = window.PLUSLOIN_EXERCICIOS;
    const zona = document.getElementById("cartoes");
    if (!banco || !zona) return;

    const codigoLingua = document.body.dataset.linguaCodigo || "en";
    const NIVEIS = ["B1", "B2", "C1", "C2"];

    const cartao = document.getElementById("cartao-virar");
    const palavraFrente = document.getElementById("cartao-palavra");
    const palavraVerso = document.getElementById("cartao-traducao");
    const nivelFrente = document.getElementById("cartao-nivel");
    const contador = document.getElementById("cartoes-contador");
    const certas = document.getElementById("cartoes-certas");
    const areaJogo = document.getElementById("cartoes-jogo");
    const areaFim = document.getElementById("cartoes-fim");
    const botaoSabia = document.getElementById("cartao-sabia");
    const botaoNaoSabia = document.getElementById("cartao-nao-sabia");
    const zonaOuvir = document.getElementById("cartao-ouvir");

    let fila = [];
    let atual = null;
    let total = 0;
    let acertadas = 0;
    let filtro = "B1";

    function baralhar(lista) {
        const copia = lista.slice();
        for (let i = copia.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
        return copia;
    }

    function comecar(nivel) {
        filtro = nivel;
        const niveis = nivel === "todos" ? NIVEIS : [nivel];
        fila = [];
        niveis.forEach(function (n) {
            banco[n].vocabulario.forEach(function (par) {
                fila.push({ palavra: par[0], traducao: par[1], nivel: n });
            });
        });
        fila = baralhar(fila);
        total = fila.length;
        acertadas = 0;

        document.querySelectorAll(".filtro").forEach(function (b) {
            b.classList.toggle("ativo", b.dataset.nivel === nivel);
            b.setAttribute("aria-pressed", b.dataset.nivel === nivel ? "true" : "false");
        });
        areaJogo.hidden = false;
        areaFim.hidden = true;
        seguinte();
    }

    function seguinte() {
        if (!fila.length) {
            areaJogo.hidden = true;
            areaFim.hidden = false;
            document.getElementById("cartoes-fim-texto").textContent =
                "Acertaste à primeira " + primeiraVez + " de " + total + " palavras.";
            return;
        }
        atual = fila.shift();
        cartao.classList.remove("virado");
        cartao.setAttribute("aria-label", "Cartão: " + atual.palavra + ". Clica para ver a tradução.");
        palavraFrente.textContent = atual.palavra;
        palavraVerso.textContent = atual.traducao;
        nivelFrente.textContent = atual.nivel;
        nivelFrente.className = "etiqueta etiqueta-" + atual.nivel.toLowerCase();
        contador.textContent = "Faltam " + (fila.length + 1);
        certas.textContent = acertadas + " / " + total + " sabidas";
        botaoSabia.disabled = true;
        botaoNaoSabia.disabled = true;

        zonaOuvir.innerHTML = "";
        if (window.PlusLoinVoz && window.PlusLoinVoz.podeFalar()) {
            zonaOuvir.appendChild(window.PlusLoinVoz.criarBotao(atual.palavra, codigoLingua, "Ouvir: " + atual.palavra));
        }
    }

    // Conta as palavras acertadas logo à primeira
    let primeiraVez = 0;
    const erradasAntes = new Set();

    function virar() {
        cartao.classList.toggle("virado");
        botaoSabia.disabled = false;
        botaoNaoSabia.disabled = false;
    }

    cartao.addEventListener("click", virar);

    botaoSabia.addEventListener("click", function () {
        acertadas++;
        if (!erradasAntes.has(atual.palavra)) primeiraVez++;
        seguinte();
    });

    botaoNaoSabia.addEventListener("click", function () {
        erradasAntes.add(atual.palavra);
        // Volta a aparecer daqui a 3 cartões (ou no fim)
        fila.splice(Math.min(3, fila.length), 0, atual);
        seguinte();
    });

    // Teclado: espaço vira, setas respondem
    document.addEventListener("keydown", function (evento) {
        if (areaJogo.hidden || evento.ctrlKey || evento.metaKey || evento.altKey) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const rect = zona.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;   // só quando os cartões estão visíveis

        if (evento.key === " " && document.activeElement !== cartao) {
            evento.preventDefault();
            virar();
        } else if (evento.key === "ArrowRight" && !botaoSabia.disabled) {
            botaoSabia.click();
        } else if (evento.key === "ArrowLeft" && !botaoNaoSabia.disabled) {
            botaoNaoSabia.click();
        }
    });

    document.querySelectorAll(".filtro").forEach(function (botao) {
        botao.addEventListener("click", function () {
            primeiraVez = 0;
            erradasAntes.clear();
            comecar(botao.dataset.nivel);
        });
    });

    document.getElementById("cartoes-repetir").addEventListener("click", function () {
        primeiraVez = 0;
        erradasAntes.clear();
        comecar(filtro);
    });

    comecar("B1");
})();
