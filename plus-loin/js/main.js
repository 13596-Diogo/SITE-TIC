/* =========================================================
   PLUS LOIN — JavaScript principal
   ---------------------------------------------------------
   1. Ano atual no rodapé
   2. Cabeçalho com sombra + botão "voltar ao topo"
   3. Fechar o menu móvel ao clicar num link
   4. Animações ao fazer scroll
   5. Apagar os dados guardados
   6. Escrita: contador, rascunho guardado e autoavaliação
   7. Seletor de língua
   8. Lembrar a última língua visitada
   9. Modo escuro
   10. Ouvir a pronúncia
   11. Painel "o teu progresso"
   12. Progresso nos cartões das línguas
   13. Separadores de nível (Compreensão)
   14. Perguntas de escolha múltipla com correção
   ========================================================= */

// Indica ao CSS que o JavaScript está ativo
document.documentElement.classList.add("js");


/* ---------- 1. Ano atual no rodapé ---------- */
const ano = document.getElementById("ano");
if (ano) {
    ano.textContent = new Date().getFullYear();
}


/* ---------- 2. Cabeçalho com sombra + botão "voltar ao topo" ---------- */
const cabecalho = document.querySelector(".cabecalho");
const botaoTopo = document.querySelector(".voltar-topo");

function aoFazerScroll() {
    const desceu = window.scrollY > 20;
    if (cabecalho) cabecalho.classList.toggle("com-sombra", desceu);
    if (botaoTopo) botaoTopo.classList.toggle("visivel", window.scrollY > 600);
}

window.addEventListener("scroll", aoFazerScroll, { passive: true });
aoFazerScroll();

if (botaoTopo) {
    botaoTopo.addEventListener("click", function (evento) {
        evento.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}


/* ---------- 3. Fechar o menu móvel ao clicar num link ---------- */
const menuToggle = document.getElementById("menu-toggle");

document.querySelectorAll(".menu a").forEach(function (link) {
    link.addEventListener("click", function () {
        if (menuToggle) menuToggle.checked = false;
    });
});


/* ---------- 4. Animações ao fazer scroll ---------- */
// As zonas interativas (exercícios, teste, exame) ficam de fora para não aparecerem esbatidas
const elementosRevelar = Array.from(document.querySelectorAll(".cartao, .passo, .cta, .lingua, .tabela-wrapper"))
    .filter(function (el) { return !el.closest(".percurso, .secao-conta, .secao-planos, #conta, .checkout"); });

if ("IntersectionObserver" in window) {
    const observador = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
            if (entrada.isIntersecting) {
                entrada.target.classList.add("visivel");
                observador.unobserve(entrada.target);
            }
        });
    }, { threshold: 0.12 });

    elementosRevelar.forEach(function (elemento) {
        elemento.classList.add("revelar");
        observador.observe(elemento);
    });
}


/* ---------- 5. Apagar os dados guardados (página Sobre o projeto) ---------- */
const botaoApagar = document.getElementById("apagar-dados");

function chavesPlusLoin() {
    const chaves = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf("plusloin-") === 0) chaves.push(k);
        }
    } catch (erro) { /* sem armazenamento */ }
    return chaves;
}

function mostrarDadosGuardados() {
    const n = chavesPlusLoin().length;
    document.getElementById("dados-guardados").textContent = n
        ? "Neste navegador há " + n + (n === 1 ? " registo guardado" : " registos guardados") + " pelo Plus Loin."
        : "Não há dados do Plus Loin guardados neste navegador.";
    botaoApagar.disabled = n === 0;
}

if (botaoApagar) {
    mostrarDadosGuardados();
    let confirmar = false;
    botaoApagar.addEventListener("click", function () {
        // Confirmação na própria página (dois cliques)
        if (!confirmar) {
            confirmar = true;
            botaoApagar.textContent = "Tens a certeza? Clica outra vez";
            setTimeout(function () { confirmar = false; botaoApagar.textContent = "Apagar todos os dados"; }, 4000);
            return;
        }
        confirmar = false;
        chavesPlusLoin().forEach(function (k) { localStorage.removeItem(k); });
        botaoApagar.textContent = "Apagar todos os dados";
        const mensagem = document.getElementById("dados-mensagem");
        mensagem.textContent = "✓ Todos os dados foram apagados.";
        mensagem.hidden = false;
        document.documentElement.removeAttribute("data-tema");
        mostrarDadosGuardados();
    });
}


