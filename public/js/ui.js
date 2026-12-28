/**
 * Utilitários compartilhados de interface, formatação de datas e rótulos do Gestor PP.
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
  intermedio: "Intermédio",
  fechamento: "Fechamento",
  "": "Não selecionado",
});

export const CARGOS_PP = Object.freeze([
  { id: "auxiliar_1", nome: "Prevenção Nível 1", curto: "Nível 1", perfil: "operacao" },
  { id: "auxiliar_2", nome: "Prevenção Nível 2", curto: "Nível 2", perfil: "operacao" },
  { id: "encarregado", nome: "Encarregado", curto: "Encarregado", perfil: "gestao" },
  { id: "supervisor", nome: "Supervisor", curto: "Supervisor", perfil: "gestao" },
  { id: "gerente", nome: "Gerente", curto: "Gerente", perfil: "gestao" },
]);

export const CARGOS_VALIDOS = Object.freeze(CARGOS_PP.map((c) => c.id));

const LUCIDE_SVG_NS = "http://www.w3.org/2000/svg";
const LUCIDE_ICON_DEFS = Object.freeze({
  star: Object.freeze([
    Object.freeze({
      tag: "path",
      attrs: Object.freeze({
        d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
      }),
    }),
  ]),
  plus: Object.freeze([
    Object.freeze({ tag: "path", attrs: Object.freeze({ d: "M5 12h14" }) }),
    Object.freeze({ tag: "path", attrs: Object.freeze({ d: "M12 5v14" }) }),
  ]),
  x: Object.freeze([
    Object.freeze({ tag: "path", attrs: Object.freeze({ d: "M18 6 6 18" }) }),
    Object.freeze({ tag: "path", attrs: Object.freeze({ d: "m6 6 12 12" }) }),
  ]),
  clock: Object.freeze([
    Object.freeze({ tag: "circle", attrs: Object.freeze({ cx: "12", cy: "12", r: "10" }) }),
    Object.freeze({ tag: "polyline", attrs: Object.freeze({ points: "12 6 12 12 16 14" }) }),
  ]),
  download: Object.freeze([
    Object.freeze({ tag: "path", attrs: Object.freeze({ d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }) }),
    Object.freeze({ tag: "polyline", attrs: Object.freeze({ points: "7 10 12 15 17 10" }) }),
    Object.freeze({ tag: "line", attrs: Object.freeze({ x1: "12", x2: "12", y1: "15", y2: "3" }) }),
  ]),
  sparkles: Object.freeze([
    Object.freeze({
      tag: "path",
      attrs: Object.freeze({
        d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
      }),
    }),
  ]),
});

/**
 * Cria um ícone vetorial estilo Lucide 100% offline e seguro para CSP estrita.
 */
