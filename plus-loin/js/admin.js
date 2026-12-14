/* =========================================================
   PLUS LOIN — Painel da base de dados (só administradores)
   ---------------------------------------------------------
   Lê api/index.php/admin (PHP + MySQL) e organiza tudo em 6 separadores:
   1. Resumo       → números, receita por mês, planos e métodos
   2. Utilizadores → tabela com pesquisa, filtro, ordenação,
                     ficha de cada pessoa e exportação CSV
   3. Pagamentos   → filtros, faturas, reembolsos e exportação CSV
   4. Progresso    → XP e níveis de cada aluno em cada língua
   5. Atividade    → histórico escrito pelos triggers da base de dados
   6. Estrutura    → diagrama, tabelas, vistas, procedimentos e triggers

   RGPD: o servidor nunca envia palavras-passe nem sessões.
   Os emails ficam ocultos até se carregar em "Mostrar emails".
   ========================================================= */

(function () {
    const API = window.PlusLoinAPI;
    if (!API) return;
    const $ = function (id) { return document.getElementById(id); };
    let dados = null;
    let mostrarEmails = false;
    let ordem = { campo: "id", sobe: true };

    /* ---------- Utilitários ---------- */
    function euros(v) {
        return (v || 0).toFixed(2).replace(".", ",") + " €";
    }

    function escapar(t) {
        const d = document.createElement("div");
        d.textContent = t == null ? "" : String(t);
        return d.innerHTML;
    }

    function data(iso, comHora) {
        if (!iso) return "—";
        const d = new Date(iso);
        return comHora
            ? d.toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
            : d.toLocaleDateString("pt-PT");
    }

    // ana@exemplo.pt → an***@exemplo.pt
    function email(e) {
        if (mostrarEmails || !e) return e || "";
        const partes = e.split("@");
        return partes[0].slice(0, 2) + "***@" + partes[1];
    }

    function etiquetaPlano(u) {
        return '<span class="etiqueta ' + (u.premium ? "etiqueta-premium" : "etiqueta-clara") + '">' + escapar(u.plano) + "</span>" +
            (u.renova ? ' <span class="renova" title="Renovação automática ligada">↻</span>' : "");
    }

    function iniciais(nome) {
        return nome.split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join("").toUpperCase();
    }

    // Descarrega uma tabela em CSV (abre no Excel). Separador ";" porque o Excel em português usa vírgula nas casas decimais.
    function descarregarCSV(nome, cabecalho, linhas) {
        const celula = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
        const texto = "﻿" + [cabecalho].concat(linhas).map(function (l) { return l.map(celula).join(";"); }).join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
        a.download = nome;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }


    /* ---------- Separadores ---------- */
    const separadores = document.querySelectorAll(".painel-sep");
    function abrir(nome) {
        separadores.forEach(function (b) {
            const ativo = b.dataset.painel === nome;
            b.classList.toggle("ativo", ativo);
            b.setAttribute("aria-selected", String(ativo));
        });
        document.querySelectorAll(".painel-aba").forEach(function (a) { a.hidden = a.id !== "painel-" + nome; });
        history.replaceState(null, "", "#" + nome);
    }
    separadores.forEach(function (b) { b.addEventListener("click", function () { abrir(b.dataset.painel); }); });


    /* ---------- 1. Resumo ---------- */
    function desenharResumo() {
        const r = dados.resumo;
        $("kpi-u").textContent = r.utilizadores;
        $("kpi-u-sub").textContent = "+" + r.novos30dias + " nos últimos 30 dias";
        $("kpi-p").textContent = r.premium;
        $("kpi-p-sub").textContent = (r.utilizadores ? Math.round(r.premium / r.utilizadores * 100) : 0) + "% dos utilizadores";
        $("kpi-r").textContent = euros(r.receita);
        $("kpi-r-sub").textContent = r.pagamentos + " pagamentos simulados";
        $("kpi-m").textContent = euros(r.mrr);
        $("mini-reembolsos").textContent = r.reembolsos;
        $("mini-faturas").textContent = dados.pagamentos.filter(function (p) { return p.estado === "pago"; }).length;
        $("mini-xp").textContent = r.xp.toLocaleString("pt-PT");
        $("mini-falhas").textContent = r.falhasLogin24h;
        $("cnt-u").textContent = r.utilizadores;
        $("cnt-p").textContent = r.pagamentos;

        // Receita por mês (barras com novas + renovações)
        const meses = dados.porMes;
        const caixa = $("adm-grafico");
        if (!meses.length) {
            caixa.innerHTML = '<p class="texto-suave">Ainda não há pagamentos.</p>';
        } else {
            const max = Math.max.apply(null, meses.map(function (m) { return m.valor; }));
            caixa.innerHTML = meses.map(function (m) {
                const nome = new Date(m.mes + "-15T12:00:00").toLocaleDateString("pt-PT", { month: "short", year: "2-digit" });
                const altura = Math.max(4, Math.round(m.valor / max * 100));
                const renov = m.n ? Math.round(m.renovacoes / m.n * 100) : 0;
                return '<div class="admin-barra" title="' + nome + ": " + euros(m.valor) + " · " + m.novas + " novas, " + m.renovacoes + ' renovações">' +
                    '<span class="admin-barra-valor">' + euros(m.valor) + "</span>" +
                    '<span class="admin-barra-coluna" style="height:' + altura + '%"><span class="parte-renov" style="height:' + renov + '%"></span></span>' +
                    '<span class="admin-barra-mes">' + nome + "</span></div>";
            }).join("");
        }

        // Barras horizontais
        function barrasH(caixa, lista, rotulo, valor, texto) {
            const total = lista.reduce(function (s, x) { return s + valor(x); }, 0) || 1;
            caixa.innerHTML = lista.length ? lista.map(function (x) {
                const pct = Math.round(valor(x) / total * 100);
                return '<div class="barra-h"><span class="barra-h-rotulo">' + escapar(rotulo(x)) + '</span>' +
                    '<span class="barra-h-fundo"><span style="width:' + pct + '%"></span></span>' +
                    '<span class="barra-h-valor">' + texto(x) + "</span></div>";
            }).join("") : '<p class="texto-suave">Sem dados.</p>';
        }
        barrasH($("adm-planos"), dados.porPlano, function (x) { return x.plano; }, function (x) { return x.n; }, function (x) { return x.n; });
        barrasH($("adm-metodos"), dados.porMetodo, function (x) { return x.metodo; }, function (x) { return x.n; }, function (x) { return x.n + " · " + euros(x.valor); });

        $("adm-ultimos").innerHTML = dados.pagamentos.slice(0, 5).map(function (p) {
            return '<li><span class="ultimos-quem"><strong>' + escapar(p.utilizador) + "</strong><span class=\"texto-suave pequeno\">" +
                escapar(p.plano) + (p.tipo === "renovacao" ? " · renovação" : "") + " · " + escapar(p.metodo) + "</span></span>" +
                '<span class="ultimos-valor">' + euros(p.valor) + '<span class="texto-suave pequeno">' + data(p.data) + "</span></span></li>";
        }).join("") || '<li class="texto-suave">Ainda não há pagamentos.</li>';
    }


    /* ---------- 2. Utilizadores ---------- */
    function utilizadoresFiltrados() {
        const texto = $("u-procurar").value.trim().toLowerCase();
        const filtro = $("u-filtro").value;
        return dados.utilizadores.filter(function (u) {
            if (filtro === "premium" && !u.premium) return false;
            if (filtro === "gratuito" && u.premium) return false;
            if (filtro === "admin" && u.papel !== "admin") return false;
            return !texto || (u.nome + " " + u.plano + (mostrarEmails ? " " + u.email : "")).toLowerCase().indexOf(texto) !== -1;
        }).sort(function (a, b) {
            const x = a[ordem.campo], y = b[ordem.campo];
            const r = x == null ? 1 : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0;
            return ordem.sobe ? r : -r;
        });
    }

    function desenharUtilizadores() {
        const lista = utilizadoresFiltrados();
        $("u-total").textContent = lista.length + " de " + dados.utilizadores.length;
        $("u-linhas").innerHTML = lista.map(function (u) {
            return '<tr class="linha-clicavel" data-id="' + u.id + '" tabindex="0">' +
                "<td>" + u.id + "</td>" +
                '<td><span class="nome-celula"><span class="avatar avatar-mini">' + escapar(iniciais(u.nome)) + "</span>" + escapar(u.nome) +
                    (u.papel === "admin" ? ' <span class="etiqueta etiqueta-clara">admin</span>' : "") + "</span></td>" +
                "<td>" + escapar(email(u.email)) + "</td>" +
                "<td>" + etiquetaPlano(u) + "</td>" +
                "<td>" + data(u.planoAte) + "</td>" +
                "<td>" + data(u.criadoEm) + "</td>" +
                "<td>" + data(u.ultimoLogin, true) + "</td>" +
                '<td class="num">' + u.xp.toLocaleString("pt-PT") + "</td>" +
                '<td class="num">' + euros(u.totalPago) + "</td></tr>";
        }).join("") || '<tr><td colspan="9">Nenhum utilizador encontrado.</td></tr>';
        document.querySelectorAll(".tabela-ordenavel th[data-ordem]").forEach(function (th) {
            th.classList.toggle("ordenada", th.dataset.ordem === ordem.campo);
            th.setAttribute("aria-sort", th.dataset.ordem === ordem.campo ? (ordem.sobe ? "ascending" : "descending") : "none");
        });
    }

    document.querySelectorAll(".tabela-ordenavel th[data-ordem]").forEach(function (th) {
        th.tabIndex = 0;
        const ordenar = function () {
            ordem = { campo: th.dataset.ordem, sobe: ordem.campo === th.dataset.ordem ? !ordem.sobe : true };
            desenharUtilizadores();
        };
        th.addEventListener("click", ordenar);
        th.addEventListener("keydown", function (e) { if (e.key === "Enter") ordenar(); });
    });

    $("u-linhas").addEventListener("click", function (e) {
        const tr = e.target.closest("tr[data-id]");
        if (tr) abrirFicha(Number(tr.dataset.id));
    });
    $("u-linhas").addEventListener("keydown", function (e) {
        const tr = e.target.closest("tr[data-id]");
        if (tr && e.key === "Enter") abrirFicha(Number(tr.dataset.id));
    });

    $("u-csv").addEventListener("click", function () {
        descarregarCSV("plus-loin-utilizadores.csv",
            ["Nº", "Nome", "Email", "Tipo de conta", "Plano", "Válido até", "Registo", "Último login", "XP", "Total pago (€)"],
            utilizadoresFiltrados().map(function (u) {
                return [u.id, u.nome, email(u.email), u.papel === "admin" ? "Administrador" : "Aluno", u.plano, data(u.planoAte),
                    data(u.criadoEm), data(u.ultimoLogin, true), u.xp, u.totalPago.toFixed(2).replace(".", ",")];
            }));
    });


    /* ---------- Ficha de um utilizador ---------- */
    const NOMES_LINGUAS = { ingles: "Inglês", frances: "Francês", espanhol: "Espanhol", alemao: "Alemão", italiano: "Italiano" };

    function abrirFicha(id) {
        const u = dados.utilizadores.find(function (x) { return x.id === id; });
        if (!u) return;
        const subs = dados.subscricoes.filter(function (s) { return s.utilizadorId === id; });
        const pags = dados.pagamentos.filter(function (p) { return p.utilizadorId === id; });
        $("ficha-avatar").textContent = iniciais(u.nome);
        $("ficha-nome").textContent = u.nome;
        $("ficha-email").textContent = email(u.email);
        $("ficha-corpo").innerHTML =
            '<dl class="def-dados ficha-dados">' +
                "<div><dt>Nº de utilizador</dt><dd>" + u.id + "</dd></div>" +
                "<div><dt>Tipo de conta</dt><dd>" + (u.papel === "admin" ? "Administrador" : "Aluno") + "</dd></div>" +
                "<div><dt>Plano atual</dt><dd>" + etiquetaPlano(u) + "</dd></div>" +
                "<div><dt>Língua que aprende</dt><dd>" + (NOMES_LINGUAS[u.lingua] || "—") + "</dd></div>" +
                "<div><dt>Registo</dt><dd>" + data(u.criadoEm, true) + "</dd></div>" +
                "<div><dt>Aceitou a privacidade</dt><dd>" + data(u.privacidadeAceite, true) + "</dd></div>" +
                "<div><dt>Último login</dt><dd>" + data(u.ultimoLogin, true) + "</dd></div>" +
                "<div><dt>Total pago</dt><dd>" + euros(u.totalPago) + "</dd></div>" +
            "</dl>" +
            "<h3>Histórico de planos</h3>" +
            (subs.length ? '<ol class="linha-tempo">' + subs.map(function (s) {
                return '<li class="' + (s.ativa ? "ativa" : "") + '"><strong>' + escapar(s.plano) + "</strong> " +
                    (s.ativa ? '<span class="estado-ativo">● ativa</span>' : '<span class="texto-suave">terminada</span>') +
                    '<span class="texto-suave pequeno">' + data(s.inicio) + " → " + data(s.fim) +
                    (s.metodo ? " · " + escapar(s.metodo) : "") + (s.codigo ? " · código " + escapar(s.codigo) : "") +
                    (s.canceladaEm ? " · renovação cancelada a " + data(s.canceladaEm) : s.renova ? " · renova automaticamente" : "") + "</span></li>";
            }).join("") + "</ol>" : '<p class="texto-suave">Sempre no plano gratuito.</p>') +
            "<h3>Progresso nos estudos</h3>" +
            (function () {
                const prog = dados.progresso.filter(function (x) { return x.utilizadorId === id; });
                return prog.length ? '<ul class="ficha-progresso">' + prog.map(function (x) {
                    return "<li><strong>" + (NOMES_LINGUAS[x.lingua] || x.lingua) + "</strong> · nível " + (x.nivel || "—") +
                        " · " + x.xp.toLocaleString("pt-PT") + " XP · " + (x.respondidas ? Math.round(x.certas / x.respondidas * 100) + "% certas" : "sem respostas") +
                        (x.concluidos.length ? " · concluiu " + x.concluidos.join(", ") : "") + "</li>";
                }).join("") + "</ul>" : '<p class="texto-suave">Ainda não estudou com a sessão iniciada.</p>';
            })() +
            "<h3>Pagamentos</h3>" +
            (pags.length ? '<div class="tabela-wrapper"><table class="admin-tabela"><thead><tr><th>Data</th><th>Referência</th><th>Descrição</th><th class="num">Valor</th></tr></thead><tbody>' +
                pags.map(function (p) {
                    return "<tr><td>" + data(p.data) + "</td><td>" + escapar(p.ref) + "</td><td>" + escapar(p.plano) + (p.tipo === "renovacao" ? " (renovação)" : "") +
                        (p.codigo ? " · " + escapar(p.codigo) : "") + (p.estado === "reembolsado" ? ' <span class="etiqueta etiqueta-clara">reembolsado</span>' : "") +
                        '</td><td class="num">' + euros(p.valor) + "</td></tr>";
                }).join("") + "</tbody></table></div>" : '<p class="texto-suave">Nenhum pagamento.</p>') +
            "<h3>Últimos inícios de sessão</h3>" +
            (function () {
                const ses = dados.sessoes.filter(function (x) { return x.utilizadorId === id; }).slice(0, 5);
                return ses.length ? '<ul class="lista-sessoes">' + ses.map(function (x) {
                    return '<li class="' + (x.sucesso ? "" : "falhou") + '"><span>' + (x.sucesso ? "🔓 " : "⚠️ ") + escapar(x.navegador || "—") +
                        (x.sucesso ? "" : ' <span class="texto-suave">· palavra-passe errada</span>') + '</span><span class="texto-suave">' + data(x.data, true) + "</span></li>";
                }).join("") + "</ul>" : '<p class="texto-suave">Sem registos.</p>';
            })() +
            "<h3>Atividade recente</h3>" +
            (function () {
                const at = dados.atividade.filter(function (x) { return x.utilizadorId === id; }).slice(0, 8);
                return at.length ? '<ul class="lista-atividade">' + at.map(linhaAtividade).join("") + "</ul>" : '<p class="texto-suave">Sem registos.</p>';
            })() +
            '<div class="ficha-papel">' +
                (u.id === dados.eu
                    ? '<p class="texto-suave pequeno">Esta é a tua conta: não podes mudar o teu próprio tipo de conta.</p>'
                    : '<button type="button" class="botao ' + (u.papel === "admin" ? "botao-contorno" : "botao-primario") + ' botao-pequeno" id="ficha-papel">' +
                        (u.papel === "admin" ? "Tirar o acesso de administrador" : "🛡️ Tornar administrador") + '</button>' +
                      '<p class="codigo-mensagem" id="ficha-papel-msg" aria-live="polite"></p>') +
            '</div>' +
            '<p class="texto-suave pequeno">A palavra-passe não aparece aqui: está guardada com <em>hash</em> na tabela <code>credenciais</code>.</p>';
        const botaoPapel = $("ficha-papel");
        if (botaoPapel) botaoPapel.addEventListener("click", function () {
            const novo = u.papel === "admin" ? "aluno" : "admin";
            botaoPapel.disabled = true;
            API.pedir("admin/papel", { id: u.id, papel: novo }).then(function (r) {
                if (!r.ok) {
                    botaoPapel.disabled = false;
                    $("ficha-papel-msg").textContent = r.dados.erro || "Não foi possível.";
                    $("ficha-papel-msg").className = "codigo-mensagem erro";
                    return;
                }
                carregar().then(function () { abrirFicha(u.id); });
            });
        });
        const ficha = $("ficha");
        if (typeof ficha.showModal === "function") ficha.showModal(); else ficha.setAttribute("open", "");
    }
    $("ficha-fechar").addEventListener("click", function () { $("ficha").close(); });
    $("ficha").addEventListener("click", function (e) { if (e.target === this) this.close(); });


    /* ---------- 3. Pagamentos ---------- */
    function pagamentosFiltrados() {
        const texto = $("p-procurar").value.trim().toLowerCase();
        const metodo = $("p-metodo").value;
        const tipo = $("p-tipo").value;
        const estado = $("p-estado").value;
        return dados.pagamentos.filter(function (p) {
            if (metodo && p.metodo !== metodo) return false;
            if (tipo && p.tipo !== tipo) return false;
            if (estado && p.estado !== estado) return false;
            return !texto || (p.ref + " " + p.utilizador).toLowerCase().indexOf(texto) !== -1;
        });
    }

    function desenharPagamentos() {
        const lista = pagamentosFiltrados();
        const total = lista.reduce(function (s, p) { return s + (p.estado === "pago" ? p.valor : 0); }, 0);
        $("p-total").textContent = lista.length + " pagamentos · " + euros(total) + " recebidos";
        $("p-linhas").innerHTML = lista.map(function (p) {
            return "<tr>" +
                "<td>" + data(p.data, true) + "</td>" +
                "<td><code>" + escapar(p.ref) + "</code></td>" +
                "<td>" + (p.fatura ? '<a href="fatura.html?ref=' + encodeURIComponent(p.ref) + '">' + escapar(p.fatura) + "</a>" : "—") + "</td>" +
                "<td>" + escapar(p.utilizador) + '<br><span class="texto-suave pequeno">' + escapar(email(p.email)) + "</span></td>" +
                "<td>" + escapar(p.plano) + (p.codigo ? '<br><span class="texto-suave pequeno">código ' + escapar(p.codigo) + "</span>" : "") + "</td>" +
                '<td><span class="etiqueta ' + (p.tipo === "renovacao" ? "etiqueta-clara" : "etiqueta-premium") + '">' + (p.tipo === "renovacao" ? "Renovação" : "Nova") + "</span></td>" +
                "<td>" + escapar(p.metodo) + "</td>" +
                '<td class="num">' + euros(p.valor) + (p.desconto ? '<br><span class="texto-suave pequeno">−' + euros(p.desconto) + "</span>" : "") + "</td>" +
                "<td>" + (p.estado === "pago" ? '<span class="etiqueta etiqueta-sucesso">Pago</span>' : '<span class="etiqueta etiqueta-clara">Reembolsado</span><br><span class="texto-suave pequeno">' + data(p.reembolsadoEm) + "</span>") + "</td>" +
                "<td>" + (p.estado === "pago" ? '<button type="button" class="link-botao" data-reembolsar="' + escapar(p.ref) + '">Reembolsar</button>' : "") + "</td></tr>";
        }).join("") || '<tr><td colspan="10">Nenhum pagamento encontrado.</td></tr>';
    }

    // Reembolsar (o procedimento reembolsar_pagamento faz tudo na base de dados)
    $("p-linhas").addEventListener("click", function (e) {
        const botao = e.target.closest("[data-reembolsar]");
        if (!botao) return;
        if (!botao.dataset.confirmar) {
            botao.dataset.confirmar = "1";
            botao.textContent = "Confirmar?";
            setTimeout(function () { botao.dataset.confirmar = ""; botao.textContent = "Reembolsar"; }, 5000);
            return;
        }
        botao.disabled = true;
        const ref = botao.dataset.reembolsar;
        API.pedir("admin/reembolso", { ref: ref }).then(function (r) {
            const msg = $("p-msg");
            if (!r.ok) {
                botao.disabled = false;
                msg.textContent = r.dados.erro || "Não foi possível.";
                msg.className = "codigo-mensagem erro";
                return;
            }
            carregar().then(function () {
                msg.textContent = "✔ Pagamento " + ref + " reembolsado. A fatura foi anulada e o plano terminou.";
                msg.className = "codigo-mensagem certo";
            });
        });
    });

    $("p-csv").addEventListener("click", function () {
        descarregarCSV("plus-loin-pagamentos.csv",
            ["Data", "Referência", "Fatura", "Cliente", "Email", "Plano", "Tipo", "Método", "Código", "Desconto (€)", "Valor (€)", "Estado"],
            pagamentosFiltrados().map(function (p) {
                return [data(p.data, true), p.ref, p.fatura || "", p.utilizador, email(p.email), p.plano, p.tipo === "renovacao" ? "Renovação" : "Nova",
                    p.metodo, p.codigo || "", p.desconto.toFixed(2).replace(".", ","), p.valor.toFixed(2).replace(".", ","), p.estado === "pago" ? "Pago" : "Reembolsado"];
            }));
    });


    /* ---------- 4. Progresso ---------- */
    function desenharProgresso() {
        const nomes = {};
        dados.utilizadores.forEach(function (u) { nomes[u.id] = u.nome; });
        const porLingua = {};
        dados.progresso.forEach(function (x) { porLingua[x.lingua] = (porLingua[x.lingua] || 0) + x.xp; });
        const total = Object.keys(porLingua).reduce(function (s, k) { return s + porLingua[k]; }, 0) || 1;
        $("pr-linguas").innerHTML = Object.keys(porLingua).sort(function (a, b) { return porLingua[b] - porLingua[a]; }).map(function (k) {
            return '<div class="barra-h"><span class="barra-h-rotulo">' + (NOMES_LINGUAS[k] || k) + '</span><span class="barra-h-fundo"><span style="width:' +
                Math.round(porLingua[k] / total * 100) + '%"></span></span><span class="barra-h-valor">' + porLingua[k].toLocaleString("pt-PT") + " XP</span></div>";
        }).join("") || '<p class="texto-suave">Ainda não há progresso.</p>';
        const ranking = dados.utilizadores.filter(function (u) { return u.xp > 0; }).sort(function (a, b) { return b.xp - a.xp; }).slice(0, 5);
        $("pr-ranking").innerHTML = ranking.map(function (u, i) {
            return "<li><span>" + ["🥇", "🥈", "🥉", "4.", "5."][i] + " " + escapar(u.nome) + "</span><strong>" + u.xp.toLocaleString("pt-PT") + " XP</strong></li>";
        }).join("") || '<li class="texto-suave">Ainda não há progresso.</li>';
        $("pr-linhas").innerHTML = dados.progresso.map(function (x) {
            return "<tr><td>" + escapar(nomes[x.utilizadorId] || "—") + "</td><td>" + (NOMES_LINGUAS[x.lingua] || x.lingua) + "</td>" +
                '<td><span class="etiqueta etiqueta-clara">' + (x.nivel || "—") + "</span></td><td>" + (x.concluidos.join(", ") || "—") + "</td>" +
                '<td class="num">' + x.xp.toLocaleString("pt-PT") + '</td><td class="num">' + x.respondidas + "</td>" +
                '<td class="num">' + (x.respondidas ? Math.round(x.certas / x.respondidas * 100) + "%" : "—") + '</td><td class="num">' + x.dias + "</td>" +
                "<td>" + data(x.atualizado, true) + "</td></tr>";
        }).join("") || '<tr><td colspan="9">Ainda não há progresso guardado.</td></tr>';
    }


    /* ---------- 5. Atividade (escrita pelos triggers) ---------- */
    const ICONES_ATIVIDADE = {
        conta_criada: "🎉", conta_apagada: "🗑️", perfil: "✏️", papel: "🛡️", palavra_passe: "🔑", plano_iniciado: "⭐", plano_terminado: "⏹️",
        renovacao_cancelada: "↩️", renovacao_retomada: "↻", pagamento: "💳", renovacao: "↻", reembolso: "💸", login: "🔓", login_falhado: "⚠️"
    };
    const NOMES_TIPOS = {
        conta_criada: "Conta criada", conta_apagada: "Conta apagada", perfil: "Perfil", papel: "Tipo de conta", palavra_passe: "Palavra-passe",
        plano_iniciado: "Início de plano", plano_terminado: "Fim de plano", renovacao_cancelada: "Renovação cancelada", renovacao_retomada: "Renovação retomada",
        pagamento: "Pagamento", renovacao: "Renovação", reembolso: "Reembolso", login: "Início de sessão", login_falhado: "Palavra-passe errada"
    };

    function linhaAtividade(x) {
        return '<li class="atividade-' + x.tipo + '"><span>' + (ICONES_ATIVIDADE[x.tipo] || "•") + " " + escapar(x.descricao) + "</span>" +
            '<span class="texto-suave">' + data(x.data, true) + "</span></li>";
    }

    function atividadeFiltrada() {
        const texto = $("a-procurar").value.trim().toLowerCase();
        const tipo = $("a-tipo").value;
        return dados.atividade.filter(function (x) {
            if (tipo && x.tipo !== tipo) return false;
            return !texto || (x.utilizador + " " + x.descricao).toLowerCase().indexOf(texto) !== -1;
        });
    }

    function desenharAtividade() {
        const select = $("a-tipo");
        if (select.options.length === 1) {
            Object.keys(NOMES_TIPOS).forEach(function (t) { select.add(new Option(NOMES_TIPOS[t], t)); });
        }
        const lista = atividadeFiltrada();
        $("a-total").textContent = lista.length + " registos";
        $("a-linhas").innerHTML = lista.map(function (x) {
            return '<li class="atividade-' + x.tipo + '"><span>' + (ICONES_ATIVIDADE[x.tipo] || "•") + " <strong>" + escapar(x.utilizador) + "</strong> · " + escapar(x.descricao) + "</span>" +
                '<span class="texto-suave">' + data(x.data, true) + "</span></li>";
        }).join("") || '<li class="texto-suave">Nenhum registo.</li>';
    }

    ["a-procurar", "a-tipo"].forEach(function (id) {
        $(id).addEventListener("input", function () { if (dados) desenharAtividade(); });
    });
    $("a-csv").addEventListener("click", function () {
        descarregarCSV("plus-loin-atividade.csv", ["Data", "Utilizador", "Tipo", "Descrição"],
            atividadeFiltrada().map(function (x) { return [data(x.data, true), x.utilizador, NOMES_TIPOS[x.tipo] || x.tipo, x.descricao]; }));
    });


    /* ---------- 6. Estrutura ---------- */
    const DESCRICOES = {
        planos: "Catálogo dos planos e preços",
        codigos: "Códigos de desconto e de oferta",
        utilizadores: "As contas (só dados de perfil)",
        credenciais: "Palavras-passe protegidas (hash) — nunca mostradas",
        inicios_sessao: "Tentativas de início de sessão (guardadas 90 dias)",
        faturas: "Uma fatura por pagamento (criada por um trigger)",
        progresso: "Resumo do progresso de cada aluno em cada língua",
        progresso_dados: "Cópia do progresso do navegador (sincronização)",
        registo_atividade: "Histórico escrito pelos triggers",
        subscricoes: "Que plano cada pessoa teve e quando",
        pagamentos: "Pagamentos simulados"
    };
    const VISTAS = {
        v_utilizadores: "Utilizadores com o plano atual, a validade, o total pago e o XP",
        v_faturas: "Faturas com valor sem IVA, IVA e total",
        v_progresso: "Nível, XP e percentagem de acerto de cada aluno",
        v_atividade: "O histórico de atividade, com o nome de cada pessoa",
        v_inicios_sessao: "Inícios de sessão (conseguidos e falhados)",
        v_pagamentos: "Pagamentos com o nome do cliente e do plano",
        v_subscricoes: "Histórico de planos, ativos e terminados",
        v_receita_por_mes: "Receita, novas subscrições e renovações por mês",
        v_resumo: "Os números gerais numa só linha"
    };
    const ORDEM_TABELAS = ["utilizadores", "credenciais", "inicios_sessao", "subscricoes", "pagamentos", "faturas", "planos", "codigos", "progresso", "progresso_dados", "registo_atividade"];

    // Diagrama entidade-relação em SVG: posição de cada tabela numa grelha (coluna, linha)
    const POSICOES = {
        progresso_dados: [0, 0], progresso: [1, 0], inicios_sessao: [2, 0], registo_atividade: [3, 0],
        credenciais: [0, 1], utilizadores: [1, 1], codigos: [2, 1], planos: [3, 1],
        faturas: [0, 2], pagamentos: [1, 2], subscricoes: [2, 2]
    };

    function desenharDiagrama(tabelas) {
        const L = 200, ESP_X = 60, ESP_Y = 50, CAB = 30, LIN = 19;
        const caixas = {};
        // Só as colunas-chave (🔑 e 🔗) aparecem no diagrama, para ficar legível
        tabelas.forEach(function (t, i) {
            const pos = POSICOES[t.nome] || [i % 4, 3 + Math.floor(i / 4)];
            const chaves = t.colunas.filter(function (c) { return c.pk || c.liga; });
            caixas[t.nome] = { t: t, col: pos[0], lin: pos[1], chaves: chaves, h: CAB + (chaves.length + 1) * LIN + 8 };
        });
        const alturaLinha = {};
        Object.keys(caixas).forEach(function (n) { const c = caixas[n]; alturaLinha[c.lin] = Math.max(alturaLinha[c.lin] || 0, c.h); });
        const yLinha = {};
        let y = 10;
        Object.keys(alturaLinha).sort(function (a, b) { return a - b; }).forEach(function (l) { yLinha[l] = y; y += alturaLinha[l] + ESP_Y; });
        Object.keys(caixas).forEach(function (n) {
            const c = caixas[n];
            c.x = 10 + c.col * (L + ESP_X);
            c.y = yLinha[c.lin] + (alturaLinha[c.lin] - c.h) / 2;
        });
        const largura = 10 + 4 * (L + ESP_X), fundo = y - ESP_Y + 24, altura = fundo + 16;

        // Ponto na borda de uma caixa, na direção de outro ponto
        function borda(c, px, py) {
            const cx = c.x + L / 2, cy = c.y + c.h / 2, dx = px - cx, dy = py - cy;
            const k = Math.min(Math.abs((L / 2) / (dx || 1e-6)), Math.abs((c.h / 2) / (dy || 1e-6)));
            return [cx + dx * k, cy + dy * k];
        }

        let linhas = "";
        Object.keys(caixas).forEach(function (n) {
            const filho = caixas[n];
            filho.chaves.forEach(function (c) {
                if (!c.liga) return;
                const pai = caixas[c.liga.split(".")[0]];
                if (!pai || pai === filho) return;
                let d;
                if (Math.abs(pai.col - filho.col) > 1) {
                    // Ligação comprida: contorna as outras tabelas por baixo do diagrama
                    const xa = filho.x + L / 2 + 30, xb = pai.x + L / 2;
                    d = "M" + xa + " " + (filho.y + filho.h) + " V" + fundo + " H" + xb + " V" + (pai.y + pai.h);
                } else {
                    const a = borda(filho, pai.x + L / 2, pai.y + pai.h / 2);
                    const b = borda(pai, filho.x + L / 2, filho.y + filho.h / 2);
                    d = "M" + a[0] + " " + a[1] + " L" + b[0] + " " + b[1];
                }
                linhas += '<path class="er-linha" d="' + d + '" marker-end="url(#er-um)" marker-start="url(#er-muitos)"><title>' +
                    n + "." + c.nome + " → " + c.liga + "</title></path>";
            });
        });

        let blocos = "";
        Object.keys(caixas).forEach(function (n) {
            const c = caixas[n];
            const resto = c.t.colunas.length - c.chaves.length;
            blocos += '<g class="er-tabela' + (n === "credenciais" ? " er-protegida" : "") + '" data-tabela="' + n + '" tabindex="0" role="link" aria-label="Tabela ' + n + '">' +
                '<rect class="er-caixa" x="' + c.x + '" y="' + c.y + '" width="' + L + '" height="' + c.h + '" rx="8"/>' +
                '<rect class="er-cabeca" x="' + c.x + '" y="' + c.y + '" width="' + L + '" height="' + CAB + '" rx="8"/>' +
                '<rect class="er-cabeca" x="' + c.x + '" y="' + (c.y + CAB - 8) + '" width="' + L + '" height="8"/>' +
                '<text class="er-nome" x="' + (c.x + 12) + '" y="' + (c.y + 20) + '">' + n + "</text>" +
                '<text class="er-conta" x="' + (c.x + L - 10) + '" y="' + (c.y + 20) + '" text-anchor="end">' + c.t.linhas + "</text>" +
                c.chaves.map(function (col, i) {
                    return '<text class="er-coluna" x="' + (c.x + 12) + '" y="' + (c.y + CAB + 16 + i * LIN) + '">' + (col.pk ? "🔑 " : "🔗 ") + col.nome + "</text>";
                }).join("") +
                '<text class="er-resto" x="' + (c.x + 12) + '" y="' + (c.y + CAB + 16 + c.chaves.length * LIN) + '">+ ' + resto + " colunas</text></g>";
        });

        $("e-diagrama").innerHTML = '<svg viewBox="0 0 ' + largura + " " + altura + '" role="img" aria-label="Diagrama entidade-relação da base de dados plusloin">' +
            '<defs><marker id="er-um" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M11 1 L11 11 M7 1 L7 11" class="er-marca"/></marker>' +
            '<marker id="er-muitos" viewBox="0 0 12 12" refX="1" refY="6" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M1 6 L11 1 M1 6 L11 6 M1 6 L11 11" class="er-marca"/></marker></defs>' +
            linhas + blocos + "</svg>" +
            '<p class="legenda"><span>┼ "um"</span> <span>⋲ "muitos"</span> · Ex.: um utilizador tem muitos pagamentos. A tabela <code>registo_atividade</code> não tem ligação de propósito: o histórico fica mesmo que a conta seja apagada.</p>';

        $("e-diagrama").querySelectorAll("[data-tabela]").forEach(function (g) {
            const ir = function () {
                const alvo = document.getElementById("tabela-" + g.dataset.tabela);
                if (alvo) { alvo.scrollIntoView({ behavior: "smooth", block: "center" }); alvo.classList.add("destacada"); setTimeout(function () { alvo.classList.remove("destacada"); }, 1500); }
            };
            g.addEventListener("click", ir);
            g.addEventListener("keydown", function (e) { if (e.key === "Enter") ir(); });
        });
    }

    function desenharEstrutura() {
        const e = dados.esquema;
        $("e-versao").textContent = /mariadb/i.test(e.versao) ? "MariaDB " + e.versao.split("-")[0] : "MySQL " + e.versao;
        $("e-nome").textContent = e.baseDados;
        const tabelas = e.tabelas.slice().sort(function (a, b) { return ORDEM_TABELAS.indexOf(a.nome) - ORDEM_TABELAS.indexOf(b.nome); });
        $("e-tabelas").innerHTML = tabelas.map(function (t) {
            return '<article class="esquema-tabela' + (t.nome === "credenciais" ? " esquema-protegida" : "") + '" id="tabela-' + t.nome + '">' +
                '<header><strong>' + (t.nome === "credenciais" ? "🔒 " : "") + t.nome + '</strong><span>' + t.linhas + (t.linhas === 1 ? " linha" : " linhas") + "</span></header>" +
                '<p class="esquema-desc">' + escapar(DESCRICOES[t.nome] || t.descricao || "") + "</p>" +
                "<ul>" + t.colunas.map(function (c) {
                    return "<li><span>" + (c.pk ? "🔑 " : c.liga ? "🔗 " : "") + "<code>" + c.nome + "</code>" + (c.obrigatoria && !c.pk ? "*" : "") + "</span>" +
                        '<span class="esquema-tipo">' + (c.liga ? '<a href="#tabela-' + c.liga.split(".")[0] + '">→ ' + c.liga + "</a>" : (c.tipo || "").toLowerCase()) + "</span></li>";
                }).join("") + "</ul></article>";
        }).join("");
        $("e-vistas").innerHTML = e.vistas.map(function (v) {
            return "<li><code>" + v + "</code><span>" + escapar(VISTAS[v] || "") + "</span></li>";
        }).join("");
        $("e-rotinas").innerHTML = e.rotinas.map(function (r) {
            return "<li><code>" + r.nome + (r.tipo === "FUNCTION" ? "()" : "") + '</code><span><span class="etiqueta etiqueta-clara">' +
                (r.tipo === "FUNCTION" ? "função" : "procedimento") + "</span> " + escapar(r.descricao || "") + "</span></li>";
        }).join("") || '<li class="texto-suave">Nenhum.</li>';
        $("e-triggers").innerHTML = e.triggers.map(function (t) {
            const quando = { "AFTER INSERT": "depois de inserir em", "AFTER UPDATE": "depois de alterar em", "AFTER DELETE": "depois de apagar em" }[t.quando] || t.quando;
            return "<li><code>" + t.nome + "</code><span>" + quando + " <strong>" + t.tabela + "</strong></span></li>";
        }).join("") || '<li class="texto-suave">Nenhum.</li>';
        desenharDiagrama(tabelas);
    }


    /* ---------- Carregar ---------- */
    function desenharTudo() {
        desenharResumo();
        desenharUtilizadores();
        desenharPagamentos();
        desenharProgresso();
        desenharAtividade();
        desenharEstrutura();
    }

    function carregar() {
        return API.pedir("admin").then(function (r) {
            if (!r.ok) {
                $("admin-negado").hidden = false;
                if (r.estado === 403) {
                    $("admin-negado-texto").textContent = "A tua conta não é de administrador.";
                    $("admin-negado").querySelector("a").hidden = true;
                }
                return;
            }
            dados = r.dados;
            API.pronto.then(function (e) { dados.eu = e.utilizador ? e.utilizador.id : null; });
            const metodos = $("p-metodo");
            if (metodos.options.length === 1) {
                dados.porMetodo.forEach(function (m) { metodos.add(new Option(m.metodo, m.metodo)); });
            }
            $("painel").hidden = false;
            desenharTudo();
        });
    }

    API.pronto.then(function (estado) {
        if (!estado.servidor) { $("sem-servidor").hidden = false;
            if (estado.motivo) $("sem-servidor-motivo").textContent = "⚠️ " + estado.motivo; return; }
        carregar().then(function () {
            const aba = location.hash.slice(1);
            if (["utilizadores", "pagamentos", "progresso", "atividade", "estrutura"].indexOf(aba) !== -1) abrir(aba);
        });
    });

    ["u-procurar", "u-filtro"].forEach(function (id) {
        $(id).addEventListener("input", function () { if (dados) desenharUtilizadores(); });
    });
    ["p-procurar", "p-metodo", "p-tipo", "p-estado"].forEach(function (id) {
        $(id).addEventListener("input", function () { if (dados) desenharPagamentos(); });
    });
    $("adm-emails").addEventListener("click", function () {
        mostrarEmails = !mostrarEmails;
        this.textContent = mostrarEmails ? "🙈 Ocultar emails" : "👁 Mostrar emails";
        this.setAttribute("aria-pressed", String(mostrarEmails));
        if (dados) { desenharUtilizadores(); desenharPagamentos(); desenharResumo(); }
    });
    $("adm-atualizar").addEventListener("click", function () {
        const b = this;
        b.disabled = true;
        carregar().then(function () { b.disabled = false; });
    });
})();