/* ---------- 6. Escrita: contador de palavras, rascunho guardado e autoavaliação ---------- */
const areaTexto = document.getElementById("texto-redacao");

if (areaTexto) {
    const contador = document.getElementById("contador");
    const seletorLimite = document.getElementById("limite");
    const estadoRascunho = document.getElementById("rascunho-estado");
    const linguaPagina = document.body.dataset.lingua || "geral";
    let temporizador = null;

    // Cada proposta tem o seu próprio rascunho
    function chaveRascunho() {
        return "plusloin-rascunho-" + linguaPagina + "-" + seletorLimite.value;
    }

    function contarPalavras() {
        const texto = areaTexto.value.trim();
        const palavras = texto === "" ? 0 : texto.split(/\s+/).length;
        const limites = seletorLimite.value.split("-");
        const minimo = Number(limites[0]);
        const maximo = Number(limites[1]);

        contador.textContent = palavras + (palavras === 1 ? " palavra" : " palavras") + " · objetivo: " + minimo + "–" + maximo;
        contador.classList.remove("dentro", "fora");
        if (palavras >= minimo && palavras <= maximo) contador.classList.add("dentro");
        else if (palavras > maximo) contador.classList.add("fora");
    }

    function guardarRascunho() {
        try {
            localStorage.setItem(chaveRascunho(), areaTexto.value);
            const agora = new Date();
            estadoRascunho.textContent = areaTexto.value ? "✓ Rascunho guardado às " + String(agora.getHours()).padStart(2, "0") + ":" + String(agora.getMinutes()).padStart(2, "0") : "";
        } catch (erro) { /* sem armazenamento */ }
    }

    function carregarRascunho() {
        try {
            areaTexto.value = localStorage.getItem(chaveRascunho()) || "";
            estadoRascunho.textContent = areaTexto.value ? "Rascunho recuperado." : "";
        } catch (erro) { areaTexto.value = ""; }
        contarPalavras();
    }

    areaTexto.addEventListener("input", function () {
        contarPalavras();
        clearTimeout(temporizador);
        temporizador = setTimeout(guardarRascunho, 600);
    });

    // Ao mudar de proposta, guarda o texto atual e abre o rascunho da outra
    let propostaAnterior = seletorLimite.value;
    seletorLimite.addEventListener("change", function () {
        const novo = seletorLimite.value;
        seletorLimite.value = propostaAnterior;
        guardarRascunho();
        seletorLimite.value = novo;
        propostaAnterior = novo;
        carregarRascunho();
    });

    document.getElementById("rascunho-copiar").addEventListener("click", function () {
        const botao = this;
        const terminar = function () {
            botao.textContent = "✓ Copiado";
            setTimeout(function () { botao.textContent = "📋 Copiar texto"; }, 1800);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(areaTexto.value).then(terminar);
        } else {
            areaTexto.select();
            document.execCommand("copy");
            terminar();
        }
    });

    // Limpar pede confirmação na própria página (dois cliques)
    let confirmarLimpar = false;
    document.getElementById("rascunho-limpar").addEventListener("click", function () {
        const botao = this;
        if (!confirmarLimpar && areaTexto.value) {
            confirmarLimpar = true;
            botao.textContent = "Clica outra vez para apagar";
            setTimeout(function () { confirmarLimpar = false; botao.textContent = "🗑️ Limpar"; }, 3000);
            return;
        }
        confirmarLimpar = false;
        botao.textContent = "🗑️ Limpar";
        areaTexto.value = "";
        guardarRascunho();
        contarPalavras();
        areaTexto.focus();
    });

    carregarRascunho();
}

// Lista de autoavaliação (fica guardada)
const listaAutoavaliacao = document.getElementById("autoavaliacao");

