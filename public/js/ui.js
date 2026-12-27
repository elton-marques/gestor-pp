/**
 * Utilitários compartilhados de interface, formatação de datas e rótulos do Escala Builder.
 */

export const REGEX_DATA_ISO_SIMPLES = /^\d{4}-\d{2}-\d{2}$/;

export const NOMES_MESES = Object.freeze([
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
]);

export const NOMES_MESES_CURTOS = Object.freeze([
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
]);

export const NOMES_DIAS_SEMANA_CURTOS = Object.freeze([
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
  "Dom",
]);

export const NOMES_DIAS_SEMANA = Object.freeze([
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
  "domingo",
]);

export const ROTULOS_SITUACAO = Object.freeze({
  trabalho: "Trabalha",
  folga: "Folga",
  ferias: "Férias",
  afastamento: "Afastamento",
  sem_escala: "Escala não confirmada",
});

export const ROTULOS_EXCECAO = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
  trabalho_extra: "Trabalho extra",
  ferias: "Férias",
  atestado: "Atestado",
  afastamento: "Afastamento",
});

export const ROTULOS_TURNO = Object.freeze({
  abertura: "Abertura",
  intermedio: "Intermediário",
  fechamento: "Fechamento",
  "": "Não selecionado",
});

export const CARGOS_PP = Object.freeze([
  { id: "auxiliar_1", nome: "Prevenção Nível 1", curto: "Prevenção Nível 1", perfil: "operacao" },
  { id: "auxiliar_2", nome: "Prevenção Nível 2", curto: "Prevenção Nível 2", perfil: "operacao" },
  { id: "encarregado", nome: "Encarregado", curto: "Encarregado", perfil: "gestao" },
  { id: "supervisor", nome: "Supervisor", curto: "Supervisor", perfil: "gestao" },
  { id: "gerente", nome: "Gerente", curto: "Gerente", perfil: "gestao" },
]);

export const CARGOS_VALIDOS = Object.freeze(CARGOS_PP.map((c) => c.id));
export const CARGOS_GESTAO = Object.freeze(["encarregado", "supervisor", "gerente"]);
export const CARGOS_OPERACAO = Object.freeze(["auxiliar_1", "auxiliar_2"]);

export function ehCargoGestao(cargoId) {
  return CARGOS_GESTAO.includes(cargoId);
}

export function ehColaboradorGestao(colab, grupo = null) {
  if (colab && colab.cargo) {
    return ehCargoGestao(colab.cargo);
  }
  return Boolean(grupo && grupo.perfil === "gestao");
}

export function obterClasseCargo(cargoId) {
  switch (cargoId) {
    case "auxiliar_1":
      return "pill-cargo pill-cargo-n1";
    case "auxiliar_2":
      return "pill-cargo pill-cargo-n2";
    case "encarregado":
      return "pill-cargo pill-cargo-encarregado";
    case "supervisor":
      return "pill-cargo pill-cargo-supervisor";
    case "gerente":
      return "pill-cargo pill-cargo-gerente";
    default:
      return "pill-cargo";
  }
}

export function obterClassePosto(posto) {
  const bruto = typeof posto === "string" ? posto.trim() : "";
  if (!bruto) return "pill-posto";

  const norm = bruto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (norm === "cftv") return "pill-posto pill-posto-cftv";

  const matchP = norm.match(/^p\s*(\d+)$/);
  if (matchP) {
    const num = Number(matchP[1]);
    if (num >= 1 && num <= 8) return `pill-posto pill-posto-p${num}`;
  }

  if (norm.includes("movel")) {
    if (norm.includes("geral")) return "pill-posto pill-posto-movel-geral";
    if (norm.includes("construcao") && !norm.includes("nao")) {
      return "pill-posto pill-posto-movel-construcao";
    }
    if (norm.includes("nao") && norm.includes("construcao")) {
      return "pill-posto pill-posto-movel-nao-construcao";
    }
    if (norm.includes("cine")) return "pill-posto pill-posto-movel-cinefoto";
    return "pill-posto pill-posto-movel-geral";
  }

  if ((norm.includes("self") && norm.includes("checkout")) || norm === "selfcheckout") {
    return "pill-posto pill-posto-self-checkout";
  }

  if (norm === "gestao") return "pill-posto pill-posto-gestao";

  return "pill-posto";
}

export function obterRotuloCargo(cargoId, { curto = false } = {}) {
  const encontrado = CARGOS_PP.find((c) => c.id === cargoId);
  if (!encontrado) return "";
  return curto ? encontrado.curto : encontrado.nome;
}

const PREPOSICOES_NOME = new Set(["da", "de", "do", "das", "dos", "e"]);

