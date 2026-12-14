/* =========================================================
   PLUS LOIN — Modo escuro
   Este ficheiro é carregado no <head> (sem "defer") para
   aplicar o tema antes de a página aparecer, evitando que
   pisque em branco.
   ========================================================= */
(function () {
    try {
        var guardado = localStorage.getItem("plusloin-tema");
        var prefereEscuro = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        if (guardado === "escuro" || (!guardado && prefereEscuro)) {
            document.documentElement.setAttribute("data-tema", "escuro");
        }
    } catch (erro) {
        // Sem armazenamento: fica o tema claro
    }
})();
