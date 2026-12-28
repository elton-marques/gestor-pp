/**
 * Parser puro para importação rápida de colaboradores a partir de texto colado
 * do Excel/Google Sheets (TSV) ou CSV (vírgula / ponto e vírgula).
 * Sem acesso ao DOM, armazenamento ou rede.
 */

import { TURNOS_VALIDOS } from "./disponibilidade.js";
import { capitalizarNomeColaborador, ehCargoGestao } from "./ui.js";

const GRUPOS_PP_PADRAO = Object.freeze(["d1", "d2", "d3", "d4", "hp1", "hp2", "i1", "x", "y", "z"]);

function normalizarTextoChave(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function interpretarCargo(valor) {
  const norm = normalizarTextoChave(valor);
  if (!norm) return "";
  if (norm.includes("gerente")) return "gerente";
  if (norm.includes("supervisor")) return "supervisor";
  if (norm.includes("encarregad")) return "encarregado";
  if (
    norm.includes("nivel 2") ||
    norm.includes("n2") ||
    norm.includes("auxiliar 2") ||
    norm.includes("aux 2") ||
    norm.includes("prevencao 2") ||
    norm === "auxiliar_2" ||
    /\b2\b/.test(norm)
  ) {
    return "auxiliar_2";
  }
  if (
    norm.includes("nivel 1") ||
    norm.includes("n1") ||
    norm.includes("auxiliar 1") ||
    norm.includes("aux 1") ||
    norm.includes("prevencao 1") ||
    norm === "auxiliar_1" ||
    norm.includes("auxiliar") ||
    norm.includes("prevencao")
  ) {
    return "auxiliar_1";
  }
  return "";
}

export function interpretarGrupo(valor, gruposValidosIds = GRUPOS_PP_PADRAO) {
  const limpo = normalizarTextoChave(valor)
    .replace(/^grupo\s+/, "")
    .replace(/[\s-]+/g, "");
  if (!limpo) return null;
  if (gruposValidosIds.includes(limpo)) {
    return limpo;
  }
  return null;
}

function ehNomeSetorNaoPosto(valor) {
  const norm = normalizarTextoChave(valor);
  return norm === "prevencao de perdas" || norm === "prevencao";
}

export function interpretarTurno(valor) {
  const norm = normalizarTextoChave(valor);
  if (!norm) return null;
  if (norm.includes("fech") || norm.includes("tarde") || norm.includes("noite")) {
    return "fechamento";
  }
  if (norm.includes("interm")) {
    return "intermedio";
  }
  if (norm.includes("abert") || norm.includes("manha")) {
    return "abertura";
  }
  if (TURNOS_VALIDOS.includes(norm)) return norm;
  return null;
}

function detectarDelimitador(linhas) {
  const amostra = linhas.slice(0, 5).join("\n");
  if (amostra.includes("\t")) return "\t";
  const pontosVirgula = (amostra.match(/;/g) || []).length;
  const virgulas = (amostra.match(/,/g) || []).length;
  if (pontosVirgula > 0 && pontosVirgula >= virgulas) return ";";
  if (virgulas > 0) return ",";
  return "\t";
}

function dividirLinhaCSV(linha, delim) {
  if (delim === "\t") {
    return linha.split("\t").map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
  }
  const campos = [];
  let atual = "";
  let emAspas = false;
  for (let i = 0; i < linha.length; i += 1) {
    const ch = linha[i];
    if (ch === '"') {
      if (emAspas && linha[i + 1] === '"') {
        atual += '"';
        i += 1;
      } else {
        emAspas = !emAspas;
      }
    } else if (ch === delim && !emAspas) {
      campos.push(atual.trim());
      atual = "";
    } else {
      atual += ch;
    }
  }
  campos.push(atual.trim());
  return campos;
}

function mapearCabecalho(colunas) {
  const mapa = {};
  colunas.forEach((col, idx) => {
    const n = normalizarTextoChave(col);
    if (!n) return;
    if (n.includes("nome") || n.includes("colaborador") || n.includes("funcionario")) {
      if (mapa.nome === undefined) mapa.nome = idx;
    } else if (n.includes("matric") || n === "mat" || n === "id" || n === "registro" || n === "re") {
      if (mapa.matricula === undefined) mapa.matricula = idx;
    } else if (n.includes("cargo") || n.includes("funcao") || n.includes("nivel")) {
      if (mapa.cargo === undefined) mapa.cargo = idx;
    } else if (n.includes("grupo") || n.includes("escala") || n.includes("turma")) {
      if (mapa.grupo === undefined) mapa.grupo = idx;
    } else if (n.includes("turno") || n.includes("horario")) {
      if (mapa.turno === undefined) mapa.turno = idx;
    } else if (n.includes("posto")) {
      if (mapa.posto === undefined) mapa.posto = idx;
    }
  });
  return mapa;
}

/**
 * Analisa texto colado do Excel/CSV e devolve prévia estruturada de colaboradores.
 */
export function analisarImportacaoTexto(
  textoBruto,
  {
    colaboradoresExistentes = [],
    gruposValidosIds = GRUPOS_PP_PADRAO,
    grupoPadraoFallback = "d1",
  } = {},
) {
  const linhas = String(textoBruto || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (linhas.length === 0) {
    return {
      ok: false,
      erro: "Cole ao menos uma linha com os dados dos colaboradores.",
      itens: [],
      avisos: [],
    };
  }

  const delim = detectarDelimitador(linhas);
  const primeiraLinha = dividirLinhaCSV(linhas[0], delim);
  const mapaHeader = mapearCabecalho(primeiraLinha);
  const temCabecalho =
    mapaHeader.nome !== undefined ||
    (mapaHeader.matricula !== undefined && Object.keys(mapaHeader).length >= 2);

  const linhasDados = temCabecalho ? linhas.slice(1) : linhas;
  if (linhasDados.length === 0) {
    return {
      ok: false,
      erro: "Apenas o cabeçalho foi encontrado. Cole também as linhas dos colaboradores.",
      itens: [],
      avisos: [],
    };
  }

  const existentesPorMatricula = new Map();
  const existentesPorNome = new Map();
  for (const c of colaboradoresExistentes) {
    if (c.matricula) {
      existentesPorMatricula.set(normalizarTextoChave(c.matricula), c);
    }
    existentesPorNome.set(normalizarTextoChave(c.nome), c);
  }

  const itens = [];
  const avisos = [];
  let semGrupoCount = 0;

  for (let i = 0; i < linhasDados.length; i += 1) {
    const cols = dividirLinhaCSV(linhasDados[i], delim);
    let nome = "";
    let matricula = "";
    let cargo = "";
    let grupoId = null;
    let turnoPadrao = null;
    let postoPadrao = "";

    if (temCabecalho) {
      nome = mapaHeader.nome !== undefined ? cols[mapaHeader.nome] || "" : "";
      matricula = mapaHeader.matricula !== undefined ? cols[mapaHeader.matricula] || "" : "";
      cargo = mapaHeader.cargo !== undefined ? interpretarCargo(cols[mapaHeader.cargo]) : "";
      grupoId =
        mapaHeader.grupo !== undefined
          ? interpretarGrupo(cols[mapaHeader.grupo], gruposValidosIds)
          : null;
      turnoPadrao =
        mapaHeader.turno !== undefined ? interpretarTurno(cols[mapaHeader.turno]) : null;
      postoPadrao = mapaHeader.posto !== undefined ? cols[mapaHeader.posto] || "" : "";
    } else {
      // Sem cabeçalho: detecta se coluna 0 é matrícula numérica e coluna 1 é nome
      const col0 = cols[0] || "";
      const col1 = cols[1] || "";
      const comecaComMatricula = /^\d{2,12}$/.test(col0) && col1.length > 0 && !/^\d+$/.test(col1);

      let restantes = [];
      if (comecaComMatricula) {
        matricula = col0;
        nome = col1;
        restantes = cols.slice(2);
      } else {
        nome = col0;
        restantes = cols.slice(1);
      }

      // Classifica colunas restantes de forma inteligente (matrícula, grupo, turno, cargo, posto)
      for (const celula of restantes) {
        if (!celula) continue;
        if (!matricula && /^\d{2,12}$/.test(celula)) {
          matricula = celula;
          continue;
        }
        const g = interpretarGrupo(celula, gruposValidosIds);
        if (!grupoId && g) {
          grupoId = g;
          continue;
        }
        const t = interpretarTurno(celula);
        if (!turnoPadrao && t) {
          turnoPadrao = t;
          continue;
        }
        const cg = interpretarCargo(celula);
        if (!cargo && cg) {
          cargo = cg;
          continue;
        }
        if (ehNomeSetorNaoPosto(celula)) {
          continue;
        }
        if (!postoPadrao) {
          postoPadrao = celula;
        }
      }
    }

    nome = capitalizarNomeColaborador(nome);
    matricula = matricula.trim();
    postoPadrao = ehNomeSetorNaoPosto(postoPadrao) ? "" : postoPadrao.trim();

    if (!nome) {
      avisos.push(`Linha ${i + (temCabecalho ? 2 : 1)} ignorada por não conter nome.`);
      continue;
    }

    let grupoPendente = false;
    if (!grupoId) {
      grupoId = ehCargoGestao(cargo) && gruposValidosIds.includes("x") ? "x" : grupoPadraoFallback;
      grupoPendente = true;
      semGrupoCount += 1;
    }

    const existente =
      (matricula && existentesPorMatricula.get(normalizarTextoChave(matricula))) ||
      existentesPorNome.get(normalizarTextoChave(nome)) ||
      null;

    itens.push({
      nome,
      matricula,
      cargo,
      grupoId,
      grupoPendente,
      turnoPadrao: turnoPadrao || "",
      postoPadrao,
      existenteId: existente ? existente.id : null,
      acao: existente ? "atualizar" : "novo",
    });
  }

  if (itens.length === 0) {
    return {
      ok: false,
      erro: "Nenhum colaborador válido foi identificado no texto colado.",
      itens: [],
      avisos,
    };
  }

  if (semGrupoCount > 0) {
    avisos.push(
      `${semGrupoCount} colaborador(es) sem grupo identificado receberam ${grupoPadraoFallback.toUpperCase()} temporariamente (você pode ajustar rápido na lista depois).`,
    );
  }

  const novos = itens.filter((it) => it.acao === "novo").length;
  const existentes = itens.filter((it) => it.acao === "atualizar").length;

  return {
    ok: true,
    erro: null,
    itens,
    resumo: {
      total: itens.length,
      novos,
      existentes,
      semGrupoCount,
    },
    avisos,
  };
}
