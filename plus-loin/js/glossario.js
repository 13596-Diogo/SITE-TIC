/* =========================================================
   PLUS LOIN — Glossário com pesquisa
   ---------------------------------------------------------
   Mostra todas as palavras do banco de exercícios da língua,
   com pesquisa (em português ou na língua estrangeira),
   filtro por nível e botão para ouvir a pronúncia.
   ========================================================= */

(function () {
    const banco = window.PLUSLOIN_EXERCICIOS;
    const tabela = document.getElementById("glossario-linhas");
    if (!banco || !tabela) return;

    const codigoLingua = document.body.dataset.linguaCodigo || "en";
    const campo = document.getElementById("glossario-pesquisa");
    const contador = document.getElementById("glossario-contador");
    const vazio = document.getElementById("glossario-vazio");
    let nivelAtivo = "todos";

    // Junta todas as palavras numa só lista
    const palavras = [];
    ["B1", "B2", "C1", "C2"].forEach(function (nivel) {
        banco[nivel].vocabulario.forEach(function (par) {
            palavras.push({ palavra: par[0], traducao: par[1], nivel: nivel });
        });
    });

    // Para pesquisar sem acentos nem maiúsculas
    function simplificar(texto) {
        return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    }

    function desenhar() {
        const termo = simplificar(campo.value.trim());
        const resultado = palavras.filter(function (p) {
            const nivelOk = nivelAtivo === "todos" || p.nivel === nivelAtivo;
            const termoOk = !termo || simplificar(p.palavra).indexOf(termo) !== -1 || simplificar(p.traducao).indexOf(termo) !== -1;
            return nivelOk && termoOk;
        });

        tabela.innerHTML = "";
        const fragmento = document.createDocumentFragment();
        resultado.forEach(function (p) {
            const linha = document.createElement("tr");

            const celPalavra = document.createElement("td");
            const forte = document.createElement("strong");
            forte.setAttribute("lang", codigoLingua);
            forte.textContent = p.palavra;
            celPalavra.appendChild(forte);
            if (window.PlusLoinVoz && window.PlusLoinVoz.podeFalar()) {
                celPalavra.appendChild(window.PlusLoinVoz.criarBotao(p.palavra, codigoLingua, "Ouvir: " + p.palavra));
            }

            const celTraducao = document.createElement("td");
            celTraducao.textContent = p.traducao;

            const celNivel = document.createElement("td");
            const etiqueta = document.createElement("span");
            etiqueta.className = "etiqueta etiqueta-" + p.nivel.toLowerCase();
            etiqueta.textContent = p.nivel;
            celNivel.appendChild(etiqueta);

            linha.appendChild(celPalavra);
            linha.appendChild(celTraducao);
            linha.appendChild(celNivel);
            fragmento.appendChild(linha);
        });
        tabela.appendChild(fragmento);

        contador.textContent = resultado.length + (resultado.length === 1 ? " palavra" : " palavras");
        vazio.hidden = resultado.length > 0;
    }

    campo.addEventListener("input", desenhar);

    document.querySelectorAll(".filtro-glossario").forEach(function (botao) {
        botao.addEventListener("click", function () {
            nivelAtivo = botao.dataset.nivel;
            document.querySelectorAll(".filtro-glossario").forEach(function (b) {
                b.classList.toggle("ativo", b === botao);
                b.setAttribute("aria-pressed", b === botao ? "true" : "false");
            });
            desenhar();
        });
    });

    desenhar();
})();