if (listaAutoavaliacao) {
    const chave = "plusloin-autoavaliacao-" + (document.body.dataset.lingua || "geral");
    const caixas = listaAutoavaliacao.querySelectorAll("input[type='checkbox']");
    const pontos = document.getElementById("autoavaliacao-pontos");

    function atualizarAutoavaliacao() {
        const marcadas = Array.from(caixas).filter(function (c) { return c.checked; });
        pontos.textContent = marcadas.length === caixas.length
            ? "✅ Tudo verificado! O teu texto está pronto."
            : marcadas.length + " de " + caixas.length + " pontos verificados.";
        try { localStorage.setItem(chave, JSON.stringify(marcadas.map(function (c) { return c.dataset.item; }))); } catch (erro) { /* ignorar */ }
    }

    try {
        const guardadas = JSON.parse(localStorage.getItem(chave)) || [];
        caixas.forEach(function (c) { c.checked = guardadas.indexOf(c.dataset.item) !== -1; });
    } catch (erro) { /* ignorar */ }

    caixas.forEach(function (c) { c.addEventListener("change", atualizarAutoavaliacao); });
    document.getElementById("autoavaliacao-limpar").addEventListener("click", function () {
        caixas.forEach(function (c) { c.checked = false; });
        atualizarAutoavaliacao();
    });
    atualizarAutoavaliacao();
}


/* ---------- 7. Seletor de língua ---------- */
const seletorLingua = document.querySelector(".seletor-lingua");

if (seletorLingua) {
    // Fecha a lista ao clicar fora dela
    document.addEventListener("click", function (evento) {
        if (!seletorLingua.contains(evento.target)) {
            seletorLingua.open = false;
        }
    });

    // Fecha a lista com a tecla Escape
    document.addEventListener("keydown", function (evento) {
        if (evento.key === "Escape") seletorLingua.open = false;
    });
}


/* ---------- 8. Lembrar a última língua visitada ---------- */
// Nas páginas de cada língua, o <body> tem data-lingua="ingles", etc.
const corpo = document.body;

try {
    if (corpo.dataset.lingua) {
        localStorage.setItem("plusloin-lingua", JSON.stringify({
            pasta: corpo.dataset.lingua,
            nome: corpo.dataset.linguaNome,
            codigo: corpo.dataset.linguaCodigo
        }));
    }

    // Na página inicial, mostra a caixa "Continuar"
    const caixaContinuar = document.getElementById("continuar");
    const guardada = JSON.parse(localStorage.getItem("plusloin-lingua"));

    if (caixaContinuar && guardada) {
        // Bandeira em imagem (os emojis de bandeiras não aparecem no Windows)
        const ficheiroBandeira = { en: "gb" }[guardada.codigo] || guardada.codigo;
        if (ficheiroBandeira) {
            document.getElementById("continuar-bandeira").innerHTML = '<img src="img/bandeiras/' + ficheiroBandeira + '.svg" alt="" class="bandeira" width="28" height="19">';
        }
        document.getElementById("continuar-nome").textContent = guardada.nome.toLowerCase();
        document.getElementById("continuar-link").href = guardada.pasta + "/index.html";
        caixaContinuar.hidden = false;
    }
} catch (erro) {
    // Se o navegador bloquear o armazenamento, o site continua a funcionar sem esta função
}



/* ---------- 9. Modo escuro ---------- */
const botaoTema = document.getElementById("tema-botao");

function atualizarBotaoTema() {
    const escuro = document.documentElement.getAttribute("data-tema") === "escuro";
    botaoTema.textContent = escuro ? "☀️" : "🌙";
    botaoTema.setAttribute("aria-label", escuro ? "Ativar modo claro" : "Ativar modo escuro");
    botaoTema.title = escuro ? "Modo claro" : "Modo escuro";
}

if (botaoTema) {
    atualizarBotaoTema();
    botaoTema.addEventListener("click", function () {
        const escuro = document.documentElement.getAttribute("data-tema") === "escuro";
        if (escuro) {
            document.documentElement.removeAttribute("data-tema");
        } else {
            document.documentElement.setAttribute("data-tema", "escuro");
        }
        try { localStorage.setItem("plusloin-tema", escuro ? "claro" : "escuro"); } catch (erro) { /* ignorar */ }
        atualizarBotaoTema();
    });
}


/* ---------- 10. Ouvir a pronúncia ---------- */
// Usa a síntese de voz do navegador (funciona melhor no Chrome e no Edge).
// Qualquer elemento com a classe "falavel" e um atributo lang ganha um botão 🔊.
const VOZES_POR_LINGUA = { en: "en-GB", fr: "fr-FR", es: "es-ES", de: "de-DE", it: "it-IT" };

