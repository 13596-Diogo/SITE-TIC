/* =========================================================
   PLUS LOIN — Motor partilhado de exercícios
   ---------------------------------------------------------
   Usado pelo teste de nível (teste.js) e pelo simulador de
   exame (exame.js). Cria exercícios dos 6 tipos a partir do
   banco da língua e desenha-os dentro de um contentor.

   API (window.PlusLoinMotor):
     criarItens(nivel)                → { escolha, significado, traducao, escrever, ordenar, ouvir }
     sortear(lista, n)                → n itens ao acaso
     baralhar(lista)                  → cópia baralhada
     desenhar(contentor, item, aoResponder)
         desenha o exercício; quando o aluno responde chama
         aoResponder(acertou, respostaDada)
     ROTULOS                          → nome de cada tipo
   ========================================================= */

(function () {
    const banco = window.PLUSLOIN_EXERCICIOS;
    if (!banco) return;

    const codigoLingua = document.body.dataset.linguaCodigo || "en";
    const nomeLingua = (document.body.dataset.linguaNome || "").toLowerCase();
    const temVoz = !!(window.PlusLoinVoz && window.PlusLoinVoz.podeFalar());

    const ROTULOS = {
        escolha: "Gramática",
        significado: "Vocabulário · significado",
        traducao: "Vocabulário · tradução",
        escrever: "Escrita",
        ordenar: "Ordem das palavras",
        ouvir: "Compreensão oral"
    };

    const PREFIXOS = {
        en: ["to ", "a ", "an ", "the "],
        fr: ["le ", "la ", "les ", "l'", "un ", "une ", "des ", "se ", "s'"],
        es: ["el ", "la ", "los ", "las ", "un ", "una ", "unos ", "unas "],
        de: ["der ", "die ", "das ", "ein ", "eine ", "sich "],
        it: ["il ", "lo ", "la ", "i ", "gli ", "le ", "l'", "un ", "uno ", "una ", "un'"]
    };

    /* ---------- Utilitários ---------- */
    function baralhar(lista) {
        const copia = lista.slice();
        for (let i = copia.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
        return copia;
    }

    function sortear(lista, n) {
        return baralhar(lista).slice(0, n);
    }

    function baralharDiferente(palavras) {
        let resultado;
        let tentativas = 0;
        do {
            resultado = baralhar(palavras);
            tentativas++;
        } while (resultado.join(" ") === palavras.join(" ") && tentativas < 10);
        return resultado;
    }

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

    function variantes(resposta) {
        const base = normalizar(resposta);
        const lista = [base];
        (PREFIXOS[codigoLingua] || []).forEach(function (p) {
            if (base.indexOf(p) === 0 && base.length > p.length + 1) lista.push(base.slice(p.length));
        });
        return lista;
    }

    /* ---------- Criar exercícios ---------- */
    function criarItens(nivel) {
        const tipos = { escolha: [], significado: [], traducao: [], escrever: [], ordenar: [], ouvir: [] };
        const pares = banco[nivel].vocabulario;

        banco[nivel].gramatica.forEach(function (g, i) {
            const certa = g[1][g[2]];
            const frase = g[0].replace("___", certa);
            tipos.escolha.push({
                id: nivel + "-g" + i, nivel: nivel, modo: "escolha",
                instrucao: "Escolhe a opção que completa a frase.",
                enunciado: g[0], opcoes: baralhar(g[1]), certa: certa, explicacao: g[3],
                lingEnun: codigoLingua, lingOpc: codigoLingua, ouvir: frase
            });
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
            const outrosSig = sortear(pares.filter(function (p) { return p[1] !== significado; }), 2).map(function (p) { return p[1]; });
            const outrasPal = sortear(pares.filter(function (p) { return p[0] !== palavra; }), 2).map(function (p) { return p[0]; });

            tipos.significado.push({
                id: nivel + "-v" + i + "s", nivel: nivel, modo: "significado",
                instrucao: "O que significa esta palavra ou expressão?",
                enunciado: palavra, opcoes: baralhar([significado].concat(outrosSig)), certa: significado,
                explicacao: "«" + palavra + "» = " + significado + ".",
                lingEnun: codigoLingua, lingOpc: "pt-PT", ouvir: palavra
            });
            tipos.traducao.push({
                id: nivel + "-v" + i + "t", nivel: nivel, modo: "traducao",
                instrucao: "Como se diz em " + nomeLingua + "?",
                enunciado: significado, opcoes: baralhar([palavra].concat(outrasPal)), certa: palavra,
                explicacao: "«" + significado + "» diz-se «" + palavra + "».",
                lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
            });
            if (palavra.split(" ").length <= 3) {
                tipos.escrever.push({
                    id: nivel + "-v" + i + "e", nivel: nivel, modo: "escrever",
                    instrucao: "Escreve em " + nomeLingua + ":",
                    enunciado: significado, certa: palavra, aceitar: variantes(palavra),
                    explicacao: "«" + significado + "» escreve-se «" + palavra + "».",
                    lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
                });
            }
            if (temVoz) {
                tipos.ouvir.push({
                    id: nivel + "-v" + i + "o", nivel: nivel, modo: "ouvir",
                    instrucao: "Ouve e escolhe a palavra que ouviste.",
                    enunciado: "", opcoes: baralhar([palavra].concat(outrasPal)), certa: palavra,
                    explicacao: "Ouviste «" + palavra + "» (" + significado + ").",
                    lingEnun: "pt-PT", lingOpc: codigoLingua, ouvir: palavra
                });
            }
        });
        return tipos;
    }

    /* ---------- Desenhar um exercício ---------- */
    function elemento(tag, classe, texto) {
        const e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto !== undefined) e.textContent = texto;
        return e;
    }

    function desenhar(contentor, item, aoResponder) {
        contentor.innerHTML = "";
        let respondido = false;

        function responder(acertou, dada) {
            if (respondido) return;
            respondido = true;
            aoResponder(acertou, dada);
        }

        contentor.appendChild(elemento("p", "recurso-tipo", ROTULOS[item.modo]));
        contentor.appendChild(elemento("p", "ex-instrucao", item.instrucao));
        if (item.enunciado) {
            const en = elemento("p", "ex-enunciado" + (item.modo === "ordenar" ? " ex-enunciado-pequeno" : ""), item.enunciado);
            en.setAttribute("lang", item.lingEnun);
            contentor.appendChild(en);
        }

        // Compreensão oral
        if (item.modo === "ouvir") {
            const zona = elemento("div", "ex-ouvir");
            const botao = elemento("button", "ex-ouvir-botao", "🔊");
            botao.type = "button";
            botao.setAttribute("aria-label", "Ouvir outra vez");
            botao.addEventListener("click", function () { window.PlusLoinVoz.falar(item.ouvir, codigoLingua, botao); });
            zona.appendChild(botao);
            contentor.appendChild(zona);
            setTimeout(function () { window.PlusLoinVoz.falar(item.ouvir, codigoLingua, botao); }, 300);
        }

        // Escolha múltipla (escolha, significado, tradução, ouvir)
        if (item.opcoes) {
            const caixa = elemento("div", "ex-opcoes");
            caixa.setAttribute("lang", item.lingOpc);
            item.opcoes.forEach(function (texto, i) {
                const b = elemento("button", "ex-opcao");
                b.type = "button";
                b.dataset.valor = texto;
                b.appendChild(elemento("span", "ex-letra", String(i + 1)));
                b.appendChild(document.createTextNode(texto));
                b.addEventListener("click", function () {
                    caixa.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
                    b.classList.add("escolhida");
                    responder(texto === item.certa, texto);
                });
                caixa.appendChild(b);
            });
            contentor.appendChild(caixa);
        }

        // Escrever
        if (item.modo === "escrever") {
            const form = elemento("form", "ex-escrita");
            const linha = elemento("div", "ex-escrita-linha");
            const campo = elemento("input", "ex-campo");
            campo.type = "text";
            campo.setAttribute("lang", item.lingOpc);
            campo.setAttribute("aria-label", "A tua resposta");
            campo.autocomplete = "off";
            campo.spellcheck = false;
            campo.placeholder = "Escreve aqui…";
            const botao = elemento("button", "botao botao-primario", "Confirmar");
            botao.type = "submit";
            linha.appendChild(campo);
            linha.appendChild(botao);
            form.appendChild(linha);
            form.addEventListener("submit", function (evento) {
                evento.preventDefault();
                const escrito = normalizar(campo.value);
                if (!escrito) return;
                const certo = item.aceitar.indexOf(escrito) !== -1 || item.aceitar.map(semAcentos).indexOf(semAcentos(escrito)) !== -1;
                campo.disabled = true;
                botao.disabled = true;
                campo.classList.add("escolhida");
                responder(certo, campo.value.trim());
            });
            contentor.appendChild(form);
            setTimeout(function () { campo.focus({ preventScroll: true }); }, 50);
        }

        // Ordenar
        if (item.modo === "ordenar") {
            const zona = elemento("div", "ex-ordenar");
            const resposta = elemento("div", "ex-ordem-resposta");
            resposta.dataset.vazio = "sim";
            resposta.setAttribute("lang", item.lingOpc);
            const palavras = elemento("div", "ex-ordem-palavras");
            palavras.setAttribute("lang", item.lingOpc);
            const botao = elemento("button", "botao botao-primario", "Confirmar");
            botao.type = "button";
            botao.disabled = true;

            item.palavras.forEach(function (p) {
                const ficha = elemento("button", "ex-ficha", p);
                ficha.type = "button";
                ficha.addEventListener("click", function () {
                    if (respondido) return;
                    (ficha.parentElement === palavras ? resposta : palavras).appendChild(ficha);
                    resposta.dataset.vazio = resposta.children.length ? "nao" : "sim";
                    botao.disabled = palavras.children.length > 0;
                });
                palavras.appendChild(ficha);
            });
            botao.addEventListener("click", function () {
                const frase = Array.from(resposta.children).map(function (f) { return f.textContent; }).join(" ");
                zona.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
                responder(frase === item.certa, frase);
            });
            zona.appendChild(resposta);
            zona.appendChild(palavras);
            zona.appendChild(botao);
            contentor.appendChild(zona);
        }
    }

    window.PlusLoinMotor = {
        criarItens: criarItens,
        desenhar: desenhar,
        sortear: sortear,
        baralhar: baralhar,
        ROTULOS: ROTULOS,
        temVoz: temVoz,
        codigoLingua: codigoLingua,
        nomeLingua: nomeLingua
    };
})();
