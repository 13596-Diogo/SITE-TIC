/* =========================================================
   PLUS LOIN — Ligação ao servidor (contas e base de dados)
   ---------------------------------------------------------
   Quando o site é aberto através do XAMPP (Apache + PHP), existe
   uma API em api/index.php ligada à base de dados MySQL.

   Este ficheiro:
   1. Descobre se o servidor está ligado e se há sessão iniciada
   2. Copia o plano da conta (da base de dados) para o navegador,
      para o js/plano.js saber se a pessoa é Premium
   3. Atualiza o botão da conta no cabeçalho
   4. Sincroniza o progresso: o que fica guardado no navegador
      (XP, níveis, fichas…) também vai para a base de dados, para
      continuares noutro computador
   5. Disponibiliza window.PlusLoinAPI para as outras páginas

   Sem XAMPP (ficheiro aberto com duplo clique ou Live Server),
   o site continua a funcionar como antes, só sem contas.
   ========================================================= */

(function () {
    const script = document.currentScript;
    const RAIZ = script ? script.getAttribute("src").replace(/js\/api\.js.*$/, "") : "";
    const CHAVE_PLANO = "plusloin-plano";
    const CHAVE_MODO = "plusloin-modo-servidor";

    // Faz um pedido à API. Devolve uma promessa com { ok, estado, dados }.
    function pedir(caminho, dados) {
        const opcoes = { credentials: "same-origin", headers: {} };
        if (dados !== undefined) {
            opcoes.method = "POST";
            opcoes.headers["Content-Type"] = "application/json";
            opcoes.body = JSON.stringify(dados);
        }
        return fetch(RAIZ + "api/index.php/" + caminho, opcoes).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (corpo) {
                return { ok: r.ok, estado: r.status, dados: corpo };
            });
        });
    }

    function premiumNoNavegador() {
        return window.PlusLoinPlano ? window.PlusLoinPlano.premium() : false;
    }

    // Guarda o plano que veio da base de dados no formato do js/plano.js
    function guardarPlano(plano) {
        try {
            if (!plano) { localStorage.removeItem(CHAVE_PLANO); return; }
            const copia = {
                tipo: plano.tipo || "nenhum",
                ciclo: plano.ciclo || null,
                desde: plano.desde || null,
                ate: plano.tipo ? plano.ate : new Date(0).toISOString(),
                renovar: false,               // a renovação é feita pelo servidor, não pelo navegador
                renovarServidor: !!plano.renovar,
                metodo: plano.metodo || null,
                testeUsado: !!plano.testeUsado,
                codigosUsados: plano.codigosUsados || [],
                pagamentos: plano.pagamentos || [],
                servidor: true
            };
            localStorage.setItem(CHAVE_PLANO, JSON.stringify(copia));
        } catch (e) { /* sem armazenamento */ }
    }

    function iniciais(nome) {
        return nome.split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join("");
    }

    function botaoConta(utilizador) {
        const botao = document.querySelector("[data-conta-botao]");
        if (!botao) return;
        if (utilizador) {
            botao.href = RAIZ + "conta.html";
            botao.classList.add("com-sessao");
            botao.textContent = iniciais(utilizador.nome) || "👤";
            botao.setAttribute("aria-label", "A minha conta (" + utilizador.nome + ")");
            botao.title = "A minha conta";
        }
    }

    /* ---------- Sincronizar o progresso ---------- */
    // Chaves do navegador que NÃO vão para a base de dados (preferências deste computador)
    const NAO_SINCRONIZAR = ["plusloin-tema", "plusloin-lingua", "plusloin-plano", "plusloin-modo-servidor", "plusloin-sinc-meta", "plusloin-sinc-dono"];
    const CHAVE_META = "plusloin-sinc-meta";   // quando mudou cada chave (para saber qual é a mais recente)
    const CHAVE_DONO = "plusloin-sinc-dono";   // de que conta é o progresso que está neste navegador
    const guardarOriginal = Storage.prototype.setItem;
    const apagarOriginal = Storage.prototype.removeItem;
    let meta = {};
    let pendentes = {};
    let sincronizacaoAtiva = false;
    let temporizador = null;

    try { meta = JSON.parse(localStorage.getItem(CHAVE_META)) || {}; } catch (e) { meta = {}; }

    function sincronizavel(chave) {
        return typeof chave === "string" && chave.indexOf("plusloin-") === 0 && NAO_SINCRONIZAR.indexOf(chave) === -1;
    }

    function guardarMeta() {
        try { guardarOriginal.call(localStorage, CHAVE_META, JSON.stringify(meta)); } catch (e) { /* ignorar */ }
    }

    function marcar(chave) {
        meta[chave] = Date.now();
        guardarMeta();
        pendentes[chave] = true;
        if (sincronizacaoAtiva) {
            clearTimeout(temporizador);
            temporizador = setTimeout(enviar, 1500);   // junta várias alterações seguidas num só pedido
        }
    }

    // Todas as escritas no localStorage passam por aqui: as do progresso ficam marcadas para enviar
    Storage.prototype.setItem = function (chave, valor) {
        guardarOriginal.call(this, chave, valor);
        if (this === window.localStorage && sincronizavel(chave)) marcar(chave);
    };
    Storage.prototype.removeItem = function (chave) {
        apagarOriginal.call(this, chave);
        if (this === window.localStorage && sincronizavel(chave)) marcar(chave);
    };

    function itensPendentes() {
        const itens = Object.keys(pendentes).map(function (chave) {
            return { chave: chave, valor: localStorage.getItem(chave), ms: meta[chave] || Date.now() };
        });
        pendentes = {};
        return itens;
    }

    function enviar() {
        clearTimeout(temporizador);
        const itens = itensPendentes();
        if (!itens.length) return Promise.resolve();
        return pedir("progresso", { itens: itens }).then(function (r) {
            if (!r.ok) itens.forEach(function (i) { pendentes[i.chave] = true; });
        }).catch(function () {
            itens.forEach(function (i) { pendentes[i.chave] = true; });
        });
    }

    // Ao sair da página, envia o que ainda faltar
    window.addEventListener("pagehide", function () {
        if (!sincronizacaoAtiva || !Object.keys(pendentes).length || !navigator.sendBeacon) return;
        const corpo = new Blob([JSON.stringify({ itens: itensPendentes() })], { type: "application/json" });
        navigator.sendBeacon(RAIZ + "api/index.php/progresso", corpo);
    });

    function chavesLocais() {
        const lista = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (sincronizavel(k)) lista.push(k);
        }
        return lista;
    }

    // Apaga deste navegador o progresso da conta (ao terminar sessão, num computador partilhado)
    function limparLocal() {
        chavesLocais().forEach(function (k) { apagarOriginal.call(localStorage, k); });
        apagarOriginal.call(localStorage, CHAVE_META);
        apagarOriginal.call(localStorage, CHAVE_DONO);
        meta = {};
        pendentes = {};
        sincronizacaoAtiva = false;
    }

    // Junta o progresso do navegador com o da base de dados (fica o mais recente de cada um)
    function sincronizar(utilizador) {
        const dono = localStorage.getItem(CHAVE_DONO);
        if (dono && dono !== String(utilizador.id)) limparLocal();   // era de outra conta
        guardarOriginal.call(localStorage, CHAVE_DONO, String(utilizador.id));

        return pedir("progresso").then(function (r) {
            if (!r.ok) return false;
            const servidor = r.dados.dados || {};
            let mudou = false;
            Object.keys(servidor).forEach(function (chave) {
                if (!sincronizavel(chave)) return;
                const local = localStorage.getItem(chave);
                if (local === null || servidor[chave].ms > (meta[chave] || 0)) {
                    if (local !== servidor[chave].valor) {
                        guardarOriginal.call(localStorage, chave, servidor[chave].valor);
                        mudou = true;
                    }
                    meta[chave] = servidor[chave].ms;
                }
            });
            chavesLocais().forEach(function (chave) {
                if (!servidor[chave] || (meta[chave] || 0) > servidor[chave].ms) {
                    if (!meta[chave]) meta[chave] = Date.now();
                    pendentes[chave] = true;
                }
            });
            guardarMeta();
            sincronizacaoAtiva = true;
            enviar();
            return mudou;
        }).catch(function () { return false; });
    }

    let resolver;
    const pronto = new Promise(function (r) { resolver = r; });

    function terminar(estado) {
        try { sessionStorage.setItem(CHAVE_MODO, estado.servidor ? "1" : "0"); } catch (e) { /* ignorar */ }
        document.documentElement.classList.toggle("com-servidor", estado.servidor);
        document.documentElement.classList.toggle("com-sessao", !!estado.utilizador);
        botaoConta(estado.utilizador);
        resolver(estado);
    }

    window.PlusLoinAPI = {
        RAIZ: RAIZ,
        pronto: pronto,
        pedir: pedir,
        guardarPlano: guardarPlano,
        enviarProgresso: enviar,
        limparProgressoLocal: limparLocal,
        // Recarrega a página se o estado Premium mudou (para desbloquear/bloquear conteúdo)
        atualizarPlano: function (plano) {
            const antes = premiumNoNavegador();
            guardarPlano(plano);
            return antes !== premiumNoNavegador();
        }
    };

    // Só há servidor em http(s); com o ficheiro aberto diretamente não vale a pena tentar
    if (!/^https?:$/.test(location.protocol)) {
        terminar({ servidor: false, utilizador: null, plano: null });
        return;
    }

    pedir("eu").then(function (r) {
        if (r.ok && r.dados.utilizador) {
            const mudouPlano = window.PlusLoinAPI.atualizarPlano(r.dados.plano);
            sincronizar(r.dados.utilizador).then(function (mudouProgresso) {
                // Se chegou progresso novo da base de dados (ou o plano mudou), recarrega uma vez para o mostrar
                if ((mudouPlano || mudouProgresso) && !sessionStorage.getItem("plusloin-recarregou")) {
                    sessionStorage.setItem("plusloin-recarregou", "1");
                    location.reload();
                    return;
                }
                sessionStorage.removeItem("plusloin-recarregou");
                terminar({ servidor: true, utilizador: r.dados.utilizador, plano: r.dados.plano });
            });
        } else if (r.estado === 401 || (r.ok && r.dados.utilizador === null)) {
            // Servidor ligado, sem sessão: o plano é o gratuito
            const mudou = window.PlusLoinAPI.atualizarPlano(null);
            if (mudou && !sessionStorage.getItem("plusloin-recarregou")) {
                sessionStorage.setItem("plusloin-recarregou", "1");
                location.reload();
                return;
            }
            sessionStorage.removeItem("plusloin-recarregou");
            terminar({ servidor: true, utilizador: null, plano: null });
        } else {
            // 503: o PHP funciona mas o MySQL está desligado ou a base de dados não existe
            terminar({ servidor: false, utilizador: null, plano: null, motivo: r.estado === 503 ? r.dados.erro : null });
        }
    }).catch(function () {
        terminar({ servidor: false, utilizador: null, plano: null });
    });
})();