function podeFalar() {
    return "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

function falar(texto, lingua, botao) {
    if (!podeFalar()) return;
    window.speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto);
    const codigo = VOZES_POR_LINGUA[lingua] || lingua;
    fala.lang = codigo;
    fala.rate = 0.9;
    const voz = window.speechSynthesis.getVoices().find(function (v) {
        return v.lang.replace("_", "-").toLowerCase().indexOf(codigo.slice(0, 2).toLowerCase()) === 0;
    });
    if (voz) fala.voice = voz;
    if (botao) {
        botao.classList.add("a-falar");
        fala.onend = fala.onerror = function () { botao.classList.remove("a-falar"); };
    }
    window.speechSynthesis.speak(fala);
}

function criarBotaoOuvir(texto, lingua, rotulo) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "ouvir";
    botao.textContent = "🔊";
    botao.setAttribute("aria-label", rotulo || "Ouvir a pronúncia");
    botao.title = rotulo || "Ouvir a pronúncia";
    botao.addEventListener("click", function (evento) {
        evento.stopPropagation();
        falar(texto, lingua, botao);
    });
    return botao;
}

// Disponível para outros ficheiros (exercícios e cartões)
window.PlusLoinVoz = { podeFalar: podeFalar, falar: falar, criarBotao: criarBotaoOuvir };

if (podeFalar()) {
    // Alguns navegadores só carregam as vozes depois de um pedido
    window.speechSynthesis.getVoices();

    document.querySelectorAll(".falavel").forEach(function (elemento) {
        const lingua = elemento.getAttribute("lang") || (elemento.closest("[lang]") && elemento.closest("[lang]").getAttribute("lang"));
        const texto = elemento.textContent.trim();
        if (!texto || !VOZES_POR_LINGUA[lingua]) return;
        elemento.insertAdjacentElement("afterend", criarBotaoOuvir(texto, lingua));
    });

    // Botão "ouvir o texto todo" (página de compreensão)
    document.querySelectorAll("[data-ouvir-alvo]").forEach(function (botao) {
        const alvo = document.getElementById(botao.dataset.ouvirAlvo);
        if (!alvo) return;
        botao.hidden = false;
        botao.addEventListener("click", function () {
            if (window.speechSynthesis.speaking) {
                window.speechSynthesis.cancel();
                botao.textContent = "🔊 Ouvir o texto";
                return;
            }
            const texto = Array.from(alvo.querySelectorAll("p")).map(function (p) { return p.textContent; }).join(" ");
            botao.textContent = "⏹ Parar";
            const fala = new SpeechSynthesisUtterance(texto);
            fala.lang = VOZES_POR_LINGUA[alvo.getAttribute("lang")];
            fala.rate = 0.9;
            fala.onend = fala.onerror = function () { botao.textContent = "🔊 Ouvir o texto"; };
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(fala);
        });
    });
}


/* ---------- 11. Painel "o teu progresso" (página inicial de cada língua) ---------- */
// Corre depois de todos os scripts (o banco de exercícios é carregado a seguir a este ficheiro)
document.addEventListener("DOMContentLoaded", function () {
const painel = document.getElementById("painel-progresso");

if (painel && corpo.dataset.lingua) {
    try {
        const progresso = JSON.parse(localStorage.getItem("plusloin-progresso-" + corpo.dataset.lingua));
        const nivelTeste = localStorage.getItem("plusloin-nivel-" + corpo.dataset.lingua);
        const seccao = document.getElementById("seccao-progresso");
        const ordem = ["B1", "B2", "C1", "C2"];

        if (progresso || nivelTeste) {
            const desbloqueado = (progresso && progresso.desbloqueado) || nivelTeste || "B1";
            const concluidos = (progresso && progresso.concluidos) || [];

            ordem.forEach(function (nivel) {
                const caixa = document.createElement("div");
                const vistos = progresso && progresso.vistos && progresso.vistos[nivel] ? progresso.vistos[nivel].length : 0;
                const rondas = progresso && progresso.rondas && progresso.rondas[nivel] ? progresso.rondas[nivel] : 0;
                const banco = window.PLUSLOIN_EXERCICIOS;
                const total = banco && banco[nivel] ? banco[nivel].gramatica.length + banco[nivel].vocabulario.length * 2 : 110;
                const pct = Math.min(100, Math.round((vistos / total) * 100));
                let estado;

                if (concluidos.indexOf(nivel) !== -1) {
                    estado = "✅ Concluído";
                    caixa.className = "painel-nivel painel-nivel-concluido";
                } else if (ordem.indexOf(nivel) <= ordem.indexOf(desbloqueado)) {
                    estado = rondas ? "▶️ " + rondas + (rondas === 1 ? " ronda" : " rondas") : "▶️ Disponível";
                    caixa.className = "painel-nivel";
                } else {
                    estado = "🔒 Bloqueado";
                    caixa.className = "painel-nivel";
                }

                caixa.innerHTML = "<strong>" + nivel + "</strong><span>" + estado + "</span>" +
                    '<div class="barra" title="' + pct + '% dos exercícios já vistos"><div class="barra-preenchida" style="width:' + pct + '%"></div></div>' +
                    "<span>" + pct + "% dos exercícios vistos</span>";
                painel.appendChild(caixa);
            });

            if (nivelTeste) {
                document.getElementById("progresso-teste").textContent = "No teste de nível ficaste no " + nivelTeste + ".";
            }
            seccao.hidden = false;
        }
    } catch (erro) {
        // Sem progresso guardado: o painel fica escondido
    }
}
});