export function criarIconeLucide(
  nome,
  { tamanho = 15, preenchido = false, className = "" } = {},
) {
  const defs = LUCIDE_ICON_DEFS[nome];
  const svg = document.createElementNS(LUCIDE_SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(tamanho));
  svg.setAttribute("height", String(tamanho));
  svg.setAttribute("fill", preenchido ? "currentColor" : "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);

  if (defs) {
    for (const def of defs) {
      const el = document.createElementNS(LUCIDE_SVG_NS, def.tag);
      for (const [k, v] of Object.entries(def.attrs)) {
        el.setAttribute(k, v);
      }
      svg.append(el);
    }
  }
  return svg;
}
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

const GRUPOS_CONHECIDOS = new Set(["d1", "d2", "d3", "d4", "hp1", "hp2", "i1", "x", "y", "z"]);

export function obterClasseGrupo(grupoId) {
  const limpo = String(grupoId || "").trim().toLowerCase();
  if (GRUPOS_CONHECIDOS.has(limpo)) {
    return `pill-grupo pill-grupo-${limpo}`;
  }
  return "pill-grupo";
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
 * Formata nomes em caixa alta ou mista para capitalização natural em português,
 * mantendo preposições intermediárias ("da", "de", "do", "das", "dos", "e") em minúsculas.
 */
export function capitalizarNomeColaborador(nome) {
  const partes = String(nome || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return partes
    .map((palavra, indice) => {
      const minuscula = palavra.toLocaleLowerCase("pt-BR");
      if (indice > 0 && PREPOSICOES_NOME.has(minuscula)) {
        return minuscula;
      }
      return minuscula.replace(/(^|['’-])(\p{L})/gu, (_match, sep, letra) => {
        return sep + letra.toLocaleUpperCase("pt-BR");
      });
    })
    .join(" ");
}

/**
 * Reduz o nome completo para o primeiro e segundo nome já capitalizados
 * (preservando preposição intermediária como "da"/"de", ex.: "JOÃO DA SILVA OLIVEIRA" -> "João da Silva").
 */
export function encurtarNomeColaborador(nome) {
  const formatado = capitalizarNomeColaborador(nome);
  const partes = formatado.split(" ").filter(Boolean);
  if (partes.length <= 2) return partes.join(" ");
  if (PREPOSICOES_NOME.has(partes[1]) && partes.length >= 3) {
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

/* =========================================================
   POPOVERS CORPORATIVOS (DROPDOWN, CALENDÁRIO E MÊS)
   Zero <select>, <input type="date"> ou <input type="month"> nativos.
   ========================================================= */
let listenersPopoverRegistrados = false;
const popoversAbertos = new Set();

export function fecharPopoversAbertos(excetoWrap = null) {
  for (const item of Array.from(popoversAbertos)) {
    if (excetoWrap && item.wrap === excetoWrap) continue;
    item.fechar();
  }
}

function registrarListenersPopovers() {
  if (listenersPopoverRegistrados || typeof document === "undefined") return;
  listenersPopoverRegistrados = true;

  document.addEventListener("click", (evento) => {
    for (const item of Array.from(popoversAbertos)) {
      if (!item.wrap.isConnected) {
        popoversAbertos.delete(item);
        continue;
      }
      if (!item.wrap.contains(evento.target)) {
        item.fechar();
      }
    }
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      fecharPopoversAbertos();
    }
  });
}

function posicionarPopover(wrap, menuEl) {
  menuEl.classList.remove("acima", "alinhar-direita");
  if (typeof window === "undefined") return;

  const rectWrap = wrap.getBoundingClientRect();
  const rectMenu = menuEl.getBoundingClientRect();
  const containerModal = wrap.closest ? wrap.closest(".modal-corpo") : null;
  const limiteInferior = containerModal
    ? containerModal.getBoundingClientRect().bottom
    : window.innerHeight;
  const limiteSuperior = containerModal
    ? containerModal.getBoundingClientRect().top
    : 0;
  const limiteDireito = containerModal
    ? containerModal.getBoundingClientRect().right
    : window.innerWidth;

  const espacoAbaixo = limiteInferior - rectWrap.bottom;
  const espacoAcima = rectWrap.top - limiteSuperior;
  if (espacoAbaixo < rectMenu.height + 10 && espacoAcima > espacoAbaixo) {
    menuEl.classList.add("acima");
  }

  if (rectWrap.left + rectMenu.width > limiteDireito - 8) {
    menuEl.classList.add("alinhar-direita");
  }
}

/**
 * Dropdown corporativo 100% customizado (DOM + CSS, sem <select> nativo e sem inline style).
 * opcoes: [{ valor, rotulo, grupo? }]
 */
export function criarDropdownCorporativo({
  id,
  opcoes = [],
  value = "",
  ariaLabel,
  placeholder = "Selecionar",
  compacto = false,
  larguraTotal = false,
  className = "",
  disabled = false,
  onChange,
} = {}) {
  registrarListenersPopovers();

  let listaOpcoes = Array.isArray(opcoes) ? [...opcoes] : [];
  let valorAtual = value !== undefined && value !== null ? String(value) : "";
  let aberto = false;

  const textoBtn = criarEl("span", { className: "dropdown-corp-texto" });
  const iconeSeta = criarSvgIcone(
    "0 0 20 20",
    [{ tag: "path", attrs: { d: "M6 8l4 4 4-4" } }],
    "dropdown-corp-chevron",
  );

  const button = criarEl(
    "button",
    {
      className: compacto ? "dropdown-corp-btn compacto" : "dropdown-corp-btn",
      attrs: {
        id: id || undefined,
        type: "button",
        "aria-haspopup": "listbox",
        "aria-expanded": "false",
        "aria-label": ariaLabel || undefined,
        disabled: disabled ? "" : undefined,
      },
    },
    [textoBtn, iconeSeta],
  );

  const menu = criarEl("div", {
    className: "dropdown-corp-menu",
    attrs: { role: "listbox", hidden: "" },
  });

  const classes = ["dropdown-corp"];
  if (compacto) classes.push("compacto");
  if (larguraTotal) classes.push("bloco");
  if (disabled) classes.push("desabilitado");
  if (className) classes.push(className);

  const wrap = criarEl("div", { className: classes.join(" ") }, [button, menu]);

  const atualizarRotulo = () => {
    const encontrada = listaOpcoes.find((op) => String(op.valor) === valorAtual);
    if (encontrada) {
      textoBtn.textContent = encontrada.rotulo;
      textoBtn.classList.remove("vazio");
    } else if (listaOpcoes.length > 0 && !valorAtual) {
      textoBtn.textContent = placeholder;
      textoBtn.classList.add("vazio");
    } else {
      textoBtn.textContent = valorAtual || placeholder;
      textoBtn.classList.toggle("vazio", !valorAtual);
    }
  };

  const fechar = () => {
    if (!aberto) return;
    aberto = false;
    menu.hidden = true;
    menu.classList.remove("acima", "alinhar-direita");
    button.setAttribute("aria-expanded", "false");
    wrap.classList.remove("aberto");
    popoversAbertos.delete(registroPopover);
  };

  const registroPopover = { wrap, fechar };

  const renderOpcoes = () => {
    const filhos = [];
    let ultimoGrupo = null;
    for (const op of listaOpcoes) {
      const grupoNome = op.grupo || null;
      if (grupoNome && grupoNome !== ultimoGrupo) {
        filhos.push(
          criarEl("div", {
            className: "dropdown-corp-grupo",
            text: grupoNome,
            attrs: { role: "presentation" },
          }),
        );
        ultimoGrupo = grupoNome;
      }
      const valStr = String(op.valor);
      const sel = valStr === valorAtual;
      const btnOp = criarEl("button", {
        className: sel ? "dropdown-corp-opcao selecionada" : "dropdown-corp-opcao",
        text: op.rotulo,
        attrs: {
          type: "button",
          role: "option",
          "aria-selected": sel ? "true" : "false",
          disabled: op.disabled ? "" : undefined,
        },
      });
      btnOp.addEventListener("click", (evento) => {
        evento.stopPropagation();
        if (op.disabled) return;
        const mudou = valStr !== valorAtual;
        valorAtual = valStr;
        atualizarRotulo();
        renderOpcoes();
        fechar();
        button.focus();
        if (mudou && typeof onChange === "function") {
          onChange(valorAtual);
        }
      });
      filhos.push(btnOp);
    }
    menu.replaceChildren(...filhos);
  };

  const abrir = () => {
    if (disabled || aberto) return;
    fecharPopoversAbertos(wrap);
    renderOpcoes();
    menu.hidden = false;
    aberto = true;
    button.setAttribute("aria-expanded", "true");
    wrap.classList.add("aberto");
    popoversAbertos.add(registroPopover);
    posicionarPopover(wrap, menu);
  };

  button.addEventListener("click", (evento) => {
    evento.stopPropagation();
    if (aberto) fechar();
    else abrir();
  });

  atualizarRotulo();
  renderOpcoes();

  const api = {
    wrap,
    button,
    getValue: () => valorAtual,
    setValue: (novoValor, disparar = false) => {
      const valStr = novoValor !== undefined && novoValor !== null ? String(novoValor) : "";
      const mudou = valStr !== valorAtual;
      valorAtual = valStr;
      atualizarRotulo();
      renderOpcoes();
      if (mudou && disparar && typeof onChange === "function") {
        onChange(valorAtual);
      }
    },
    setOpcoes: (novasOpcoes, novoValor) => {
      listaOpcoes = Array.isArray(novasOpcoes) ? [...novasOpcoes] : [];
      if (novoValor !== undefined) {
        valorAtual = novoValor !== null ? String(novoValor) : "";
      } else if (!listaOpcoes.some((op) => String(op.valor) === valorAtual)) {
        valorAtual = listaOpcoes[0] ? String(listaOpcoes[0].valor) : "";
      }
      atualizarRotulo();
      renderOpcoes();
    },
    get value() {
      return valorAtual;
    },
    set value(v) {
      api.setValue(v, false);
    },
  };

  return api;
}

function obterHojeLocalFallback() {
  const agora = new Date();
  const y = agora.getFullYear();
  const m = String(agora.getMonth() + 1).padStart(2, "0");
  const d = String(agora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function paraDataISOPartes(ano, mesZeroBased, dia) {
  const dt = new Date(Date.UTC(ano, mesZeroBased, dia));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Seletor de data 100% customizado (sem <input type="date"> nativo).
 * Clicar em qualquer ponto da pílula abre o calendário corporativo imediatamente.
 */
export function criarSeletorDataEstilizado({
  id,
  value = "",
  min = null,
  ariaLabel,
  placeholder = "Selecionar data",
  larguraTotal = false,
  disabled = false,
  dataHojeISO = null,
  onChange,
}) {
  registrarListenersPopovers();

  const hojeISO =
    dataHojeISO && REGEX_DATA_ISO_SIMPLES.test(dataHojeISO)
      ? dataHojeISO
      : obterHojeLocalFallback();
  let valorAtual = value && REGEX_DATA_ISO_SIMPLES.test(value) ? value : "";
  const refInicial = valorAtual || hojeISO;
  let anoVisivel = Number(refInicial.slice(0, 4));
  let mesVisivel = Number(refInicial.slice(5, 7)) - 1;
  let aberto = false;

  const textoData = criarEl("span", {
    className: valorAtual ? "data-pilula-texto" : "data-pilula-texto vazio",
    text: valorAtual ? formatarDataBR(valorAtual) : placeholder,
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

  const classesBtn = ["data-pilula-btn"];
  if (larguraTotal) classesBtn.push("bloco");

  const btnTrigger = criarEl(
    "button",
    {
      className: classesBtn.join(" "),
      attrs: {
        id: id || undefined,
        type: "button",
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        "aria-label": ariaLabel || "Escolher data",
        disabled: disabled ? "" : undefined,
      },
    },
    [iconeCal, textoData, iconeSeta],
  );

  const popover = criarEl("div", {
    className: "cal-popover",
    attrs: { role: "dialog", "aria-label": "Calendário", hidden: "" },
  });

  const classesWrap = ["data-pilula-wrap"];
  if (larguraTotal) classesWrap.push("bloco");
  if (disabled) classesWrap.push("desabilitado");

  const wrap = criarEl("div", { className: classesWrap.join(" ") }, [btnTrigger, popover]);

  const atualizarTexto = () => {
    if (valorAtual) {
      textoData.textContent = formatarDataBR(valorAtual);
      textoData.classList.remove("vazio");
    } else {
      textoData.textContent = placeholder;
      textoData.classList.add("vazio");
    }
  };

  const fechar = () => {
    if (!aberto) return;
    aberto = false;
    popover.hidden = true;
    popover.classList.remove("acima", "alinhar-direita");
    btnTrigger.setAttribute("aria-expanded", "false");
    wrap.classList.remove("aberto");
    popoversAbertos.delete(registroPopover);
  };

  const registroPopover = { wrap, fechar };

  const selecionarData = (novaDataISO) => {
    if (min && novaDataISO < min) return;
    valorAtual = novaDataISO;
    atualizarTexto();
    fechar();
    if (typeof onChange === "function") onChange(valorAtual);
  };

  const renderCalendario = () => {
    const btnMesAnt = criarEl("button", {
      className: "cal-nav-btn",
      text: "‹",
      attrs: { type: "button", "aria-label": "Mês anterior" },
    });
    btnMesAnt.addEventListener("click", (evento) => {
      evento.stopPropagation();
      mesVisivel -= 1;
      if (mesVisivel < 0) {
        mesVisivel = 11;
        anoVisivel -= 1;
      }
      renderCalendario();
    });

    const btnMesProx = criarEl("button", {
      className: "cal-nav-btn",
      text: "›",
      attrs: { type: "button", "aria-label": "Próximo mês" },
    });
    btnMesProx.addEventListener("click", (evento) => {
      evento.stopPropagation();
      mesVisivel += 1;
      if (mesVisivel > 11) {
        mesVisivel = 0;
        anoVisivel += 1;
      }
      renderCalendario();
    });

    const cabecalho = criarEl("div", { className: "cal-cabecalho" }, [
      btnMesAnt,
      criarEl("span", {
        className: "cal-titulo-mes",
        text: `${NOMES_MESES[mesVisivel]} ${anoVisivel}`,
      }),
      btnMesProx,
    ]);

    const semanaCab = criarEl(
      "div",
      { className: "cal-grid-semana", attrs: { "aria-hidden": "true" } },
      NOMES_DIAS_SEMANA_CURTOS.map((d) => criarEl("span", { text: d })),
    );

    const primeiroDiaSemanaUTC = new Date(Date.UTC(anoVisivel, mesVisivel, 1)).getUTCDay();
    const offsetSeg = primeiroDiaSemanaUTC === 0 ? 6 : primeiroDiaSemanaUTC - 1;
    const diasNoMes = new Date(Date.UTC(anoVisivel, mesVisivel + 1, 0)).getUTCDate();
    const totalCelulas = Math.ceil((offsetSeg + diasNoMes) / 7) * 7;

    const botoesDias = [];
    for (let i = 0; i < totalCelulas; i += 1) {
      const diaOffset = i - offsetSeg + 1;
      const dataISO = paraDataISOPartes(anoVisivel, mesVisivel, diaOffset);
      const outroMes = diaOffset < 1 || diaOffset > diasNoMes;
      const diaNumero = Number(dataISO.slice(8, 10));
      const desabilitadoDia = Boolean(min && dataISO < min);

      const classesDia = ["cal-dia"];
      if (outroMes) classesDia.push("outro-mes");
      if (dataISO === hojeISO) classesDia.push("hoje");
      if (dataISO === valorAtual) classesDia.push("selecionado");
      if (desabilitadoDia) classesDia.push("desabilitado");

      const btnDia = criarEl("button", {
        className: classesDia.join(" "),
        text: String(diaNumero),
        attrs: {
          type: "button",
          disabled: desabilitadoDia ? "" : undefined,
          "aria-label": formatarDataBR(dataISO),
          "aria-pressed": dataISO === valorAtual ? "true" : "false",
        },
      });
      btnDia.addEventListener("click", (evento) => {
        evento.stopPropagation();
        selecionarData(dataISO);
      });
      botoesDias.push(btnDia);
    }

    const gradeDias = criarEl("div", { className: "cal-grid-dias" }, botoesDias);

    const hojePermitido = !min || hojeISO >= min;
    const btnHoje = criarEl("button", {
      className: "cal-rodape-btn",
      text: "Hoje",
      attrs: { type: "button", disabled: hojePermitido ? undefined : "" },
    });
    btnHoje.addEventListener("click", (evento) => {
      evento.stopPropagation();
      selecionarData(hojeISO);
    });

    const btnFechar = criarEl("button", {
      className: "cal-rodape-btn secundario",
      text: "Fechar",
      attrs: { type: "button" },
    });
    btnFechar.addEventListener("click", (evento) => {
      evento.stopPropagation();
      fechar();
    });

    const rodape = criarEl("div", { className: "cal-rodape" }, [btnHoje, btnFechar]);
    popover.replaceChildren(cabecalho, semanaCab, gradeDias, rodape);
  };

  const abrir = () => {
    if (disabled || aberto) return;
    fecharPopoversAbertos(wrap);
    const base = valorAtual || hojeISO;
    anoVisivel = Number(base.slice(0, 4));
    mesVisivel = Number(base.slice(5, 7)) - 1;
    renderCalendario();
    popover.hidden = false;
    aberto = true;
    btnTrigger.setAttribute("aria-expanded", "true");
    wrap.classList.add("aberto");
    popoversAbertos.add(registroPopover);
    posicionarPopover(wrap, popover);
  };

  btnTrigger.addEventListener("click", (evento) => {
    evento.stopPropagation();
    if (aberto) fechar();
    else abrir();
  });

  const input = {
    get value() {
      return valorAtual;
    },
    set value(v) {
      valorAtual = v && REGEX_DATA_ISO_SIMPLES.test(v) ? v : "";
      atualizarTexto();
    },
  };

  return { wrap, input };
}

/**
 * Seletor de mês (AAAA-MM) 100% customizado (sem <input type="month"> nativo).
 */
export function criarSeletorMesEstilizado({
  id,
  value = "",
  ariaLabel,
  disabled = false,
  onChange,
}) {
  registrarListenersPopovers();

  const formatarMes = (mesISO) => {
    if (!mesISO || !mesISO.includes("-")) return "Selecionar mês";
    const [ano, mes] = mesISO.split("-");
    const nome = NOMES_MESES[Number(mes) - 1] || mes;
    return `${nome} de ${ano}`;
  };

  let valorAtual = /^\d{4}-\d{2}$/.test(value) ? value : "";
  const hoje = obterHojeLocalFallback();
  let anoVisivel = Number((valorAtual || hoje).slice(0, 4));
  let aberto = false;

  const textoMes = criarEl("span", {
    className: valorAtual ? "data-pilula-texto" : "data-pilula-texto vazio",
    text: formatarMes(valorAtual),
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

  const btnTrigger = criarEl(
    "button",
    {
      className: "data-pilula-btn bloco",
      attrs: {
        id: id || undefined,
        type: "button",
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        "aria-label": ariaLabel || "Escolher mês",
        disabled: disabled ? "" : undefined,
      },
    },
    [iconeCal, textoMes, iconeSeta],
  );

  const popover = criarEl("div", {
    className: "cal-popover cal-mes-popover",
    attrs: { role: "dialog", "aria-label": "Escolher mês", hidden: "" },
  });

  const wrap = criarEl(
    "div",
    { className: disabled ? "data-pilula-wrap bloco desabilitado" : "data-pilula-wrap bloco" },
    [btnTrigger, popover],
  );

  const fechar = () => {
    if (!aberto) return;
    aberto = false;
    popover.hidden = true;
    popover.classList.remove("acima", "alinhar-direita");
    btnTrigger.setAttribute("aria-expanded", "false");
    wrap.classList.remove("aberto");
    popoversAbertos.delete(registroPopover);
  };

  const registroPopover = { wrap, fechar };

  const renderMeses = () => {
    const btnAnoAnt = criarEl("button", {
      className: "cal-nav-btn",
      text: "‹",
      attrs: { type: "button", "aria-label": "Ano anterior" },
    });
    btnAnoAnt.addEventListener("click", (evento) => {
      evento.stopPropagation();
      anoVisivel -= 1;
      renderMeses();
    });

    const btnAnoProx = criarEl("button", {
      className: "cal-nav-btn",
      text: "›",
      attrs: { type: "button", "aria-label": "Próximo ano" },
    });
    btnAnoProx.addEventListener("click", (evento) => {
      evento.stopPropagation();
      anoVisivel += 1;
      renderMeses();
    });

    const cabecalho = criarEl("div", { className: "cal-cabecalho" }, [
      btnAnoAnt,
      criarEl("span", { className: "cal-titulo-mes", text: String(anoVisivel) }),
      btnAnoProx,
    ]);

    const grade = criarEl(
      "div",
      { className: "cal-mes-grid" },
      NOMES_MESES_CURTOS.map((sigla, idx) => {
        const mesISO = `${anoVisivel}-${String(idx + 1).padStart(2, "0")}`;
        const sel = mesISO === valorAtual;
        const btnMes = criarEl("button", {
          className: sel ? "cal-mes-btn selecionado" : "cal-mes-btn",
          text: sigla,
          attrs: {
            type: "button",
            "aria-pressed": sel ? "true" : "false",
          },
        });
        btnMes.addEventListener("click", (evento) => {
          evento.stopPropagation();
          valorAtual = mesISO;
          textoMes.textContent = formatarMes(valorAtual);
          textoMes.classList.remove("vazio");
          fechar();
          if (typeof onChange === "function") onChange(valorAtual);
        });
        return btnMes;
      }),
    );

    popover.replaceChildren(cabecalho, grade);
  };

  const abrir = () => {
    if (disabled || aberto) return;
    fecharPopoversAbertos(wrap);
    anoVisivel = Number((valorAtual || hoje).slice(0, 4));
    renderMeses();
    popover.hidden = false;
    aberto = true;
    btnTrigger.setAttribute("aria-expanded", "true");
    wrap.classList.add("aberto");
    popoversAbertos.add(registroPopover);
    posicionarPopover(wrap, popover);
  };

  btnTrigger.addEventListener("click", (evento) => {
    evento.stopPropagation();
    if (aberto) fechar();
    else abrir();
  });

  const input = {
    get value() {
      return valorAtual;
    },
    set value(v) {
      valorAtual = /^\d{4}-\d{2}$/.test(v) ? v : "";
      textoMes.textContent = formatarMes(valorAtual);
      textoMes.classList.toggle("vazio", !valorAtual);
    },
  };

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
