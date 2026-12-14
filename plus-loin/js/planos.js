/* =========================================================
   PLUS LOIN — Páginas "Planos e preços" e "Assinar o Premium"
   ---------------------------------------------------------
   1. Escolha mensal / anual e preços
   2. Teste grátis de 7 dias
   3. Códigos de desconto e de oferta
   4. Estado da conta e histórico de pagamentos
   5. Checkout (pagamento simulado) e recibo

   Com o XAMPP ligado (Apache + MySQL), tudo é guardado na
   base de dados MySQL através de js/api.js. Sem XAMPP, fica
   só no navegador.
   ========================================================= */

(function () {
    const P = window.PlusLoinPlano;
    const API = window.PlusLoinAPI;
    if (!P) return;
    const $ = function (id) { return document.getElementById(id); };
    const euros = P.euros;

    function dataCurta(iso) {
        return new Date(iso).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
    }

    function poupanca() {
        return P.PRECOS.mensal.valor * 12 - P.PRECOS.anual.valor;
    }

    function escapar(t) {
        const d = document.createElement("div");
        d.textContent = t == null ? "" : String(t);
        return d.innerHTML;
    }

    // NIF português: 9 algarismos e o último é um dígito de controlo
    function nifValido(nif) {
        if (!/^[1-35-9]\d{8}$/.test(nif)) return false;
        let soma = 0;
        for (let i = 0; i < 8; i++) soma += Number(nif[i]) * (9 - i);
        const controlo = 11 - soma % 11;
        return Number(nif[8]) === (controlo >= 10 ? 0 : controlo);
    }

    // Leva para a página de entrar e volta aqui depois
    function pedirSessao() {
        location.href = "entrar.html?voltar=" + encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash);
    }

    // Botão que pede um segundo clique para confirmar (sem janelas do navegador)
    function ligarConfirmacao(botao, acao) {
        if (!botao) return;
        const texto = botao.textContent;
        let armado = false;
        botao.addEventListener("click", function () {
            if (!armado) {
                armado = true;
                botao.textContent = "Clica outra vez para confirmar";
                setTimeout(function () { armado = false; botao.textContent = texto; }, 4000);
                return;
            }
            acao();
        });
    }

    (API ? API.pronto : Promise.resolve({ servidor: false })).then(function (estado) {
        const SERVIDOR = estado.servidor;
        const UTILIZADOR = estado.utilizador;

        // Faz uma ação na base de dados (servidor) ou no navegador (sem servidor)
        function acao(caminho, dados, local, depois, msg) {
            if (!SERVIDOR) { local(); depois(); return; }
            if (!UTILIZADOR) { pedirSessao(); return; }
            API.pedir(caminho, dados).then(function (r) {
                if (!r.ok) {
                    if (msg) { msg.textContent = r.dados.erro || "Não foi possível."; msg.className = "codigo-mensagem erro"; }
                    return;
                }
                API.guardarPlano(r.dados.plano);
                depois(r.dados);
            });
        }


        /* ---------- 1. Mensal / anual ---------- */
        const botoesCiclo = document.querySelectorAll(".ciclo-botao");
        function escolherCiclo(ciclo) {
            botoesCiclo.forEach(function (b) {
                const ativo = b.dataset.ciclo === ciclo;
                b.classList.toggle("ativo", ativo);
                b.setAttribute("aria-pressed", ativo ? "true" : "false");
            });
            const preco = P.PRECOS[ciclo];
            $("preco-valor").textContent = euros(preco.valor);
            $("preco-periodo").textContent = "por " + preco.periodo;
            $("preco-equivalente").textContent = ciclo === "anual"
                ? "Equivale a " + euros(preco.valor / 12) + " por mês · poupas " + euros(poupanca())
                : "Ou " + euros(P.PRECOS.anual.valor) + " por ano no plano anual";
            $("botao-assinar").href = "checkout.html?plano=" + ciclo;
        }
        botoesCiclo.forEach(function (b) {
            b.addEventListener("click", function () { escolherCiclo(b.dataset.ciclo); });
        });
        if (botoesCiclo.length) escolherCiclo("anual");


        /* ---------- 2. Teste grátis ---------- */
        const botaoTeste = $("botao-teste");
        if (botaoTeste) {
            if (!P.podeTestar()) {
                botaoTeste.disabled = true;
                botaoTeste.textContent = "Já usaste o teste grátis";
            }
            botaoTeste.addEventListener("click", function () {
                if (!P.podeTestar()) return;
                acao("teste-gratis", {}, function () { P.ativar({ tipo: "teste", dias: 7 }); }, function () {
                    location.hash = "conta";
                    location.reload();
                });
            });
        }


        /* ---------- 3. Códigos ---------- */
        function lerCodigo(texto) {
            const codigo = texto.trim().toUpperCase();
            return { codigo: codigo, dados: P.CODIGOS[codigo] || null };
        }

        const formCodigo = $("codigo-form");
        if (formCodigo) {
            formCodigo.addEventListener("submit", function (evento) {
                evento.preventDefault();
                const r = lerCodigo($("codigo-campo").value);
                const msg = $("codigo-mensagem");
                msg.className = "codigo-mensagem";
                const conta = P.info();
                if (!r.codigo) return;
                if (!r.dados) {
                    msg.textContent = "Código inválido. Confirma se o escreveste bem.";
                    msg.classList.add("erro");
                } else if (conta && (conta.codigosUsados || []).indexOf(r.codigo) !== -1) {
                    msg.textContent = "Já usaste este código.";
                    msg.classList.add("erro");
                } else if (r.dados.tipo === "oferta") {
                    if (P.premium()) {
                        msg.textContent = "A tua conta já é Premium. Guarda o código para mais tarde.";
                        msg.classList.add("erro");
                        return;
                    }
                    acao("codigo", { codigo: r.codigo }, function () {
                        P.ativar({ tipo: "oferta", dias: r.dados.dias, codigo: r.codigo });
                    }, function () {
                        location.hash = "conta";
                        location.reload();
                    }, msg);
                } else {
                    msg.innerHTML = "✔ " + r.dados.texto + ". <a href=\"checkout.html?plano=anual&codigo=" + r.codigo + "\">Usar no pagamento →</a>";
                    msg.classList.add("certo");
                }
            });
        }


        /* ---------- 4. Estado da conta ---------- */
        function desenharConta() {
            const caixa = $("conta-estado");
            if (!caixa) return;
            const conta = P.info();
            const aviso = SERVIDOR
                ? (UTILIZADOR
                    ? '<p class="conta-sessao">👤 Sessão iniciada como <strong>' + escapar(UTILIZADOR.nome) + '</strong> · <a href="conta.html">Definições da conta</a></p>'
                    : '<p class="conta-sessao">👤 <a href="entrar.html?voltar=planos.html%23conta">Entra ou cria uma conta</a> para o teu plano ficar guardado na base de dados.</p>')
                : "";
            if (P.premium()) {
                const renova = conta.servidor ? conta.renovarServidor : conta.renovar;
                const nomes = { pago: P.PRECOS[conta.ciclo] ? P.PRECOS[conta.ciclo].nome : "Premium", teste: "Teste grátis de 7 dias", oferta: "Premium oferecido" };
                const fim = renova
                    ? "Renova automaticamente a <strong>" + dataCurta(conta.ate) + "</strong> (" + euros(P.PRECOS[conta.ciclo].valor) + ")."
                    : "Termina a <strong>" + dataCurta(conta.ate) + "</strong>. Depois voltas ao plano gratuito, sem perderes o progresso.";
                caixa.innerHTML = aviso +
                    '<span class="etiqueta etiqueta-premium">⭐ Premium</span>' +
                    '<h3>' + nomes[conta.tipo] + '</h3>' +
                    '<p>Ativo desde ' + dataCurta(conta.desde) + (conta.metodo ? ' · pago com ' + escapar(conta.metodo) : '') + '.</p>' +
                    '<p>' + fim + '</p>' +
                    '<div class="grupo-botoes">' +
                        (conta.tipo === "pago"
                            ? '<button type="button" class="botao botao-contorno botao-pequeno" id="conta-renovacao">' + (renova ? "Cancelar a renovação" : "Retomar a renovação") + '</button>'
                            : '<a class="botao botao-primario botao-pequeno" href="checkout.html?plano=anual">Assinar para continuar</a>') +
                        '<button type="button" class="botao botao-contorno botao-pequeno" id="conta-terminar">Voltar já ao gratuito (demo)</button>' +
                    '</div>';
                const renov = $("conta-renovacao");
                if (renov) renov.addEventListener("click", function () {
                    acao("renovacao", { renovar: !renova }, function () { P.cancelarRenovacao(renova); }, desenharConta);
                });
                ligarConfirmacao($("conta-terminar"), function () {
                    acao("terminar", {}, P.terminar, function () { location.reload(); });
                });
            } else {
                const linha = function (chave, rotulo) {
                    const lim = P.LIMITES[chave];
                    const u = Math.min(P.usados(chave), lim.max);
                    return '<li><span>' + rotulo + '</span><span class="uso-barra"><span style="width:' + Math.round(u / lim.max * 100) + '%"></span></span><strong>' + u + '/' + lim.max + '</strong></li>';
                };
                const terminou = conta && conta.ate && conta.tipo && conta.tipo !== "nenhum";
                caixa.innerHTML = aviso +
                    '<span class="etiqueta etiqueta-clara">Gratuito</span>' +
                    '<h3>Estás no plano gratuito</h3>' +
                    (terminou ? '<p class="texto-suave">O teu Premium terminou a ' + dataCurta(conta.ate) + '.</p>' : '') +
                    '<ul class="uso-lista">' +
                        linha("exercicios", "Exercícios hoje") +
                        linha("oral", "Pronúncia e ditado hoje") +
                        linha("simulador", "Simulador esta semana") +
                    '</ul>' +
                    '<p class="texto-suave pequeno">Os limites diários voltam a zero à meia-noite.</p>' +
                    '<a class="botao botao-primario botao-pequeno" href="checkout.html?plano=anual">⭐ Passar a Premium</a>';
            }
            desenharHistorico(P.info());
        }

        function desenharHistorico(conta) {
            const caixa = $("historico");
            if (!caixa) return;
            const lista = (conta && conta.pagamentos) || [];
            caixa.hidden = !lista.length;
            $("historico-linhas").innerHTML = lista.slice().reverse().map(function (p) {
                return "<tr><td>" + new Date(p.data).toLocaleDateString("pt-PT") + "</td><td>" + escapar(p.descricao) + "</td><td>" + escapar(p.ref) + "</td><td>" + euros(p.valor) + "</td></tr>";
            }).join("");
        }

        desenharConta();


        /* ---------- 5. Checkout ---------- */
        const form = $("checkout-form");
        if (!form) return;

        const parametros = new URLSearchParams(location.search);
        let desconto = null; // { codigo, pct, texto }
        const resumo = document.querySelector(".checkout-resumo");

        if (P.premium() && P.info().tipo === "pago") {
            form.hidden = true;
            resumo.hidden = true;
            $("checkout-ja").hidden = false;
            return;
        }

        // Com servidor, é preciso ter conta para pagar (o pagamento fica na base de dados)
        if (SERVIDOR && !UTILIZADOR) {
            form.hidden = true;
            resumo.hidden = true;
            $("checkout-sessao").hidden = false;
            $("checkout-sessao-link").href = "entrar.html?voltar=" + encodeURIComponent("checkout.html" + location.search);
            $("checkout-sessao-registar").href = "entrar.html?modo=registar&voltar=" + encodeURIComponent("checkout.html" + location.search);
            return;
        }

        const plano = parametros.get("plano") === "mensal" ? "mensal" : "anual";
        form.querySelector('input[name="plano"][value="' + plano + '"]').checked = true;

        if (UTILIZADOR) {
            $("ck-nome").value = UTILIZADOR.nome;
            $("ck-email").value = UTILIZADOR.email;
            $("ck-nome").readOnly = true;
            $("ck-email").readOnly = true;
            $("ck-dados-nota").textContent = "Dados da tua conta. O pagamento fica guardado na base de dados.";
        } else {
            const conta = P.info();
            if (conta) {
                $("ck-nome").value = conta.nome || "";
                $("ck-email").value = conta.email || "";
            }
        }

        function cicloEscolhido() {
            return form.querySelector('input[name="plano"]:checked').value;
        }

        function calcular() {
            const ciclo = cicloEscolhido();
            const preco = P.PRECOS[ciclo].valor;
            const valorDesconto = desconto ? Math.round(preco * desconto.pct) / 100 : 0;
            const total = Math.round((preco - valorDesconto) * 100) / 100;
            return { ciclo: ciclo, preco: preco, desconto: valorDesconto, total: total };
        }

        function desenharResumo() {
            const c = calcular();
            $("resumo-plano").textContent = P.PRECOS[c.ciclo].nome;
            $("resumo-preco").textContent = euros(c.preco);
            $("resumo-desconto-linha").hidden = !desconto;
            if (desconto) {
                $("resumo-desconto-nome").textContent = "Desconto " + desconto.codigo + " (" + desconto.pct + "%)";
                $("resumo-desconto").textContent = "−" + euros(c.desconto);
            }
            $("resumo-total").textContent = euros(c.total);
            $("resumo-iva").textContent = "Inclui IVA (23%): " + euros(c.total - c.total / 1.23);
            $("resumo-renova").textContent = "Renova a " + dataCurta(P.somarMeses(new Date(), P.PRECOS[c.ciclo].meses)) +
                " por " + euros(P.PRECOS[c.ciclo].valor) + ". Cancelas quando quiseres.";
        }

        form.querySelectorAll('input[name="plano"]').forEach(function (r) { r.addEventListener("change", desenharResumo); });

        const INFO_METODO = {
            "MB WAY": "Num site real, receberias um pedido de pagamento na app MB WAY para aprovares.",
            "Cartão": "Num site real, serias levado para a página segura do processador de pagamentos (ex.: Stripe). O Plus Loin nunca vê os dados do cartão.",
            "Multibanco": "Num site real, receberias uma entidade e referência para pagar no multibanco ou no homebanking.",
            "PayPal": "Num site real, serias levado para o PayPal para iniciares sessão e confirmares."
        };
        function desenharMetodo() {
            $("metodo-info").textContent = INFO_METODO[form.querySelector('input[name="metodo"]:checked').value];
        }
        form.querySelectorAll('input[name="metodo"]').forEach(function (r) { r.addEventListener("change", desenharMetodo); });

        function aplicarCodigo(texto, silencioso) {
            const r = lerCodigo(texto);
            const msg = $("ck-codigo-mensagem");
            msg.className = "codigo-mensagem";
            if (!r.codigo) return;
            if (r.dados && r.dados.tipo === "desconto") {
                desconto = { codigo: r.codigo, pct: r.dados.pct, texto: r.dados.texto };
                msg.textContent = "✔ " + r.dados.texto + " aplicado.";
                msg.classList.add("certo");
                $("ck-codigo").value = r.codigo;
            } else if (!silencioso) {
                desconto = null;
                msg.textContent = r.dados ? "Este código é de oferta: usa-o na página dos planos." : "Código inválido.";
                msg.classList.add("erro");
            }
            desenharResumo();
        }
        $("ck-codigo-form").addEventListener("submit", function (evento) {
            evento.preventDefault();
            aplicarCodigo($("ck-codigo").value);
        });
        if (parametros.get("codigo")) aplicarCodigo(parametros.get("codigo"), true);

        form.addEventListener("submit", function (evento) {
            evento.preventDefault();
            const erro = $("checkout-erro");
            const nome = $("ck-nome").value.trim();
            const email = $("ck-email").value.trim();
            let problema = "";
            if (!nome) problema = "Escreve o teu nome.";
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problema = "Escreve um email válido.";
            else if ($("ck-nif") && $("ck-nif").value.trim() && !nifValido($("ck-nif").value.trim())) problema = "O NIF não é válido (tem de ter 9 algarismos).";
            else if (!$("ck-termos").checked) problema = "Tens de aceitar a renovação automática para continuar.";
            erro.textContent = problema;
            erro.hidden = !problema;
            if (problema) return;

            const botao = $("checkout-pagar");
            botao.disabled = true;
            botao.textContent = "A processar o pagamento…";
            const c = calcular();
            const metodo = form.querySelector('input[name="metodo"]:checked').value;

            if (SERVIDOR) {
                // O servidor calcula o preço (não confia no navegador) e guarda o pagamento na base de dados
                API.pedir("checkout", { ciclo: c.ciclo, metodo: metodo, codigo: desconto ? desconto.codigo : null, nif: $("ck-nif") ? $("ck-nif").value.trim() : "" }).then(function (r) {
                    if (!r.ok) {
                        erro.textContent = r.dados.erro || "Não foi possível concluir o pagamento.";
                        erro.hidden = false;
                        botao.disabled = false;
                        botao.textContent = "Confirmar subscrição (simulação)";
                        return;
                    }
                    API.guardarPlano(r.dados.plano);
                    const pg = r.dados.pagamento;
                    mostrarRecibo({ nome: nome, email: email, ate: r.dados.plano.ate },
                        { ref: pg.ref, data: pg.data }, { ciclo: c.ciclo, desconto: pg.desconto, total: pg.valor }, metodo, true);
                });
                return;
            }

            setTimeout(function () {
                const pagamento = {
                    data: new Date().toISOString(),
                    valor: c.total,
                    descricao: P.PRECOS[c.ciclo].nome + (desconto ? " (código " + desconto.codigo + ")" : ""),
                    ref: P.referencia()
                };
                const conta = P.ativar({
                    tipo: "pago", ciclo: c.ciclo, nome: nome, email: email, metodo: metodo,
                    pagamento: pagamento, codigo: desconto ? desconto.codigo : null
                });
                mostrarRecibo(conta, pagamento, c, metodo, false);
            }, 1500);
        });

        function mostrarRecibo(conta, pagamento, c, metodo, naBase) {
            form.hidden = true;
            resumo.hidden = true;
            document.querySelectorAll(".aviso-demo").forEach(function (a) { a.hidden = true; });
            $("recibo").innerHTML =
                '<h3>Recibo <span class="recibo-demo">Demonstração · sem valor fiscal</span></h3>' +
                '<dl>' +
                    '<div><dt>Referência</dt><dd>' + escapar(pagamento.ref) + '</dd></div>' +
                    '<div><dt>Data</dt><dd>' + dataCurta(pagamento.data) + '</dd></div>' +
                    '<div><dt>Cliente</dt><dd>' + escapar(conta.nome) + '<br><span class="texto-suave">' + escapar(conta.email) + '</span></dd></div>' +
                    '<div><dt>Plano</dt><dd>' + P.PRECOS[c.ciclo].nome + '</dd></div>' +
                    '<div><dt>Forma de pagamento</dt><dd>' + escapar(metodo) + '</dd></div>' +
                    (c.desconto ? '<div><dt>Desconto</dt><dd>−' + euros(c.desconto) + '</dd></div>' : '') +
                    '<div><dt>IVA incluído (23%)</dt><dd>' + euros(c.total - c.total / 1.23) + '</dd></div>' +
                    '<div class="recibo-total"><dt>Total</dt><dd>' + euros(c.total) + '</dd></div>' +
                    '<div><dt>Próxima renovação</dt><dd>' + dataCurta(conta.ate) + '</dd></div>' +
                '</dl>' +
                (naBase ? '<p class="texto-suave pequeno">✔ Pagamento guardado na base de dados. <a href="fatura.html?ref=' + encodeURIComponent(pagamento.ref) + '">🧾 Ver a fatura</a></p>' : '');
            const sucesso = $("checkout-sucesso");
            sucesso.hidden = false;
            sucesso.focus();
            window.scrollTo({ top: 0, behavior: "smooth" });
            const botaoCab = document.querySelector("[data-plano-botao]");
            if (botaoCab) { botaoCab.innerHTML = '⭐ <span class="botao-premium-texto">Premium ativo</span>'; botaoCab.classList.add("ativo"); }
        }

        $("recibo-imprimir").addEventListener("click", function () {
            document.body.classList.add("a-imprimir-recibo");
            window.print();
            setTimeout(function () { document.body.classList.remove("a-imprimir-recibo"); }, 500);
        });

        desenharMetodo();
        desenharResumo();
    });
})();