/* ---------- 12. Progresso nos cartões das línguas (página inicial) ---------- */
document.querySelectorAll(".cartao-lingua[data-pasta]").forEach(function (cartao) {
    try {
        const p = JSON.parse(localStorage.getItem("plusloin-progresso-" + cartao.dataset.pasta));
        if (!p) return;
        const selo = document.createElement("span");
        selo.className = "cartao-lingua-progresso";
        const concluidos = (p.concluidos || []).length;
        selo.textContent = "⭐ " + (p.xp || 0) + " XP · " + (concluidos ? concluidos + (concluidos === 1 ? " nível concluído" : " níveis concluídos") : "nível " + (p.desbloqueado || "B1"));
        cartao.insertBefore(selo, cartao.querySelector(".cartao-link"));
    } catch (erro) { /* ignorar */ }
});


/* ---------- 13. Separadores de nível (página Compreensão) ---------- */
document.querySelectorAll(".separadores").forEach(function (grupo) {
    const botoes = grupo.querySelectorAll(".separador");
    botoes.forEach(function (botao) {
        botao.addEventListener("click", function () {
            if (window.speechSynthesis) window.speechSynthesis.cancel();
            botoes.forEach(function (b) {
                const ativo = b === botao;
                b.classList.toggle("ativo", ativo);
                b.setAttribute("aria-selected", ativo ? "true" : "false");
                document.getElementById(b.getAttribute("aria-controls")).hidden = !ativo;
            });
        });
    });
});


/* ---------- 14. Perguntas de escolha múltipla com correção (.quiz) ---------- */
document.querySelectorAll(".quiz").forEach(function (quiz) {
    const resultado = quiz.querySelector("[data-quiz-resultado]");

    quiz.querySelector('[data-quiz="corrigir"]').addEventListener("click", function () {
        let certas = 0;
        const itens = quiz.querySelectorAll(".item");
        itens.forEach(function (item) {
            const marcado = item.querySelector("input:checked");
            const ok = marcado && marcado.value === item.dataset.certa;
            if (ok) certas++;
            item.classList.remove("certo", "errado", "vazio");
            item.classList.add(ok ? "certo" : marcado ? "errado" : "vazio");
            const correcao = item.querySelector(".item-correcao");
            correcao.textContent = ok ? "" : "Resposta certa: " + item.dataset.certa;
            correcao.hidden = ok;
        });
        const pct = Math.round((certas / itens.length) * 100);
        resultado.textContent = "Resultado: " + certas + " / " + itens.length + (pct === 100 ? " — Perfeito! 🏆" : pct >= 50 ? " — Muito bem!" : " — Relê o texto e tenta outra vez.");
        resultado.className = "ficha-resultado " + (pct >= 50 ? "ficha-resultado-bom" : "ficha-resultado-fraco");
        resultado.hidden = false;
    });

    quiz.querySelector('[data-quiz="repetir"]').addEventListener("click", function () {
        quiz.querySelectorAll("input").forEach(function (r) { r.checked = false; });
        quiz.querySelectorAll(".item").forEach(function (item) {
            item.classList.remove("certo", "errado", "vazio");
            item.querySelector(".item-correcao").hidden = true;
        });
        resultado.hidden = true;
    });
});
