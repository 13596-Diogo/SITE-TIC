/* =========================================================
   PLUS LOIN — Fatura (fatura.html?ref=PL-2026-000010)
   ---------------------------------------------------------
   Vai buscar a fatura à base de dados (api/index.php/fatura)
   e mostra-a pronta a imprimir ou guardar em PDF.
   É um documento de DEMONSTRAÇÃO: não tem validade fiscal.
   ========================================================= */

(function () {
    const API = window.PlusLoinAPI;
    if (!API) return;
    const $ = function (id) { return document.getElementById(id); };

    function euros(v) {
        return (v || 0).toFixed(2).replace(".", ",") + " €";
    }

    function escapar(t) {
        const d = document.createElement("div");
        d.textContent = t == null ? "" : String(t);
        return d.innerHTML;
    }

    function data(iso) {
        return new Date(iso).toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" });
    }

    function mostrar(f) {
        const anulada = f.estado === "anulada";
        const precoSemIva = f.base + (f.desconto ? f.desconto / 1.23 : 0);
        $("fatura").className = "fatura" + (anulada ? " fatura-anulada" : "");
        $("fatura").innerHTML =
            '<div class="fatura-marca">Demonstração · sem validade fiscal</div>' +
            (anulada ? '<div class="fatura-carimbo">ANULADA</div>' : "") +
            '<header class="fatura-topo">' +
                '<div><span class="logo-marca">PL</span> <strong class="fatura-empresa">Plus Loin</strong>' +
                    '<p class="texto-suave pequeno">Projeto escolar de Diogo Miranda · Escola Cidadela<br>Aprender línguas do B1 ao C2</p></div>' +
                '<div class="fatura-numero"><span>Fatura</span><strong>' + escapar(f.numero) + "</strong>" +
                    '<span class="texto-suave pequeno">Data: ' + data(f.data) + "</span></div>" +
            "</header>" +
            '<section class="fatura-cliente"><h2>Cliente</h2>' +
                "<p><strong>" + escapar(f.cliente) + "</strong><br>" + escapar(f.email) + "<br>NIF: " + escapar(f.nif || "Consumidor final") + "</p></section>" +
            '<table class="fatura-linhas"><thead><tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Preço s/ IVA</th><th class="num">IVA</th><th class="num">Total</th></tr></thead><tbody>' +
                "<tr><td>" + escapar(f.descricao) + '<br><span class="texto-suave pequeno">Pagamento ' + escapar(f.referencia) + " · " + escapar(f.metodo) + "</span></td>" +
                    '<td class="num">1</td><td class="num">' + euros(precoSemIva) + '</td><td class="num">23%</td><td class="num">' + euros(f.total + (f.desconto || 0)) + "</td></tr>" +
                (f.desconto ? '<tr><td>Desconto' + (f.codigo ? " (código " + escapar(f.codigo) + ")" : "") + '</td><td class="num">1</td><td class="num">−' + euros(f.desconto / 1.23) + '</td><td class="num">23%</td><td class="num">−' + euros(f.desconto) + "</td></tr>" : "") +
            "</tbody></table>" +
            '<dl class="fatura-totais">' +
                "<div><dt>Total sem IVA</dt><dd>" + euros(f.base) + "</dd></div>" +
                "<div><dt>IVA (23%)</dt><dd>" + euros(f.iva) + "</dd></div>" +
                '<div class="fatura-total"><dt>Total</dt><dd>' + euros(f.total) + "</dd></div>" +
            "</dl>" +
            (anulada ? '<p class="fatura-nota">Esta fatura foi anulada porque o pagamento foi reembolsado' + (f.reembolsadoEm ? " a " + data(f.reembolsadoEm) : "") + ".</p>" : "") +
            '<p class="fatura-nota texto-suave pequeno">Documento gerado automaticamente pela base de dados (trigger <code>trg_pagamentos_ai</code>). ' +
                "Trabalho escolar: os pagamentos são simulados e este documento não tem validade fiscal.</p>";
        $("fatura").hidden = false;
        $("fatura-acoes").hidden = false;
        document.title = "Fatura " + f.numero + " | Plus Loin";
    }

    API.pronto.then(function (estado) {
        if (!estado.servidor) {
            $("sem-servidor").hidden = false;
            if (estado.motivo) $("sem-servidor-motivo").textContent = "⚠️ " + estado.motivo;
            return;
        }
        if (!estado.utilizador) {
            location.replace("entrar.html?voltar=" + encodeURIComponent("fatura.html" + location.search));
            return;
        }
        const ref = new URLSearchParams(location.search).get("ref") || "";
        API.pedir("fatura?ref=" + encodeURIComponent(ref)).then(function (r) {
            if (!r.ok) {
                $("fatura-erro").hidden = false;
                if (r.dados.erro) $("fatura-erro-texto").textContent = r.dados.erro;
                return;
            }
            if (estado.utilizador.papel === "admin") $("fatura-acoes").querySelector("a").href = "admin.html#pagamentos";
            mostrar(r.dados);
        });
    });

    $("fatura-imprimir").addEventListener("click", function () {
        document.body.classList.add("a-imprimir-fatura");
        window.print();
        setTimeout(function () { document.body.classList.remove("a-imprimir-fatura"); }, 500);
    });
})();
