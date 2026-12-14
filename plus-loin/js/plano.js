/* =========================================================
   PLUS LOIN — Planos: Gratuito e Premium
   ---------------------------------------------------------
   Este ficheiro corre em todas as páginas e trata de:
   1. Saber se a conta é Premium (e simular a renovação)
   2. Contar o uso diário/semanal do plano gratuito
   3. Mostrar a janela "Isto é Premium" (paywall)
   4. Bloquear conteúdo marcado com data-premium="…"
   5. Mostrar/esconder elementos data-so-gratuito / data-so-premium
   6. Botão "Premium" no cabeçalho

   NOTA: é um trabalho escolar sem servidor. A subscrição fica
   guardada no navegador (localStorage) e o pagamento é simulado.
   Num site real, o pagamento seria feito por um serviço como o
   Stripe e o estado da conta ficaria guardado num servidor.
   ========================================================= */

(function () {
    const CHAVE_PLANO = "plusloin-plano";
    const CHAVE_USO = "plusloin-uso";

    // Pasta raiz do site (para os links funcionarem dentro de /ingles/, /frances/…)
    const script = document.currentScript;
    const RAIZ = script ? script.getAttribute("src").replace(/js\/plano\.js.*$/, "") : "";

    /* ---------- Preços e limites (mudar aqui) ---------- */
    const PRECOS = {
        mensal: { valor: 19.99, nome: "Premium mensal", periodo: "mês", meses: 1 },
        anual: { valor: 149.99, nome: "Premium anual", periodo: "ano", meses: 12 }
    };

    const LIMITES = {
        exercicios: { max: 3, dias: 1, texto: "sessões de exercícios por dia" },
        oral: { max: 5, dias: 1, texto: "frases de pronúncia e ditado por dia" },
        simulador: { max: 1, dias: 7, texto: "simulação de exame por semana" }
    };

    const NIVEIS_GRATIS = ["B1", "B2"];

    const CODIGOS = {
        ESTUDANTE: { tipo: "desconto", pct: 20, texto: "20% de desconto para estudantes" },
        PLUSLOIN10: { tipo: "desconto", pct: 10, texto: "10% de desconto" },
        CIDADELA: { tipo: "oferta", dias: 30, texto: "30 dias de Premium oferecidos pela Escola Cidadela" }
    };


    /* ---------- 1. Estado da conta ---------- */
    function hoje() {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }

    function somarMeses(data, meses) {
        const d = new Date(data);
        d.setMonth(d.getMonth() + meses);
        return d;
    }

    function somarDias(data, dias) {
        const d = new Date(data);
        d.setDate(d.getDate() + dias);
        return d;
    }

    function ler() {
        try { return JSON.parse(localStorage.getItem(CHAVE_PLANO)) || null; } catch (e) { return null; }
    }

    function guardar(plano) {
        try {
            if (plano) localStorage.setItem(CHAVE_PLANO, JSON.stringify(plano));
            else localStorage.removeItem(CHAVE_PLANO);
        } catch (e) { /* sem armazenamento */ }
    }

    function info() {
        const p = ler();
        if (!p) return null;
        // Simula a renovação automática: se a data passou e a renovação está ligada, cobra outro período
        let mudou = false;
        while (p.renovar && PRECOS[p.ciclo] && new Date(p.ate) <= new Date()) {
            const inicio = new Date(p.ate);
            p.ate = somarMeses(inicio, PRECOS[p.ciclo].meses).toISOString();
            p.pagamentos = p.pagamentos || [];
            p.pagamentos.push({ data: inicio.toISOString(), valor: PRECOS[p.ciclo].valor, descricao: "Renovação · " + PRECOS[p.ciclo].nome, ref: referencia() });
            mudou = true;
        }
        if (mudou) guardar(p);
        return p;
    }

    function premium() {
        const p = info();
        return !!(p && new Date(p.ate) > new Date());
    }

    function referencia() {
        return "PL-" + new Date().getFullYear() + "-" + String(Math.floor(Math.random() * 900000) + 100000);
    }

    // Ativa uma subscrição (chamado pelo checkout, pelo teste grátis ou por um código)
    function ativar(opcoes) {
        const agora = new Date();
        const anterior = info() || {};
        const pagamentos = anterior.pagamentos || [];
        const plano = {
            tipo: opcoes.tipo,                 // "pago", "teste" ou "oferta"
            ciclo: opcoes.ciclo || null,       // "mensal" ou "anual"
            desde: agora.toISOString(),
            ate: (opcoes.dias ? somarDias(agora, opcoes.dias) : somarMeses(agora, PRECOS[opcoes.ciclo].meses)).toISOString(),
            renovar: opcoes.tipo === "pago",
            nome: opcoes.nome || anterior.nome || "",
            email: opcoes.email || anterior.email || "",
            metodo: opcoes.metodo || null,
            testeUsado: anterior.testeUsado || opcoes.tipo === "teste",
            codigosUsados: anterior.codigosUsados || [],
            pagamentos: pagamentos
        };
        if (opcoes.pagamento) pagamentos.push(opcoes.pagamento);
        if (opcoes.codigo) plano.codigosUsados.push(opcoes.codigo);
        guardar(plano);
        return plano;
    }

    function cancelarRenovacao(cancelar) {
        const p = info();
        if (!p) return;
        p.renovar = !cancelar;
        guardar(p);
    }

    // Volta já ao plano gratuito (guarda o histórico e o teste grátis já usado)
    function terminar() {
        const p = info();
        if (!p) return;
        p.ate = new Date().toISOString();
        p.renovar = false;
        guardar(p);
    }

    function podeTestar() {
        const p = info();
        return !(p && p.testeUsado);
    }


    /* ---------- 2. Uso do plano gratuito ---------- */
    function lerUso() {
        try { return JSON.parse(localStorage.getItem(CHAVE_USO)) || {}; } catch (e) { return {}; }
    }

    function diasDesde(data) {
        return Math.round((new Date(hoje()) - new Date(data)) / 86400000);
    }

    function usados(chave) {
        const lim = LIMITES[chave];
        return (lerUso()[chave] || []).filter(function (d) { return diasDesde(d) < lim.dias; }).length;
    }

    function restantes(chave) {
        if (premium()) return Infinity;
        return Math.max(0, LIMITES[chave].max - usados(chave));
    }

    // Tenta gastar 1 utilização. Devolve true se pode continuar.
    function usar(chave) {
        if (premium()) return true;
        if (restantes(chave) <= 0) return false;
        const uso = lerUso();
        // Guarda só os últimos 7 dias
        uso[chave] = (uso[chave] || []).filter(function (d) { return diasDesde(d) < 7; });
        uso[chave].push(hoje());
        try { localStorage.setItem(CHAVE_USO, JSON.stringify(uso)); } catch (e) { /* ignorar */ }
        return true;
    }

    // Dias até voltar a ter uma utilização livre (para o simulador semanal)
    function diasAteLivre(chave) {
        const lim = LIMITES[chave];
        const lista = (lerUso()[chave] || []).filter(function (d) { return diasDesde(d) < lim.dias; }).sort();
        if (lista.length < lim.max) return 0;
        return lim.dias - diasDesde(lista[0]);
    }

    function textoUso(chave) {
        if (premium()) return "";
        const r = restantes(chave);
        const lim = LIMITES[chave];
        if (r > 0) return "Plano gratuito: " + (lim.max - r) + " de " + lim.max + " " + lim.texto + ".";
        const d = diasAteLivre(chave);
        return "Plano gratuito: já usaste as " + lim.max + " " + lim.texto + ". " +
            (lim.dias === 1 ? "Volta amanhã" : "Volta daqui a " + d + (d === 1 ? " dia" : " dias")) + " ou passa a Premium.";
    }


    /* ---------- 3. Janela "Isto é Premium" ---------- */
    let janela = null;

    function paywall(opcoes) {
        opcoes = opcoes || {};
        if (!janela) {
            janela = document.createElement("dialog");
            janela.className = "paywall";
            janela.setAttribute("aria-labelledby", "paywall-titulo");
            document.body.appendChild(janela);
            janela.addEventListener("click", function (e) { if (e.target === janela) janela.close(); });
        }
        const teste = podeTestar();
        janela.innerHTML =
            '<div class="paywall-conteudo">' +
                '<span class="paywall-icone" aria-hidden="true">⭐</span>' +
                '<h2 id="paywall-titulo">' + (opcoes.titulo || "Isto faz parte do Premium") + '</h2>' +
                '<p>' + (opcoes.texto || "No plano gratuito esta funcionalidade é limitada.") + '</p>' +
                '<ul class="paywall-lista">' +
                    '<li>✔ Exercícios, pronúncia e simulador <strong>ilimitados</strong></li>' +
                    '<li>✔ Níveis <strong>C1 e C2</strong> em todas as línguas</li>' +
                    '<li>✔ Livro de gramática completo e certificados</li>' +
                '</ul>' +
                '<p class="paywall-preco">Desde <strong>' + euros(PRECOS.anual.valor / 12) + '/mês</strong> no plano anual</p>' +
                '<div class="paywall-botoes">' +
                    '<a class="botao botao-primario" href="' + RAIZ + 'planos.html">Ver os planos</a>' +
                    (teste ? '<button type="button" class="botao botao-contorno" data-paywall="teste">Experimentar 7 dias grátis</button>' : '') +
                '</div>' +
                '<button type="button" class="paywall-fechar" data-paywall="fechar">Agora não</button>' +
            '</div>';
        janela.querySelector('[data-paywall="fechar"]').addEventListener("click", function () { janela.close(); });
        const botaoTeste = janela.querySelector('[data-paywall="teste"]');
        if (botaoTeste) botaoTeste.addEventListener("click", function () {
            ativar({ tipo: "teste", dias: 7 });
            location.reload();
        });
        if (typeof janela.showModal === "function") janela.showModal();
        else janela.setAttribute("open", "");
    }

    function euros(valor) {
        return valor.toFixed(2).replace(".", ",") + " €";
    }


    /* ---------- 4. Conteúdo bloqueado (data-premium) ---------- */
    function bloquearConteudo() {
        if (premium()) return;
        document.querySelectorAll("[data-premium]").forEach(function (el) {
            if (el.classList.contains("bloqueado-premium")) return;
            el.classList.add("bloqueado-premium");
            Array.from(el.children).forEach(function (filho) { filho.setAttribute("inert", ""); filho.setAttribute("aria-hidden", "true"); });
            const aviso = document.createElement("div");
            aviso.className = "premium-cadeado";
            aviso.innerHTML =
                '<span class="premium-cadeado-icone" aria-hidden="true">🔒</span>' +
                '<p><strong>' + (el.dataset.premium || "Conteúdo Premium") + '</strong></p>' +
                '<p class="texto-suave">Disponível no plano Premium.</p>' +
                '<a class="botao botao-primario botao-pequeno" href="' + RAIZ + 'planos.html">⭐ Desbloquear com Premium</a>';
            el.appendChild(aviso);
        });
    }


    /* ---------- 5. Elementos só para um plano ---------- */
    function mostrarPorPlano() {
        const p = premium();
        document.querySelectorAll("[data-so-gratuito]").forEach(function (el) { el.hidden = p; });
        document.querySelectorAll("[data-so-premium]").forEach(function (el) { el.hidden = !p; });
        document.documentElement.classList.toggle("conta-premium", p);
    }


    /* ---------- 6. Botão do cabeçalho ---------- */
    function botaoCabecalho() {
        const botao = document.querySelector("[data-plano-botao]");
        if (!botao) return;
        if (premium()) {
            botao.innerHTML = '⭐ <span class="botao-premium-texto">Premium ativo</span>';
            botao.classList.add("ativo");
            botao.href = RAIZ + "planos.html#conta";
            botao.setAttribute("aria-label", "A tua conta Premium"); botao.title = "A tua conta Premium";
        }
    }


    /* ---------- Interface pública (usada pelos outros ficheiros) ---------- */
    window.PlusLoinPlano = {
        PRECOS: PRECOS, LIMITES: LIMITES, NIVEIS_GRATIS: NIVEIS_GRATIS, CODIGOS: CODIGOS, RAIZ: RAIZ,
        premium: premium, info: info, ativar: ativar, terminar: terminar,
        cancelarRenovacao: cancelarRenovacao, podeTestar: podeTestar,
        usar: usar, usados: usados, restantes: restantes, diasAteLivre: diasAteLivre, textoUso: textoUso,
        paywall: paywall, euros: euros, referencia: referencia, somarMeses: somarMeses,
        nivelGratis: function (nivel) { return premium() || NIVEIS_GRATIS.indexOf(nivel) !== -1; }
    };

    function iniciar() {
        bloquearConteudo();
        mostrarPorPlano();
        botaoCabecalho();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
