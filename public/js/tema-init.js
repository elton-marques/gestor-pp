/**
 * Inicialização síncrona do tema antes da primeira pintura para evitar flash (FOUC).
 * Padrão corporativo claro, com suporte a escuro e automático.
 */
(function initTema() {
  var preferencia = "claro";
  try {
    var salvo = window.localStorage.getItem("escala-gestor-pp:tema");
    if (salvo === "escuro" || salvo === "claro" || salvo === "sistema") {
      preferencia = salvo;
    }
  } catch (e) {
    preferencia = "claro";
  }

  var efetivo = preferencia;
  if (preferencia === "sistema") {
    var prefereEscuro =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    efetivo = prefereEscuro ? "escuro" : "claro";
  }

  document.documentElement.setAttribute("data-tema", efetivo);
  var metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", efetivo === "escuro" ? "#0f172a" : "#f4f6fa");
  }
})();