/**
 * Reduz o nome completo para o primeiro e segundo nome (preservando preposição
 * intermediária como "da"/"de", ex.: "João da Silva Oliveira" -> "João da Silva").
 */
export function encurtarNomeColaborador(nome) {
  const partes = String(nome || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (partes.length <= 2) return partes.join(" ");
  if (PREPOSICOES_NOME.has(partes[1].toLowerCase()) && partes.length >= 3) {
    return `${partes[0]} ${partes[1]} ${partes[2]}`;
  }
  return `${partes[0]} ${partes[1]}`;
}

export function criarEl(tag, opcoes = {}, filhos = []) {
  const el = document.createElement(tag);
  if (opcoes.className) el.className = opcoes.className;
  if (opcoes.text !== undefined) el.textContent = opcoes.text;
  if (opcoes.attrs) {
    for (const [chave, valor] of Object.entries(opcoes.attrs)) {
      if (valor !== undefined && valor !== null) {
        el.setAttribute(chave, String(valor));
      }
    }
  }
  for (const filho of filhos) {
    if (filho !== null && filho !== undefined) {
      el.append(filho);
    }
  }
  return el;
}

function criarSvgIcone(viewBox, paths, className) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  for (const item of paths) {
    const el = document.createElementNS(svgNS, item.tag || "path");
    for (const [k, v] of Object.entries(item.attrs || {})) {
      el.setAttribute(k, String(v));
    }
    svg.append(el);
  }
  return svg;
}

/**
 * Envolve um <select> com estrutura visual corporativa e seta SVG própria (100% CSP).
 */
export function criarSelectEstilizado(selectEl, { compacto = false, className = "" } = {}) {
  selectEl.classList.add("campo-select-custom");
  if (compacto) selectEl.classList.add("compacto");

  const iconeSeta = criarSvgIcone(
    "0 0 20 20",
    [{ tag: "path", attrs: { d: "M6 8l4 4 4-4" } }],
    "select-chevron-svg",
  );

  const classes = ["select-wrap"];
  if (compacto) classes.push("compacto");
  if (className) classes.push(className);

  return criarEl("div", { className: classes.join(" ") }, [selectEl, iconeSeta]);
}

/**
 * Cria um seletor de data estilizado com ícone de calendário, disparando o picker nativo
 * sem expor o visual padrão do navegador.
 */
export function criarSeletorDataEstilizado({
  id,
  value = "",
  min = null,
  ariaLabel,
  placeholder = "Selecionar data",
  larguraTotal = false,
  disabled = false,
  onChange,
}) {
  const input = criarEl("input", {
    className: "data-pilula-input",
    attrs: {
      id,
      type: "date",
      value,
      min: min || undefined,
      disabled: disabled ? "" : undefined,
      "aria-label": ariaLabel || "Escolher data",
    },
  });

  const textoData = criarEl("span", {
    className: value ? "data-pilula-texto" : "data-pilula-texto vazio",
    text: value ? formatarDataBR(value) : placeholder,
  });

  const iconeCal = criarSvgIcone(
    "0 0 20 20",
    [
      { tag: "rect", attrs: { x: "3", y: "4", width: "14", height: "13", rx: "2" } },
      { tag: "path", attrs: { d: "M6.5 2.5v3M13.5 2.5v3M3 8h14" } },
    ],
    "data-pilula-icone",
  );

  const iconeSeta = criarSvgIcone(
    "0 0 20 20",
    [{ tag: "path", attrs: { d: "M6 8l4 4 4-4" } }],
    "data-pilula-seta",
  );

  input.addEventListener("change", () => {
    if (input.value) {
      textoData.textContent = formatarDataBR(input.value);
      textoData.classList.remove("vazio");
    } else {
      textoData.textContent = placeholder;
      textoData.classList.add("vazio");
    }
    if (typeof onChange === "function") onChange(input.value);
  });

  const classes = ["data-pilula-wrap"];
  if (larguraTotal) classes.push("bloco");
  if (disabled) classes.push("desabilitado");

  const wrap = criarEl("div", { className: classes.join(" ") }, [
    iconeCal,
    textoData,
    iconeSeta,
    input,
  ]);

  wrap.addEventListener("click", (evento) => {
    if (disabled) return;
    if (evento.target !== input && typeof input.showPicker === "function") {
      try {
        input.showPicker();
      } catch {
        input.focus();
      }
    }
  });

  return { wrap, input };
}

/**
 * Cria um seletor de mês (AAAA-MM) estilizado com ícone de calendário.
 */
