/* =========================================================
   PLUS LOIN — Contas: entrar, criar conta e definições
   ---------------------------------------------------------
   Páginas: entrar.html e conta.html
   Fala com a API em PHP (api/index.php) através de js/api.js.
   1. Comum (mostrar a palavra-passe, sem servidor)
   2. Entrar / criar conta
   3. Definições da conta (perfil, plano, pagamentos,
      segurança e privacidade)
   ========================================================= */

(function () {
    const API = window.PlusLoinAPI;
    const P = window.PlusLoinPlano;
    if (!API) return;
    const $ = function (id) { return document.getElementById(id); };

    function dataCurta(iso) {
        return iso ? new Date(iso).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }) : "—";
    }

    function dataHora(iso) {
        return iso ? new Date(iso).toLocaleString("pt-PT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
    }

    function escapar(t) {
        const d = document.createElement("div");
        d.textContent = t == null ? "" : String(t);
        return d.innerHTML;
    }

    function mensagem(el, texto, certo) {
        el.textContent = texto;
        el.className = "codigo-mensagem " + (certo ? "certo" : "erro");
    }

    function erroForm(el, texto) {
        el.textContent = texto;
        el.hidden = !texto;
    }

    // Só aceita voltar para páginas deste site (evita redireções para sites estranhos)
    function destinoSeguro() {
        const v = new URLSearchParams(location.search).get("voltar") || "conta.html";
        return /^[a-z0-9\-]+\.html([?#].*)?$/i.test(v) ? v : "conta.html";
    }


    /* ---------- 1. Comum ---------- */
    document.querySelectorAll("[data-ver]").forEach(function (b) {
        b.addEventListener("click", function () {
            const campo = $(b.dataset.ver);
            const ver = campo.type === "password";
            campo.type = ver ? "text" : "password";
            b.setAttribute("aria-label", ver ? "Esconder a palavra-passe" : "Mostrar a palavra-passe");
        });
    });

    API.pronto.then(function (estado) {
        if (!estado.servidor) {
            $("sem-servidor").hidden = false;
            if (estado.motivo) $("sem-servidor-motivo").textContent = "⚠️ " + estado.motivo;
            return;
        }
        if ($("conta-formularios")) paginaEntrar(estado);
        if ($("definicoes")) paginaConta(estado);
    });


    /* ---------- 2. Entrar / criar conta ---------- */
    function paginaEntrar(estado) {
        if (estado.utilizador) { location.replace(destinoSeguro()); return; }
        $("conta-formularios").hidden = false;

        function mudarAba(registar) {
            $("sep-entrar").classList.toggle("ativo", !registar);
            $("sep-registar").classList.toggle("ativo", registar);
            $("sep-entrar").setAttribute("aria-selected", String(!registar));
            $("sep-registar").setAttribute("aria-selected", String(registar));
            $("form-entrar").hidden = registar;
            $("form-registar").hidden = !registar;
        }
        $("sep-entrar").addEventListener("click", function () { mudarAba(false); });
        $("sep-registar").addEventListener("click", function () { mudarAba(true); });
        if (new URLSearchParams(location.search).get("modo") === "registar") mudarAba(true);

        // Força da palavra-passe
        $("reg-pp").addEventListener("input", function () {
            const v = this.value;
            let pontos = 0;
            if (v.length >= 8) pontos++;
            if (v.length >= 12) pontos++;
            if (/\d/.test(v) && /[a-zA-Z]/.test(v)) pontos++;
            if (/[^a-zA-Z0-9]/.test(v)) pontos++;
            const barra = $("forca-barra");
            barra.style.width = (pontos * 25) + "%";
            barra.className = ["", "fraca", "media", "boa", "forte"][pontos];
        });

        function concluir(r, botao, erro, texto) {
            if (!r.ok) {
                erroForm(erro, r.dados.erro || "Não foi possível. Tenta outra vez.");
                botao.disabled = false;
                botao.textContent = texto;
                return;
            }
            API.guardarPlano(r.dados.plano);
            location.href = destinoSeguro();
        }

        $("form-entrar").addEventListener("submit", function (e) {
            e.preventDefault();
            const erro = $("entrar-erro");
            const email = $("entrar-email").value.trim();
            const pp = $("entrar-pp").value;
            if (!email || !pp) return erroForm(erro, "Escreve o email e a palavra-passe.");
            const botao = this.querySelector("button[type=submit]");
            botao.disabled = true;
            botao.textContent = "A entrar…";
            API.pedir("entrar", { email: email, palavra_passe: pp }).then(function (r) { concluir(r, botao, erro, "Entrar"); });
        });

        $("form-registar").addEventListener("submit", function (e) {
            e.preventDefault();
            const erro = $("registar-erro");
            const dados = {
                nome: $("reg-nome").value.trim(),
                email: $("reg-email").value.trim(),
                palavra_passe: $("reg-pp").value,
                aceito: $("reg-aceito").checked
            };
            // Verificações rápidas (o servidor volta a verificar tudo)
            if (dados.nome.length < 2) return erroForm(erro, "Escreve o teu nome.");
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) return erroForm(erro, "Escreve um email válido.");
            if (dados.palavra_passe.length < 8 || !/\d/.test(dados.palavra_passe) || !/[a-zA-Z]/.test(dados.palavra_passe))
                return erroForm(erro, "A palavra-passe tem de ter pelo menos 8 caracteres, com letras e números.");
            if (!dados.aceito) return erroForm(erro, "Tens de aceitar a política de privacidade.");
            const botao = this.querySelector("button[type=submit]");
            botao.disabled = true;
            botao.textContent = "A criar a conta…";
            API.pedir("registar", dados).then(function (r) { concluir(r, botao, erro, "Criar conta"); });
        });
    }


    /* ---------- 3. Definições da conta ---------- */
    function paginaConta(estado) {
        if (!estado.utilizador) { location.replace("entrar.html?voltar=conta.html"); return; }
        let u = estado.utilizador;
        let plano = estado.plano;
        $("definicoes").hidden = false;

        // Abas
        const ABAS = ["perfil", "plano", "pagamentos", "seguranca", "privacidade"];
        function abrirAba(nome) {
            if (ABAS.indexOf(nome) === -1) nome = "perfil";
            ABAS.forEach(function (a) { $("aba-" + a).hidden = a !== nome; });
            document.querySelectorAll("[data-aba]").forEach(function (l) {
                const ativo = l.dataset.aba === nome;
                l.classList.toggle("ativo", ativo);
                if (ativo) l.setAttribute("aria-current", "page"); else l.removeAttribute("aria-current");
            });
        }
        document.querySelectorAll("[data-aba]").forEach(function (l) {
            l.addEventListener("click", function (e) {
                e.preventDefault();
                history.replaceState(null, "", "#" + l.dataset.aba);
                abrirAba(l.dataset.aba);
            });
        });
        abrirAba(location.hash.slice(1));

        function desenharPerfil() {
            $("def-nome").textContent = u.nome;
            $("def-email").textContent = u.email;
            $("def-avatar").textContent = u.nome.split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join("").toUpperCase();
            $("perfil-nome").value = u.nome;
            $("perfil-email").value = u.email;
            $("perfil-lingua").value = u.linguaPreferida || "";
            $("perfil-desde").textContent = dataCurta(u.criadoEm);
            $("perfil-login").textContent = dataHora(u.ultimoLogin);
            $("perfil-papel").textContent = u.papel === "admin" ? "Administrador" : "Aluno";
            $("def-admin").hidden = u.papel !== "admin";
        }

        function desenharPlano() {
            const caixa = $("plano-caixa");
            const precos = P ? P.PRECOS : {};
            const euros = P ? P.euros : function (v) { return v + " €"; };
            if (plano.ativo) {
                const nomes = { pago: precos[plano.ciclo] ? precos[plano.ciclo].nome : "Premium", teste: "Teste grátis de 7 dias", oferta: "Premium oferecido" };
                caixa.innerHTML =
                    '<div class="plano-cartao plano-cartao-premium">' +
                        '<span class="etiqueta etiqueta-premium">⭐ Premium</span>' +
                        '<h3>' + nomes[plano.tipo] + '</h3>' +
                        '<dl class="def-dados">' +
                            '<div><dt>Estado</dt><dd><span class="estado-ativo">● Ativo</span></dd></div>' +
                            '<div><dt>Desde</dt><dd>' + dataCurta(plano.desde) + '</dd></div>' +
                            '<div><dt>' + (plano.renovar ? "Próxima renovação" : "Termina a") + '</dt><dd>' + dataCurta(plano.ate) + '</dd></div>' +
                            (plano.tipo === "pago" ? '<div><dt>Preço</dt><dd>' + euros(precos[plano.ciclo].valor) + ' por ' + precos[plano.ciclo].periodo + '</dd></div>' : '') +
                            (plano.metodo ? '<div><dt>Forma de pagamento</dt><dd>' + escapar(plano.metodo) + '</dd></div>' : '') +
                            '<div><dt>Renovação automática</dt><dd>' + (plano.renovar ? "Ligada" : "Desligada") + '</dd></div>' +
                        '</dl>' +
                        '<div class="grupo-botoes">' +
                            (plano.tipo === "pago"
                                ? '<button type="button" class="botao botao-contorno botao-pequeno" id="plano-renovar">' + (plano.renovar ? "Cancelar a renovação" : "Retomar a renovação") + '</button>'
                                : '<a href="checkout.html?plano=anual" class="botao botao-primario botao-pequeno">Assinar o Premium</a>') +
                            '<a href="planos.html" class="botao botao-contorno botao-pequeno">Ver os planos</a>' +
                        '</div>' +
                    '</div>';
                const b = $("plano-renovar");
                if (b) b.addEventListener("click", function () {
                    API.pedir("renovacao", { renovar: !plano.renovar }).then(function (r) {
                        if (r.ok) { plano = r.dados.plano; API.guardarPlano(plano); desenharPlano(); }
                    });
                });
            } else {
                caixa.innerHTML =
                    '<div class="plano-cartao">' +
                        '<span class="etiqueta etiqueta-clara">Gratuito</span>' +
                        '<h3>Plano gratuito</h3>' +
                        '<p class="texto-suave">Níveis B1 e B2, 3 sessões de exercícios por dia, gramática (unidades 1 e 2) e 1 simulação de exame por semana.</p>' +
                        (plano.tipo ? '<p class="texto-suave pequeno">O teu último Premium terminou a ' + dataCurta(plano.ate) + '.</p>' : '') +
                        '<div class="grupo-botoes">' +
                            '<a href="checkout.html?plano=anual" class="botao botao-primario botao-pequeno">⭐ Passar a Premium</a>' +
                            (!plano.testeUsado ? '<button type="button" class="botao botao-contorno botao-pequeno" id="plano-teste">Experimentar 7 dias grátis</button>' : '') +
                        '</div>' +
                    '</div>';
                const t = $("plano-teste");
                if (t) t.addEventListener("click", function () {
                    API.pedir("teste-gratis", {}).then(function (r) {
                        if (r.ok) { API.guardarPlano(r.dados.plano); location.reload(); }
                    });
                });
            }
        }

        function desenharPagamentos() {
            const lista = (plano.pagamentos || []).slice().reverse();
            const euros = P ? P.euros : function (v) { return v + " €"; };
            $("pag-vazio").hidden = lista.length > 0;
            $("pag-linhas").innerHTML = lista.map(function (p) {
                const reembolsado = p.estado === "reembolsado";
                return "<tr><td>" + dataCurta(p.data) + "</td>" +
                    "<td>" + escapar(p.descricao) + '<br><span class="texto-suave pequeno">' + escapar(p.ref) + "</span></td>" +
                    "<td>" + escapar(p.metodo) + "</td>" +
                    "<td>" + (p.fatura ? '<a href="fatura.html?ref=' + encodeURIComponent(p.ref) + '">🧾 ' + escapar(p.fatura) + "</a>" : "—") + "</td>" +
                    '<td><span class="etiqueta ' + (reembolsado ? "etiqueta-clara" : "etiqueta-sucesso") + '">' + (reembolsado ? "Reembolsado" : "Pago") + "</span></td>" +
                    '<td class="num">' + euros(p.valor) + "</td>" +
                    "<td>" + (p.podeReembolsar ? '<button type="button" class="link-botao" data-reembolso="' + escapar(p.ref) + '">Pedir reembolso</button>' : "") + "</td></tr>";
            }).join("");
        }

        // Reembolso (até 14 dias depois da compra): o procedimento reembolsar_pagamento faz tudo na base de dados
        $("pag-linhas").addEventListener("click", function (e) {
            const botao = e.target.closest("[data-reembolso]");
            if (!botao) return;
            if (!botao.dataset.confirmar) {
                botao.dataset.confirmar = "1";
                botao.textContent = "Clica outra vez para confirmar";
                setTimeout(function () { botao.dataset.confirmar = ""; botao.textContent = "Pedir reembolso"; }, 5000);
                return;
            }
            botao.disabled = true;
            API.pedir("reembolso", { ref: botao.dataset.reembolso }).then(function (r) {
                if (!r.ok) {
                    botao.disabled = false;
                    return mensagem($("pag-msg"), r.dados.erro || "Não foi possível.", false);
                }
                plano = r.dados.plano;
                API.guardarPlano(plano);
                desenharPagamentos();
                desenharPlano();
                mensagem($("pag-msg"), "✔ Reembolso feito. O Premium terminou e a fatura foi anulada.", true);
                desenharSeguranca();
            });
        });

        // Últimos inícios de sessão e atividade da conta (vêm da base de dados)
        const NOMES_ATIVIDADE = {
            conta_criada: "🎉", perfil: "✏️", papel: "🛡️", palavra_passe: "🔑", plano_iniciado: "⭐", plano_terminado: "⏹️",
            renovacao_cancelada: "↩️", renovacao_retomada: "↻", pagamento: "💳", renovacao: "↻", reembolso: "💸", login: "🔓", login_falhado: "⚠️"
        };
        function desenharSeguranca() {
            API.pedir("minha-atividade").then(function (r) {
                if (!r.ok) return;
                $("seg-sessoes").innerHTML = r.dados.sessoes.map(function (x) {
                    return '<li class="' + (x.sucesso ? "" : "falhou") + '"><span>' + (x.sucesso ? "🔓" : "⚠️") + " " + escapar(x.navegador || "Navegador desconhecido") +
                        (x.sucesso ? "" : ' <span class="texto-suave">· palavra-passe errada</span>') + "</span><span class=\"texto-suave\">" + dataHora(x.data) + "</span></li>";
                }).join("") || '<li class="texto-suave">Sem registos.</li>';
                $("seg-atividade").innerHTML = r.dados.atividade.map(function (x) {
                    return "<li><span>" + (NOMES_ATIVIDADE[x.tipo] || "•") + " " + escapar(x.descricao) + '</span><span class="texto-suave">' + dataHora(x.data) + "</span></li>";
                }).join("") || '<li class="texto-suave">Sem registos.</li>';
            });
        }

        desenharPerfil();
        desenharPlano();
        desenharPagamentos();
        desenharSeguranca();

        // Perfil
        $("form-perfil").addEventListener("submit", function (e) {
            e.preventDefault();
            API.pedir("perfil", { nome: $("perfil-nome").value.trim(), linguaPreferida: $("perfil-lingua").value }).then(function (r) {
                if (!r.ok) return mensagem($("perfil-msg"), r.dados.erro, false);
                u = r.dados.utilizador;
                desenharPerfil();
                desenharSeguranca();
                mensagem($("perfil-msg"), "✔ Alterações guardadas.", true);
            });
        });

        // Palavra-passe
        $("form-pp").addEventListener("submit", function (e) {
            e.preventDefault();
            API.pedir("palavra-passe", { atual: $("pp-atual").value, nova: $("pp-nova").value }).then(function (r) {
                if (!r.ok) return mensagem($("pp-msg"), r.dados.erro, false);
                $("pp-atual").value = "";
                $("pp-nova").value = "";
                mensagem($("pp-msg"), "✔ Palavra-passe alterada.", true);
                desenharSeguranca();
            });
        });

        // Apagar conta
        $("form-apagar").addEventListener("submit", function (e) {
            e.preventDefault();
            const botao = this.querySelector("button");
            if (!botao.dataset.confirmar) {
                botao.dataset.confirmar = "1";
                botao.textContent = "Clica outra vez para apagar";
                setTimeout(function () { botao.dataset.confirmar = ""; botao.textContent = "Apagar conta"; }, 5000);
                return;
            }
            API.pedir("apagar-conta", { palavra_passe: $("apagar-pp").value }).then(function (r) {
                if (!r.ok) {
                    botao.dataset.confirmar = "";
                    botao.textContent = "Apagar conta";
                    return mensagem($("apagar-msg"), r.dados.erro, false);
                }
                API.guardarPlano(null);
                API.limparProgressoLocal();
                location.href = "index.html";
            });
        });

        // Terminar sessão
        $("def-sair").addEventListener("click", function () {
            // Primeiro envia o progresso que falta; depois apaga-o deste navegador (pode ser um computador partilhado)
            API.enviarProgresso().then(function () { return API.pedir("sair", {}); }).then(function () {
                API.guardarPlano(null);
                API.limparProgressoLocal();
                location.href = "index.html";
            });
        });
    }
})();