export function criarSeletorMesEstilizado({
  id,
  value = "",
  ariaLabel,
  disabled = false,
  onChange,
}) {
  const formatarMes = (mesISO) => {
    if (!mesISO || !mesISO.includes("-")) return "Selecionar mês";
    const [ano, mes] = mesISO.split("-");
    const nome = NOMES_MESES[Number(mes) - 1] || mes;
    return `${nome} de ${ano}`;
  };

  const input = criarEl("input", {
    className: "data-pilula-input",
    attrs: {
      id,
      type: "month",
      value,
      disabled: disabled ? "" : undefined,
      "aria-label": ariaLabel || "Escolher mês",
    },
  });

  const textoMes = criarEl("span", {
    className: value ? "data-pilula-texto" : "data-pilula-texto vazio",
    text: formatarMes(value),
  });

  const iconeCal = criarSvgIcone(
    "0 0 20 20",
    [
      { tag: "rect", attrs: { x: "3", y: "4", width: "14", height: "13", rx: "2" } },
      { tag: "path", attrs: { d: "M6.5 2.5v3M13.5 2.5v3M3 8h14" } },
    ],
    "data-pilula-icone",
  );

  const iconeSeta = criarSvgIcone(
    "0 0 20 20",
    [{ tag: "path", attrs: { d: "M6 8l4 4 4-4" } }],
    "data-pilula-seta",
  );

  input.addEventListener("change", () => {
    textoMes.textContent = formatarMes(input.value);
    textoMes.classList.toggle("vazio", !input.value);
    if (typeof onChange === "function") onChange(input.value);
  });

  const wrap = criarEl(
    "div",
    { className: disabled ? "data-pilula-wrap bloco desabilitado" : "data-pilula-wrap bloco" },
    [iconeCal, textoMes, iconeSeta, input],
  );

  wrap.addEventListener("click", (evento) => {
    if (disabled) return;
    if (evento.target !== input && typeof input.showPicker === "function") {
      try {
        input.showPicker();
      } catch {
        input.focus();
      }
    }
  });

  return { wrap, input };
}

export function capitalizarPrimeira(texto) {
  if (!texto) return "";
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Dia da semana ISO (1=segunda .. 7=domingo) sem depender de import circular com motor.js.
 */
function diaSemanaISO(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Formata AAAA-MM-DD para DD/MM/AAAA.
 */
export function formatarDataBR(dataISO) {
  const [ano, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}/${ano}`;
}

/**
 * Formata AAAA-MM-DD para DD/MM.
 */
export function formatarDiaMes(dataISO) {
  const [, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}`;
}

/**
 * Formata AAAA-MM-DD por extenso em português (ex.: "sexta-feira, 25 de dezembro de 2026").
 */
export function formatarDataExtenso(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const diaSemana = NOMES_DIAS_SEMANA[diaSemanaISO(dataISO) - 1];
  return `${diaSemana}, ${dia} de ${NOMES_MESES[mes - 1].toLowerCase()} de ${ano}`;
}

/**
 * Formata data de forma natural em português (sem "De" maiúsculo e omitindo o ano quando igual à referência).
 */
export function formatarDataAmigavel(dataISO, anoReferencia = null) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const diaSemana = capitalizarPrimeira(NOMES_DIAS_SEMANA[diaSemanaISO(dataISO) - 1]);
  const mesNome = NOMES_MESES[mes - 1].toLowerCase();
  if (anoReferencia !== null && ano === anoReferencia) {
    return `${diaSemana}, ${dia} de ${mesNome}`;
  }
  return `${diaSemana}, ${dia} de ${mesNome} de ${ano}`;
}

/**
 * Copia texto puro diretamente para a área de transferência (ideal para envio no WhatsApp).
 */
export async function copiarTextoParaAreaTransferencia(texto) {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(texto);
      return { ok: true, metodo: "clipboard" };
    }
    return { ok: false, metodo: "indisponivel", texto };
  } catch {
    return { ok: false, metodo: "erro", texto };
  }
}

/**
 * Compartilha conteúdo via Web Share API ou copia para a área de transferência como fallback.
 */
export async function compartilharOuCopiar({ title, text, url }) {
  const dadosShare = {};
  if (title) dadosShare.title = title;
  if (text) dadosShare.text = text;
  if (url) dadosShare.url = url;

  const textoFallback = [text, url].filter(Boolean).join("\n");

  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share(dadosShare);
      return { ok: true, metodo: "share", cancelado: false };
    }
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(textoFallback);
      return { ok: true, metodo: "clipboard", cancelado: false };
    }
    return { ok: false, metodo: "indisponivel", cancelado: false, texto: textoFallback };
  } catch (erro) {
    if (erro && erro.name === "AbortError") {
      return { ok: false, metodo: "share", cancelado: true };
    }
    return { ok: false, metodo: "erro", cancelado: false, texto: textoFallback };
  }
}
