/**
 * Armazenamento local, CRUD da equipe, exceções/trocas por colaborador,
 * alocação diária, postos opcionais e backup JSON atômico do Gestor PP.
 */

import {
  TIPOS_EXCECAO_VALIDOS,
  listarDatasNoPeriodo,
  paraTimestampUTC,
  resolverDia,
} from "./motor.js";
import {
  HORARIOS_ESPECIAIS_IDS,
  HORARIO_ABERTURA_0700_ID,
  NIVEIS_PROFICIENCIA_VALIDOS,
  TURNOS_VALIDOS,
  ehElegivelAbertura0700,
} from "./disponibilidade.js";
import { CARGOS_VALIDOS, ehCargoGestao } from "./ui.js";

export const CHAVE_STORAGE = "escala-gestor-pp:dados";
export const VERSAO_SCHEMA = 1;
export const MAX_NOME_LENGTH = 80;
export const MAX_MATRICULA_LENGTH = 20;
export const MAX_POSTO_LENGTH = 60;
export const MAX_MISSAO_NOME_LENGTH = 80;
export const HORARIO_MISSAO_PADRAO = "13:00 às 15:00";
export const MAX_INTERVALO_LENGTH = 40;
export const MAX_OBS_LENGTH = 140;
export const MAX_OBS_GERAL_LENGTH = 280;

export const POSTOS_PADRAO_PP = Object.freeze([
  "Gestão",
  "CFTV",
  "P1",
  "P4",
  "P5",
  "P6",
  "P7",
  "P8",
  "Móvel Geral",
  "Móvel 1 Não Construção",
  "Móvel 2 Construção",
  "Móvel 3 Cinefoto",
  "Self Checkout",
]);

const REGEX_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const REGEX_ID_GRUPO = /^[a-z0-9][a-z0-9_-]*$/;
const REGEX_MES_ISO = /^(\d{4})-(0[1-9]|1[0-2])$/;

function limparPostoSeNomeSetor(posto) {
  const limpo = typeof posto === "string" ? posto.trim() : "";
  if (!limpo) return "";
  const norm = limpo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (norm === "prevencao de perdas" || norm === "prevencao") {
    return "";
  }
  return limpo;
}

function normalizarChavePostoSimples(posto) {
  return String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

const POSTOS_EXCLUIDOS_DOMINA_PADRAO = new Set([
  "gestao",
  "cftv",
  "self checkout",
  "selfcheckout",
]);

function preencherDominaPadraoExistente(mapaProf, listaPostos) {
  const resultado = { ...mapaProf };
  const chavesExistentes = new Set(Object.keys(resultado).map(normalizarChavePostoSimples));
  for (const p of listaPostos || POSTOS_PADRAO_PP) {
    const limpo = limparPostoSeNomeSetor(p);
    if (!limpo) continue;
    const chave = normalizarChavePostoSimples(limpo);
    if (POSTOS_EXCLUIDOS_DOMINA_PADRAO.has(chave)) continue;
    if (!chavesExistentes.has(chave)) {
      resultado[limpo] = "domina";
      chavesExistentes.add(chave);
    }
  }
  return resultado;
}

function normalizarMapaProficiencia(bruto, habilitadoCftvLegado = false) {
  const limpo = {};
  if (ehObjetoSimples(bruto)) {
    for (const [postoRaw, nivel] of Object.entries(bruto)) {
      const posto = limparPostoSeNomeSetor(postoRaw).slice(0, MAX_POSTO_LENGTH);
      if (!posto) continue;
      if (typeof nivel === "string" && NIVEIS_PROFICIENCIA_VALIDOS.includes(nivel)) {
        limpo[posto] = nivel;
      }
    }
  }
  const chaveCftvExistente = Object.keys(limpo).find((k) => k.trim().toLowerCase() === "cftv");
  if (!chaveCftvExistente && habilitadoCftvLegado === true) {
    limpo.CFTV = "domina";
  }
  return limpo;
}

function normalizarPostosPreferenciais(bruto, mapaProf = {}) {
  if (!Array.isArray(bruto)) return [];
  const vistos = new Set();
  const lista = [];
  for (const item of bruto) {
    const limpo = limparPostoSeNomeSetor(item).slice(0, MAX_POSTO_LENGTH);
    if (!limpo) continue;
    const chave = normalizarChavePostoSimples(limpo);
    if (chave === "gestao" || vistos.has(chave)) continue;
    // Se está explicitamente marcado como treino ou nao_apto, não pode permanecer preferencial
    let bloqueado = false;
    for (const [k, nv] of Object.entries(mapaProf || {})) {
      if (normalizarChavePostoSimples(k) === chave && (nv === "treinamento" || nv === "nao_apto")) {
        bloqueado = true;
        break;
      }
    }
    if (bloqueado) continue;
    vistos.add(chave);
    lista.push(limpo);
  }
  return lista;
}

function derivarHabilitadoCftv(proficienciaPostos, fallbackBool = false) {
  if (ehObjetoSimples(proficienciaPostos)) {
    for (const [k, v] of Object.entries(proficienciaPostos)) {
      if (k.trim().toLowerCase() === "cftv") {
        return v === "domina";
      }
    }
  }
  return Boolean(fallbackBool);
}

function ehObjetoSimples(valor) {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function clonar(objeto) {
  return JSON.parse(JSON.stringify(objeto));
}

export function gerarColaboradorId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `colab-${crypto.randomUUID()}`;
  }
  return `colab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function gerarTrocaId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `troca-${crypto.randomUUID()}`;
  }
  return `troca-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function criarDadosVazios() {
  return {
    versaoSchema: VERSAO_SCHEMA,
    colaboradores: [],
    excecoes: {},
    escalaDiaria: {},
    configuracoes: {
      postos: [...POSTOS_PADRAO_PP],
      postosPersonalizados: false,
      missoes: [],
      minimoEquipeDia: null,
    },
  };
}

/**
 * Valida integralmente a estrutura de dados locais ou backup JSON.
 * Lança Error descritivo se qualquer regra falhar.
 */
export function validarDadosArmazenados(dados, gruposValidosIds = null) {
  if (!ehObjetoSimples(dados)) {
    throw new Error("Dados inválidos: esperado objeto JSON.");
  }
  if (dados.versaoSchema !== VERSAO_SCHEMA) {
    throw new Error(`Versão de esquema não suportada: ${String(dados.versaoSchema)}.`);
  }
  if (!Array.isArray(dados.colaboradores)) {
    throw new Error('Campo "colaboradores" deve ser uma lista.');
  }

  const colabIds = new Set();
  for (const colab of dados.colaboradores) {
    if (!ehObjetoSimples(colab)) {
      throw new Error("Registro de colaborador inválido.");
    }
    if (typeof colab.id !== "string" || !REGEX_ID.test(colab.id)) {
      throw new Error(`Identificador de colaborador inválido: "${String(colab.id)}".`);
    }
    if (colabIds.has(colab.id)) {
      throw new Error(`Identificador de colaborador duplicado: "${colab.id}".`);
    }
    colabIds.add(colab.id);

    if (typeof colab.nome !== "string" || colab.nome.trim().length === 0) {
      throw new Error(`Nome obrigatório para o colaborador "${colab.id}".`);
    }
    if (colab.nome.trim().length > MAX_NOME_LENGTH) {
      throw new Error(`Nome do colaborador "${colab.nome}" excede ${MAX_NOME_LENGTH} caracteres.`);
    }
    if (colab.matricula !== undefined && colab.matricula !== null) {
      if (typeof colab.matricula !== "string") {
        throw new Error(`Matrícula inválida para "${colab.nome}".`);
      }
      if (colab.matricula.trim().length > MAX_MATRICULA_LENGTH) {
        throw new Error(
          `Matrícula de "${colab.nome}" excede ${MAX_MATRICULA_LENGTH} caracteres.`,
        );
      }
    }
    if (colab.cargo !== undefined && colab.cargo !== null && colab.cargo !== "") {
      if (typeof colab.cargo !== "string" || !CARGOS_VALIDOS.includes(colab.cargo)) {
        throw new Error(`Cargo inválido para "${colab.nome}": "${String(colab.cargo)}".`);
      }
    }
    if (typeof colab.grupoId !== "string" || !REGEX_ID_GRUPO.test(colab.grupoId)) {
      throw new Error(`Grupo inválido para "${colab.nome}": "${String(colab.grupoId)}".`);
    }
    if (Array.isArray(gruposValidosIds) && !gruposValidosIds.includes(colab.grupoId)) {
      throw new Error(`Grupo "${colab.grupoId}" não pertence aos grupos de Prevenção de Perdas.`);
    }
    if (
      colab.turnoPadrao !== undefined &&
      colab.turnoPadrao !== null &&
      colab.turnoPadrao !== "" &&
      !TURNOS_VALIDOS.includes(colab.turnoPadrao)
    ) {
      throw new Error(`Turno padrão inválido para "${colab.nome}": "${String(colab.turnoPadrao)}".`);
    }
    if (colab.postoPadrao !== undefined && colab.postoPadrao !== null) {
      if (typeof colab.postoPadrao !== "string") {
        throw new Error(`Posto padrão inválido para "${colab.nome}".`);
      }
      if (colab.postoPadrao.length > MAX_POSTO_LENGTH) {
        throw new Error(`Posto padrão de "${colab.nome}" excede ${MAX_POSTO_LENGTH} caracteres.`);
      }
    }
    if (colab.alocacaoMensal !== undefined && colab.alocacaoMensal !== null) {
      if (!ehObjetoSimples(colab.alocacaoMensal)) {
        throw new Error(`Alocação mensal inválida para "${colab.nome}".`);
      }
      for (const [mesISO, regMes] of Object.entries(colab.alocacaoMensal)) {
        if (!REGEX_MES_ISO.test(mesISO)) {
          throw new Error(`Mês inválido em alocacaoMensal de "${colab.nome}": "${mesISO}".`);
        }
        if (!ehObjetoSimples(regMes)) {
          throw new Error(`Registro mensal inválido em ${mesISO} para "${colab.nome}".`);
        }
        if (regMes.turno !== undefined && regMes.turno !== null && regMes.turno !== "") {
          if (!TURNOS_VALIDOS.includes(regMes.turno)) {
            throw new Error(`Turno mensal inválido em ${mesISO} para "${colab.nome}".`);
          }
        }
        if (regMes.posto !== undefined && regMes.posto !== null) {
          if (typeof regMes.posto !== "string" || regMes.posto.length > MAX_POSTO_LENGTH) {
            throw new Error(`Posto mensal inválido em ${mesISO} para "${colab.nome}".`);
          }
        }
      }
    }
    if (colab.habilitadoCftv !== undefined && typeof colab.habilitadoCftv !== "boolean") {
      throw new Error(`Campo "habilitadoCftv" deve ser booleano para "${colab.nome}".`);
    }
    if (colab.proficienciaPostos !== undefined && colab.proficienciaPostos !== null) {
      if (!ehObjetoSimples(colab.proficienciaPostos)) {
        throw new Error(`Proficiência em postos inválida para "${colab.nome}".`);
      }
      for (const [postoNome, nivel] of Object.entries(colab.proficienciaPostos)) {
        if (typeof postoNome !== "string" || postoNome.trim().length === 0 || postoNome.length > MAX_POSTO_LENGTH) {
          throw new Error(`Nome de posto inválido na proficiência de "${colab.nome}".`);
        }
        if (
          nivel !== "" &&
          nivel !== null &&
          nivel !== undefined &&
          !NIVEIS_PROFICIENCIA_VALIDOS.includes(nivel)
        ) {
          throw new Error(
            `Nível de proficiência inválido em "${postoNome}" para "${colab.nome}": "${String(nivel)}".`,
          );
        }
      }
    }
    if (colab.proficienciaInicializada !== undefined && typeof colab.proficienciaInicializada !== "boolean") {
      throw new Error(`Campo "proficienciaInicializada" inválido para "${colab.nome}".`);
    }
    if (colab.postosPreferenciais !== undefined && colab.postosPreferenciais !== null) {
      if (!Array.isArray(colab.postosPreferenciais)) {
        throw new Error(`Postos preferenciais inválidos para "${colab.nome}".`);
      }
      for (const p of colab.postosPreferenciais) {
        if (typeof p !== "string" || p.trim().length === 0 || p.length > MAX_POSTO_LENGTH) {
          throw new Error(`Posto preferencial inválido para "${colab.nome}".`);
        }
      }
    }
    if (typeof colab.ativo !== "boolean") {
      throw new Error(`Campo "ativo" deve ser booleano para "${colab.nome}".`);
    }
  }

  if (!ehObjetoSimples(dados.excecoes)) {
    throw new Error('Campo "excecoes" inválido.');
  }

  const trocasGlobais = new Map();

  for (const [colabId, mapaDatas] of Object.entries(dados.excecoes)) {
    if (!REGEX_ID.test(colabId)) {
      throw new Error(`Identificador de colaborador inválido nas exceções: "${colabId}".`);
    }
    if (!ehObjetoSimples(mapaDatas)) {
      throw new Error(`Mapa de exceções inválido para "${colabId}".`);
    }

    for (const [dataISO, registro] of Object.entries(mapaDatas)) {
      paraTimestampUTC(dataISO);

      if (!ehObjetoSimples(registro)) {
        throw new Error(`Registro de exceção inválido em ${dataISO}.`);
      }
      if (!TIPOS_EXCECAO_VALIDOS.includes(registro.tipo)) {
        throw new Error(`Tipo de exceção inválido em ${dataISO}: "${String(registro.tipo)}".`);
      }
      if (typeof registro.obs !== "string") {
        throw new Error(`Observação inválida em ${dataISO}: esperado texto.`);
      }
      if (registro.obs.length > MAX_OBS_LENGTH) {
        throw new Error(`Observação em ${dataISO} excede o limite de ${MAX_OBS_LENGTH} caracteres.`);
      }
      if (registro.trocaId !== null && registro.trocaId !== undefined) {
        if (typeof registro.trocaId !== "string" || registro.trocaId.trim().length === 0) {
          throw new Error(`trocaId inválido em ${dataISO}.`);
        }
        if (!trocasGlobais.has(registro.trocaId)) {
          trocasGlobais.set(registro.trocaId, []);
        }
        trocasGlobais.get(registro.trocaId).push({
          colabId,
          dataISO,
          tipo: registro.tipo,
        });
      }
    }
  }

  for (const [trocaId, registros] of trocasGlobais.entries()) {
    if (registros.length !== 2) {
      throw new Error(
        `Troca "${trocaId}" inconsistente: esperada exatamente uma dupla de registros (encontrado: ${registros.length}).`,
      );
    }
    const [a, b] = registros;
    if (a.colabId !== b.colabId) {
      throw new Error(`Troca "${trocaId}" referencia colaboradores diferentes.`);
    }
    if (a.dataISO === b.dataISO) {
      throw new Error(`Troca "${trocaId}" referencia a mesma data.`);
    }
    const tipos = new Set([a.tipo, b.tipo]);
    if (!(tipos.has("trabalho_extra") && tipos.has("folga_extra"))) {
      throw new Error(
        `Troca "${trocaId}" deve conter os tipos complementares trabalho_extra e folga_extra.`,
      );
    }
  }

  if (dados.escalaDiaria !== undefined) {
    if (!ehObjetoSimples(dados.escalaDiaria)) {
      throw new Error('Campo "escalaDiaria" inválido.');
    }
    for (const [dataISO, registroDia] of Object.entries(dados.escalaDiaria)) {
      paraTimestampUTC(dataISO);
      if (!ehObjetoSimples(registroDia)) {
        throw new Error(`Escala diária inválida em ${dataISO}.`);
      }
      if (registroDia.alocacoes !== undefined) {
        if (!ehObjetoSimples(registroDia.alocacoes)) {
          throw new Error(`Alocações inválidas em ${dataISO}.`);
        }
        for (const [colabId, aloc] of Object.entries(registroDia.alocacoes)) {
          if (!REGEX_ID.test(colabId)) {
            throw new Error(`Colaborador inválido nas alocações de ${dataISO}: "${colabId}".`);
          }
          if (!ehObjetoSimples(aloc)) {
            throw new Error(`Alocação inválida em ${dataISO} para "${colabId}".`);
          }
          if (aloc.turno !== "" && !TURNOS_VALIDOS.includes(aloc.turno)) {
            throw new Error(`Turno inválido na alocação de ${dataISO}: "${String(aloc.turno)}".`);
          }
          if (aloc.posto !== undefined && aloc.posto !== null) {
            if (typeof aloc.posto !== "string" || aloc.posto.length > MAX_POSTO_LENGTH) {
              throw new Error(`Posto inválido na alocação de ${dataISO}.`);
            }
          }
          if (aloc.obs !== undefined && aloc.obs !== null) {
            if (typeof aloc.obs !== "string" || aloc.obs.length > MAX_OBS_LENGTH) {
              throw new Error(`Observação inválida na alocação de ${dataISO}.`);
            }
          }
          if (aloc.horario !== undefined && aloc.horario !== null && aloc.horario !== "") {
            if (typeof aloc.horario !== "string" || !HORARIOS_ESPECIAIS_IDS.includes(aloc.horario)) {
              throw new Error(`Horário inválido na alocação de ${dataISO}: "${String(aloc.horario)}".`);
            }
          }
          if (aloc.intervalo !== undefined && aloc.intervalo !== null && aloc.intervalo !== "") {
            if (typeof aloc.intervalo !== "string" || aloc.intervalo.length > MAX_INTERVALO_LENGTH) {
              throw new Error(`Intervalo inválido na alocação de ${dataISO}.`);
            }
          }
        }
      }
      if (registroDia.observacaoGeral !== undefined && registroDia.observacaoGeral !== null) {
        if (
          typeof registroDia.observacaoGeral !== "string" ||
          registroDia.observacaoGeral.length > MAX_OBS_GERAL_LENGTH
        ) {
          throw new Error(`Observação geral inválida em ${dataISO}.`);
        }
      }
      if (registroDia.missoes !== undefined) {
        if (!Array.isArray(registroDia.missoes)) {
          throw new Error(`Campo "missoes" inválido em ${dataISO}.`);
        }
        for (const mis of registroDia.missoes) {
          if (!ehObjetoSimples(mis)) {
            throw new Error(`Missão inválida em ${dataISO}.`);
          }
          if (typeof mis.id !== "string" || !REGEX_ID.test(mis.id)) {
            throw new Error(`ID de missão inválido em ${dataISO}.`);
          }
          if (
            typeof mis.nome !== "string" ||
            mis.nome.trim().length === 0 ||
            mis.nome.trim().length > MAX_MISSAO_NOME_LENGTH
          ) {
            throw new Error(`Nome de missão inválido em ${dataISO}.`);
          }
          if (mis.horario !== undefined && mis.horario !== null) {
            if (typeof mis.horario !== "string" || mis.horario.length > MAX_INTERVALO_LENGTH) {
              throw new Error(`Horário de missão inválido em ${dataISO}.`);
            }
          }
          if (!Array.isArray(mis.colaboradorIds)) {
            throw new Error(`Colaboradores de missão inválidos em ${dataISO}.`);
          }
          for (const cid of mis.colaboradorIds) {
            if (typeof cid !== "string" || !REGEX_ID.test(cid)) {
              throw new Error(`Colaborador inválido em missão de ${dataISO}.`);
            }
          }
          if (mis.coberturas !== undefined && mis.coberturas !== null) {
            if (!ehObjetoSimples(mis.coberturas)) {
              throw new Error(`Coberturas de missão inválidas em ${dataISO}.`);
            }
            for (const [kCid, vCid] of Object.entries(mis.coberturas)) {
              if (!REGEX_ID.test(kCid) || (vCid !== "" && (typeof vCid !== "string" || !REGEX_ID.test(vCid)))) {
                throw new Error(`Cobertura inválida em missão de ${dataISO}.`);
              }
            }
          }
          if (mis.obs !== undefined && mis.obs !== null) {
            if (typeof mis.obs !== "string" || mis.obs.length > MAX_OBS_LENGTH) {
              throw new Error(`Observação de missão inválida em ${dataISO}.`);
            }
          }
        }
      }
    }
  }

  if (dados.configuracoes !== undefined) {
    if (!ehObjetoSimples(dados.configuracoes)) {
      throw new Error('Campo "configuracoes" inválido.');
    }
    if (dados.configuracoes.postos !== undefined) {
      if (!Array.isArray(dados.configuracoes.postos)) {
        throw new Error('Campo "configuracoes.postos" deve ser uma lista.');
      }
      for (const posto of dados.configuracoes.postos) {
        if (
          typeof posto !== "string" ||
          posto.trim().length === 0 ||
          posto.trim().length > MAX_POSTO_LENGTH
        ) {
          throw new Error(`Posto inválido nas configurações: "${String(posto)}".`);
        }
      }
    }
    if (dados.configuracoes.missoes !== undefined) {
      if (!Array.isArray(dados.configuracoes.missoes)) {
        throw new Error('Campo "configuracoes.missoes" deve ser uma lista.');
      }
      for (const missaoNome of dados.configuracoes.missoes) {
        if (
          typeof missaoNome !== "string" ||
          missaoNome.trim().length === 0 ||
          missaoNome.trim().length > MAX_MISSAO_NOME_LENGTH
        ) {
          throw new Error(`Missão inválida nas configurações: "${String(missaoNome)}".`);
        }
      }
    }
    if (
      dados.configuracoes.minimoEquipeDia !== undefined &&
      dados.configuracoes.minimoEquipeDia !== null
    ) {
      const min = dados.configuracoes.minimoEquipeDia;
      if (!Number.isInteger(min) || min < 1 || min > 200) {
        throw new Error("Mínimo de equipe por dia deve ser um inteiro entre 1 e 200.");
      }
    }
  }

  return true;
}

function normalizarDados(dados) {
  const copia = clonar(dados);

  const postosUnicos = [];
  const vistos = new Set();
  const postosBrutos = Array.isArray(copia.configuracoes?.postos) ? copia.configuracoes.postos : [];
  for (const p of postosBrutos) {
    const limpo = p.trim();
    const chave = limpo.toLowerCase();
    if (limpo && !vistos.has(chave)) {
      vistos.add(chave);
      postosUnicos.push(limpo);
    }
  }

  const postosPersonalizados = Boolean(copia.configuracoes?.postosPersonalizados);
  let postosFinais = postosUnicos;
  if (!postosPersonalizados) {
    postosFinais = [...POSTOS_PADRAO_PP];
    for (const p of postosUnicos) {
      if (!postosFinais.some((padrao) => padrao.toLowerCase() === p.toLowerCase())) {
        postosFinais.push(p);
      }
    }
  }

  copia.colaboradores = copia.colaboradores.map((c) => {
    const mensalLimpo = {};
    if (ehObjetoSimples(c.alocacaoMensal)) {
      for (const [mesISO, regMes] of Object.entries(c.alocacaoMensal)) {
        if (!REGEX_MES_ISO.test(mesISO) || !ehObjetoSimples(regMes)) continue;
        const turno =
          typeof regMes.turno === "string" && TURNOS_VALIDOS.includes(regMes.turno)
            ? regMes.turno
            : "";
        const posto = limparPostoSeNomeSetor(regMes.posto);
        if (turno || posto) {
          mensalLimpo[mesISO] = { turno, posto };
        }
      }
    }
    const cargoNorm = typeof c.cargo === "string" && CARGOS_VALIDOS.includes(c.cargo) ? c.cargo : "";
    const ehGestao =
      ehCargoGestao(cargoNorm) || ["x", "y", "z"].includes(String(c.grupoId || "").toLowerCase());
    let profLimpa = normalizarMapaProficiencia(c.proficienciaPostos, Boolean(c.habilitadoCftv));
    if (c.proficienciaInicializada !== true && !ehGestao) {
      profLimpa = preencherDominaPadraoExistente(profLimpa, postosFinais);
    }
    const prefsLimpas = normalizarPostosPreferenciais(c.postosPreferenciais, profLimpa);
    for (const pPref of prefsLimpas) {
      const chPref = normalizarChavePostoSimples(pPref);
      if (!Object.keys(profLimpa).some((k) => normalizarChavePostoSimples(k) === chPref)) {
        profLimpa[pPref] = "domina";
      }
    }
    const habCftv = derivarHabilitadoCftv(profLimpa, Boolean(c.habilitadoCftv));
    return {
      id: c.id,
      nome: c.nome.trim(),
      matricula: typeof c.matricula === "string" ? c.matricula.trim() : "",
      cargo: cargoNorm,
      grupoId: c.grupoId,
      turnoPadrao:
        typeof c.turnoPadrao === "string" && TURNOS_VALIDOS.includes(c.turnoPadrao)
          ? c.turnoPadrao
          : "",
      postoPadrao: limparPostoSeNomeSetor(c.postoPadrao),
      habilitadoCftv: habCftv,
      proficienciaPostos: profLimpa,
      postosPreferenciais: prefsLimpas,
      proficienciaInicializada: true,
      alocacaoMensal: mensalLimpo,
      ativo: Boolean(c.ativo),
    };
  });

  if (!copia.excecoes) copia.excecoes = {};
  for (const mapa of Object.values(copia.excecoes)) {
    for (const reg of Object.values(mapa)) {
      if (reg.trocaId === undefined) reg.trocaId = null;
    }
  }

  if (!copia.escalaDiaria) copia.escalaDiaria = {};
  for (const [dataISO, dia] of Object.entries(copia.escalaDiaria)) {
    const alocacoesLimpas = {};
    if (dia.alocacoes) {
      for (const [cId, aloc] of Object.entries(dia.alocacoes)) {
        const regLimpo = {
          turno: aloc.turno,
          posto: typeof aloc.posto === "string" ? aloc.posto.trim() : "",
          obs: typeof aloc.obs === "string" ? aloc.obs.trim() : "",
        };
        if (typeof aloc.horario === "string" && HORARIOS_ESPECIAIS_IDS.includes(aloc.horario)) {
          regLimpo.horario = aloc.horario;
        }
        if (typeof aloc.intervalo === "string" && aloc.intervalo.trim().length > 0) {
          regLimpo.intervalo = aloc.intervalo.trim().slice(0, MAX_INTERVALO_LENGTH);
        }
        alocacoesLimpas[cId] = regLimpo;
      }
    }
    const obsGeral = typeof dia.observacaoGeral === "string" ? dia.observacaoGeral.trim() : "";
    const missoesLimpas = [];
    if (Array.isArray(dia.missoes)) {
      for (const mis of dia.missoes) {
        if (!ehObjetoSimples(mis)) continue;
        const nomeMis = typeof mis.nome === "string" ? mis.nome.trim().slice(0, MAX_MISSAO_NOME_LENGTH) : "";
        if (!nomeMis) continue;
        const idsUnicos = Array.from(
          new Set((Array.isArray(mis.colaboradorIds) ? mis.colaboradorIds : []).filter((id) => typeof id === "string" && REGEX_ID.test(id))),
        );
        if (idsUnicos.length === 0) continue;
        const idsSet = new Set(idsUnicos);
        const coberturasLimpas = {};
        if (ehObjetoSimples(mis.coberturas)) {
          for (const [kCid, vCid] of Object.entries(mis.coberturas)) {
            if (idsSet.has(kCid) && typeof vCid === "string" && REGEX_ID.test(vCid) && vCid !== kCid) {
              coberturasLimpas[kCid] = vCid;
            }
          }
        }
        missoesLimpas.push({
          id: typeof mis.id === "string" && REGEX_ID.test(mis.id) ? mis.id : gerarMissaoId(),
          nome: nomeMis,
          horario:
            typeof mis.horario === "string" && mis.horario.trim().length > 0
              ? mis.horario.trim().slice(0, MAX_INTERVALO_LENGTH)
              : HORARIO_MISSAO_PADRAO,
          colaboradorIds: idsUnicos,
          coberturas: coberturasLimpas,
          obs: typeof mis.obs === "string" ? mis.obs.trim().slice(0, MAX_OBS_LENGTH) : "",
        });
      }
    }
    if (Object.keys(alocacoesLimpas).length === 0 && obsGeral.length === 0 && missoesLimpas.length === 0) {
      delete copia.escalaDiaria[dataISO];
    } else {
      const regFinal = {
        alocacoes: alocacoesLimpas,
        observacaoGeral: obsGeral,
      };
      if (missoesLimpas.length > 0) {
        regFinal.missoes = missoesLimpas;
      }
      copia.escalaDiaria[dataISO] = regFinal;
    }
  }

  const missoesCatalogoLimpas = [];
  const missoesVistas = new Set();
  for (const m of Array.isArray(copia.configuracoes?.missoes) ? copia.configuracoes.missoes : []) {
    if (typeof m !== "string") continue;
    const limpo = m.trim().slice(0, MAX_MISSAO_NOME_LENGTH);
    if (!limpo) continue;
    const chave = limpo.toLowerCase();
    if (missoesVistas.has(chave)) continue;
    missoesVistas.add(chave);
    missoesCatalogoLimpas.push(limpo);
  }

  copia.configuracoes = {
    postos: postosFinais,
    postosPersonalizados,
    missoes: missoesCatalogoLimpas,
    minimoEquipeDia:
      typeof copia.configuracoes?.minimoEquipeDia === "number"
        ? copia.configuracoes.minimoEquipeDia
        : null,
  };

  return copia;
}

/**
 * Carrega dados do armazenamento local.
 * Se corrompido ou versão desconhecida, retorna bloqueado=true SEM sobrescrever o conteúdo existente.
 */
export function carregarDadosLocais(storage, gruposValidosIds = null) {
  if (!storage || typeof storage.getItem !== "function") {
    return {
      ok: false,
      bloqueado: false,
      dados: criarDadosVazios(),
      erro: "Armazenamento local indisponível neste navegador.",
    };
  }

  let bruto = null;
  try {
    bruto = storage.getItem(CHAVE_STORAGE);
  } catch {
    return {
      ok: false,
      bloqueado: false,
      dados: criarDadosVazios(),
      erro: "Não foi possível ler o armazenamento local.",
    };
  }

  if (bruto === null || bruto === "") {
    return {
      ok: true,
      bloqueado: false,
      dados: criarDadosVazios(),
      erro: null,
    };
  }

  try {
    const analisado = JSON.parse(bruto);
    validarDadosArmazenados(analisado, gruposValidosIds);
    return {
      ok: true,
      bloqueado: false,
      dados: normalizarDados(analisado),
      erro: null,
    };
  } catch (erro) {
    return {
      ok: false,
      bloqueado: true,
      dados: criarDadosVazios(),
      erro: `Os dados locais salvos estão corrompidos ou em versão incompatível (${erro instanceof Error ? erro.message : "erro desconhecido"}). Nada foi sobrescrito automaticamente.`,
    };
  }
}

/**
 * Grava um snapshot validado no armazenamento local de forma atômica.
 */
export function salvarDadosLocais(storage, dados, opcoes = {}) {
  const { bloqueado = false, permitirSobrescreverBloqueado = false, gruposValidosIds = null } =
    opcoes;

  if (bloqueado && !permitirSobrescreverBloqueado) {
    throw new Error(
      "Gravação bloqueada porque existem dados locais corrompidos ou incompatíveis. Use Configurações para apagar os dados ou importar um backup válido.",
    );
  }

  validarDadosArmazenados(dados, gruposValidosIds);
  const normalizado = normalizarDados(dados);
  const serializado = JSON.stringify(normalizado);

  if (!storage || typeof storage.setItem !== "function") {
    throw new Error("Armazenamento local indisponível para gravação.");
  }

  try {
    storage.setItem(CHAVE_STORAGE, serializado);
  } catch {
    throw new Error(
      "Não foi possível salvar no armazenamento local (espaço cheio ou bloqueado pelo navegador).",
    );
  }

  return normalizado;
}

/**
 * Remove a chave de dados locais (usado em "Apagar todos os dados locais").
 */
export function apagarDadosLocais(storage) {
  if (storage && typeof storage.removeItem === "function") {
    try {
      storage.removeItem(CHAVE_STORAGE);
    } catch {
      throw new Error("Não foi possível apagar os dados do armazenamento local.");
    }
  }
  return criarDadosVazios();
}

/* =========================================================
   CRUD DE COLABORADORES
   ========================================================= */

export function adicionarColaborador(
  storage,
  dadosAtuais,
  {
    nome,
    matricula = "",
    cargo = "",
    grupoId,
    turnoPadrao = "",
    postoPadrao = "",
    habilitadoCftv = false,
    proficienciaPostos = null,
    postosPreferenciais = null,
    gruposValidosIds = null,
    bloqueado = false,
  },
) {
  const nomeLimpo = String(nome || "").trim();
  if (!nomeLimpo) {
    throw new Error("Informe o nome do colaborador.");
  }
  if (nomeLimpo.length > MAX_NOME_LENGTH) {
    throw new Error(`O nome deve ter no máximo ${MAX_NOME_LENGTH} caracteres.`);
  }
  const matriculaLimpa = String(matricula || "").trim();
  if (matriculaLimpa.length > MAX_MATRICULA_LENGTH) {
    throw new Error(`A matrícula deve ter no máximo ${MAX_MATRICULA_LENGTH} caracteres.`);
  }
  const cargoLimpo = String(cargo || "").trim();
  if (cargoLimpo !== "" && !CARGOS_VALIDOS.includes(cargoLimpo)) {
    throw new Error("Selecione um cargo válido de Prevenção de Perdas.");
  }
  if (Array.isArray(gruposValidosIds) && !gruposValidosIds.includes(grupoId)) {
    throw new Error("Selecione um grupo válido de Prevenção de Perdas.");
  }
  const turnoLimpo = String(turnoPadrao || "").trim();
  if (turnoLimpo !== "" && !TURNOS_VALIDOS.includes(turnoLimpo)) {
    throw new Error("Selecione um turno padrão válido ou deixe não selecionado.");
  }
  const postoLimpo = limparPostoSeNomeSetor(postoPadrao);
  if (postoLimpo.length > MAX_POSTO_LENGTH) {
    throw new Error(`O posto mensal deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
  }

  const profNorm = normalizarMapaProficiencia(proficienciaPostos, Boolean(habilitadoCftv));
  const prefsNorm = normalizarPostosPreferenciais(postosPreferenciais, profNorm);
  for (const pPref of prefsNorm) {
    const chPref = normalizarChavePostoSimples(pPref);
    if (!Object.keys(profNorm).some((k) => normalizarChavePostoSimples(k) === chPref)) {
      profNorm[pPref] = "domina";
    }
  }
  const habCftvFinal = derivarHabilitadoCftv(profNorm, Boolean(habilitadoCftv));

  const proximo = clonar(dadosAtuais);
  const novo = {
    id: gerarColaboradorId(),
    nome: nomeLimpo,
    matricula: matriculaLimpa,
    cargo: cargoLimpo,
    grupoId,
    turnoPadrao: turnoLimpo,
    postoPadrao: postoLimpo,
    habilitadoCftv: habCftvFinal,
    proficienciaPostos: profNorm,
    postosPreferenciais: prefsNorm,
    proficienciaInicializada: true,
    alocacaoMensal: {},
    ativo: true,
  };
  proximo.colaboradores.push(novo);
  return {
    dados: salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds }),
    colaborador: novo,
  };
}

export function atualizarColaborador(
  storage,
  dadosAtuais,
  {
    colaboradorId,
    nome,
    matricula,
    cargo,
    grupoId,
    turnoPadrao,
    postoPadrao,
    habilitadoCftv,
    proficienciaPostos,
    postosPreferenciais,
    ativo,
    gruposValidosIds = null,
    bloqueado = false,
  },
) {
  const proximo = clonar(dadosAtuais);
  const alvo = proximo.colaboradores.find((c) => c.id === colaboradorId);
  if (!alvo) {
    throw new Error("Colaborador não encontrado.");
  }

  if (nome !== undefined) {
    const nomeLimpo = String(nome).trim();
    if (!nomeLimpo) throw new Error("Informe o nome do colaborador.");
    if (nomeLimpo.length > MAX_NOME_LENGTH) {
      throw new Error(`O nome deve ter no máximo ${MAX_NOME_LENGTH} caracteres.`);
    }
    alvo.nome = nomeLimpo;
  }
  if (matricula !== undefined) {
    const matriculaLimpa = String(matricula || "").trim();
    if (matriculaLimpa.length > MAX_MATRICULA_LENGTH) {
      throw new Error(`A matrícula deve ter no máximo ${MAX_MATRICULA_LENGTH} caracteres.`);
    }
    alvo.matricula = matriculaLimpa;
  }
  if (cargo !== undefined) {
    const cargoLimpo = String(cargo || "").trim();
    if (cargoLimpo !== "" && !CARGOS_VALIDOS.includes(cargoLimpo)) {
      throw new Error("Selecione um cargo válido de Prevenção de Perdas.");
    }
    alvo.cargo = cargoLimpo;
  }
  if (grupoId !== undefined) {
    if (Array.isArray(gruposValidosIds) && !gruposValidosIds.includes(grupoId)) {
      throw new Error("Selecione um grupo válido de Prevenção de Perdas.");
    }
    alvo.grupoId = grupoId;
  }
  if (turnoPadrao !== undefined) {
    const turnoLimpo = String(turnoPadrao || "").trim();
    if (turnoLimpo !== "" && !TURNOS_VALIDOS.includes(turnoLimpo)) {
      throw new Error("Selecione um turno padrão válido ou deixe não selecionado.");
    }
    alvo.turnoPadrao = turnoLimpo;
  }
  if (postoPadrao !== undefined) {
    const postoLimpo = limparPostoSeNomeSetor(postoPadrao);
    if (postoLimpo.length > MAX_POSTO_LENGTH) {
      throw new Error(`O posto mensal deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
    }
    alvo.postoPadrao = postoLimpo;
  }
  if (proficienciaPostos !== undefined) {
    const mapaLimpo = normalizarMapaProficiencia(proficienciaPostos, false);
    if (habilitadoCftv === true && !Object.keys(mapaLimpo).some((k) => k.toLowerCase() === "cftv")) {
      mapaLimpo.CFTV = "domina";
    }
    alvo.proficienciaPostos = mapaLimpo;
    alvo.habilitadoCftv = derivarHabilitadoCftv(
      mapaLimpo,
      habilitadoCftv !== undefined ? Boolean(habilitadoCftv) : false,
    );
  } else if (habilitadoCftv !== undefined) {
    alvo.habilitadoCftv = Boolean(habilitadoCftv);
    if (!ehObjetoSimples(alvo.proficienciaPostos)) alvo.proficienciaPostos = {};
    const chaveCftv = Object.keys(alvo.proficienciaPostos).find((k) => k.toLowerCase() === "cftv");
    if (alvo.habilitadoCftv) {
      alvo.proficienciaPostos[chaveCftv || "CFTV"] = "domina";
    } else if (chaveCftv && alvo.proficienciaPostos[chaveCftv] === "domina") {
      delete alvo.proficienciaPostos[chaveCftv];
    }
  }
  if (postosPreferenciais !== undefined) {
    alvo.postosPreferenciais = normalizarPostosPreferenciais(
      postosPreferenciais,
      alvo.proficienciaPostos,
    );
    for (const pPref of alvo.postosPreferenciais) {
      const chPref = normalizarChavePostoSimples(pPref);
      if (
        !Object.keys(alvo.proficienciaPostos || {}).some(
          (k) => normalizarChavePostoSimples(k) === chPref,
        )
      ) {
        if (!ehObjetoSimples(alvo.proficienciaPostos)) alvo.proficienciaPostos = {};
        alvo.proficienciaPostos[pPref] = "domina";
        if (chPref === "cftv") alvo.habilitadoCftv = true;
      }
    }
  } else {
    alvo.postosPreferenciais = normalizarPostosPreferenciais(
      alvo.postosPreferenciais,
      alvo.proficienciaPostos,
    );
  }
  if (ativo !== undefined) {
    alvo.ativo = Boolean(ativo);
  }

  return salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
}

/**
 * Define ou limpa a proficiência de um colaborador em um único posto (1 clique na matriz).
 * nivel: "domina" | "treinamento" | "nao_apto" | "" (limpa).
 */
export function salvarProficienciaPosto(
  storage,
  dadosAtuais,
  { colaboradorId, posto, nivel = "", gruposValidosIds = null, bloqueado = false },
) {
  const postoLimpo = limparPostoSeNomeSetor(posto);
  if (!postoLimpo) {
    throw new Error("Informe um posto válido.");
  }
  if (postoLimpo.length > MAX_POSTO_LENGTH) {
    throw new Error(`Posto deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
  }
  const nivelLimpo = String(nivel || "").trim();
  if (nivelLimpo !== "" && !NIVEIS_PROFICIENCIA_VALIDOS.includes(nivelLimpo)) {
    throw new Error("Nível de proficiência inválido.");
  }

  const proximo = clonar(dadosAtuais);
  const alvo = proximo.colaboradores.find((c) => c.id === colaboradorId);
  if (!alvo) {
    throw new Error("Colaborador não encontrado.");
  }

  const mapa = ehObjetoSimples(alvo.proficienciaPostos) ? { ...alvo.proficienciaPostos } : {};
  const chaveNorm = postoLimpo.toLowerCase();
  for (const k of Object.keys(mapa)) {
    if (k.trim().toLowerCase() === chaveNorm) {
      delete mapa[k];
    }
  }
  if (nivelLimpo) {
    mapa[postoLimpo] = nivelLimpo;
  }

  alvo.proficienciaPostos = mapa;
  if (nivelLimpo !== "domina") {
    // Se saiu de "domina", remove também da lista de preferenciais
    alvo.postosPreferenciais = (Array.isArray(alvo.postosPreferenciais) ? alvo.postosPreferenciais : [])
      .filter((p) => normalizarChavePostoSimples(p) !== normalizarChavePostoSimples(postoLimpo));
  }
  if (chaveNorm === "cftv") {
    alvo.habilitadoCftv = nivelLimpo === "domina";
  }

  return salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
}

/**
 * Alterna (marca/desmarca) um posto como preferencial para o colaborador.
 * Ao marcar como preferencial, garante automaticamente o nível "domina" nesse posto.
 */
export function alternarPostoPreferencial(
  storage,
  dadosAtuais,
  { colaboradorId, posto, gruposValidosIds = null, bloqueado = false },
) {
  const postoLimpo = limparPostoSeNomeSetor(posto);
  if (!postoLimpo) {
    throw new Error("Informe um posto válido.");
  }
  const chaveAlvo = normalizarChavePostoSimples(postoLimpo);
  if (chaveAlvo === "gestao") {
    throw new Error("O posto Gestão não utiliza marcação operacional de preferência.");
  }

  const proximo = clonar(dadosAtuais);
  const alvo = proximo.colaboradores.find((c) => c.id === colaboradorId);
  if (!alvo) {
    throw new Error("Colaborador não encontrado.");
  }

  const atuais = Array.isArray(alvo.postosPreferenciais) ? [...alvo.postosPreferenciais] : [];
  const jaPref = atuais.some((p) => normalizarChavePostoSimples(p) === chaveAlvo);

  if (jaPref) {
    alvo.postosPreferenciais = atuais.filter((p) => normalizarChavePostoSimples(p) !== chaveAlvo);
  } else {
    alvo.postosPreferenciais = [...atuais, postoLimpo];
    const mapa = ehObjetoSimples(alvo.proficienciaPostos) ? { ...alvo.proficienciaPostos } : {};
    for (const k of Object.keys(mapa)) {
      if (normalizarChavePostoSimples(k) === chaveAlvo) {
        delete mapa[k];
      }
    }
    mapa[postoLimpo] = "domina";
    alvo.proficienciaPostos = mapa;
    if (chaveAlvo === "cftv") {
      alvo.habilitadoCftv = true;
    }
  }

  return salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
}

export function alternarAtivoColaborador(
  storage,
  dadosAtuais,
  { colaboradorId, ativo, gruposValidosIds = null, bloqueado = false },
) {
  return atualizarColaborador(storage, dadosAtuais, {
    colaboradorId,
    ativo: Boolean(ativo),
    gruposValidosIds,
    bloqueado,
  });
}

/**
 * Exclui permanentemente um colaborador e limpa suas exceções e alocações diárias.
 */
export function excluirColaborador(
  storage,
  dadosAtuais,
  { colaboradorId, gruposValidosIds = null, bloqueado = false },
) {
  const existe = dadosAtuais.colaboradores.some((c) => c.id === colaboradorId);
  if (!existe) {
    throw new Error("Colaborador não encontrado.");
  }

  const proximo = clonar(dadosAtuais);
  proximo.colaboradores = proximo.colaboradores.filter((c) => c.id !== colaboradorId);
  delete proximo.excecoes[colaboradorId];

  for (const [dataISO, regDia] of Object.entries(proximo.escalaDiaria || {})) {
    if (regDia.alocacoes && Object.prototype.hasOwnProperty.call(regDia.alocacoes, colaboradorId)) {
      delete regDia.alocacoes[colaboradorId];
    }
    if (Array.isArray(regDia.missoes)) {
      regDia.missoes = regDia.missoes
        .map((mis) => {
          const novosIds = (mis.colaboradorIds || []).filter((id) => id !== colaboradorId);
          const novasCob = {};
          for (const [kCid, vCid] of Object.entries(mis.coberturas || {})) {
            if (kCid !== colaboradorId && vCid !== colaboradorId && novosIds.includes(kCid)) {
              novasCob[kCid] = vCid;
            }
          }
          return { ...mis, colaboradorIds: novosIds, coberturas: novasCob };
        })
        .filter((mis) => mis.colaboradorIds.length > 0);
      if (regDia.missoes.length === 0) delete regDia.missoes;
    }
    if (
      Object.keys(regDia.alocacoes || {}).length === 0 &&
      !(regDia.observacaoGeral && regDia.observacaoGeral.trim()) &&
      (!Array.isArray(regDia.missoes) || regDia.missoes.length === 0)
    ) {
      delete proximo.escalaDiaria[dataISO];
    }
  }

  return salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
}

/**
 * Define ou atualiza turno e/ou posto mensal (AAAA-MM) para um colaborador.
 * Se turno e posto ficarem vazios, remove a definição daquele mês.
 */
export function salvarAlocacaoMensal(
  storage,
  dadosAtuais,
  {
    colaboradorId,
    mesISO,
    turno = "",
    posto = "",
    gruposValidosIds = null,
    bloqueado = false,
  },
) {
  if (typeof mesISO !== "string" || !REGEX_MES_ISO.test(mesISO)) {
    throw new Error("Informe um mês válido no formato AAAA-MM.");
  }
  const turnoLimpo = String(turno || "").trim();
  if (turnoLimpo !== "" && !TURNOS_VALIDOS.includes(turnoLimpo)) {
    throw new Error("Selecione um turno mensal válido ou deixe no padrão.");
  }
  const postoLimpo = String(posto || "").trim();
  if (postoLimpo.length > MAX_POSTO_LENGTH) {
    throw new Error(`O posto mensal deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  const alvo = proximo.colaboradores.find((c) => c.id === colaboradorId);
  if (!alvo) {
    throw new Error("Colaborador não encontrado.");
  }
  if (!ehObjetoSimples(alvo.alocacaoMensal)) {
    alvo.alocacaoMensal = {};
  }

  if (!turnoLimpo && !postoLimpo) {
    delete alvo.alocacaoMensal[mesISO];
  } else {
    alvo.alocacaoMensal[mesISO] = {
      turno: turnoLimpo,
      posto: postoLimpo,
    };
  }

  return salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
}

export function removerAlocacaoMensal(
  storage,
  dadosAtuais,
  { colaboradorId, mesISO, gruposValidosIds = null, bloqueado = false },
) {
  return salvarAlocacaoMensal(storage, dadosAtuais, {
    colaboradorId,
    mesISO,
    turno: "",
    posto: "",
    gruposValidosIds,
    bloqueado,
  });
}

/**
 * Importa em lote colaboradores analisados do Excel/CSV de forma atômica.
 * modo: "mesclar" (atualiza existentes e adiciona novos) ou "apenas_novos".
 */
export function importarListaColaboradores(
  storage,
  dadosAtuais,
  { itens = [], modo = "mesclar", gruposValidosIds = null, bloqueado = false },
) {
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new Error("Nenhum colaborador para importar.");
  }

  const proximo = clonar(dadosAtuais);
  let adicionados = 0;
  let atualizados = 0;
  let ignorados = 0;

  for (const item of itens) {
    const nomeLimpo = String(item.nome || "").trim().slice(0, MAX_NOME_LENGTH);
    if (!nomeLimpo) continue;

    const matLimpa = String(item.matricula || "").trim().slice(0, MAX_MATRICULA_LENGTH);
    const cargoLimpo = CARGOS_VALIDOS.includes(item.cargo) ? item.cargo : "";
    const grupoId =
      Array.isArray(gruposValidosIds) && !gruposValidosIds.includes(item.grupoId)
        ? gruposValidosIds[0]
        : item.grupoId || "d1";
    const turnoPadrao = TURNOS_VALIDOS.includes(item.turnoPadrao) ? item.turnoPadrao : "";
    const postoLimpo = limparPostoSeNomeSetor(item.postoPadrao).slice(0, MAX_POSTO_LENGTH);

    const existente = item.existenteId
      ? proximo.colaboradores.find((c) => c.id === item.existenteId)
      : null;

    if (existente) {
      if (modo === "apenas_novos") {
        ignorados += 1;
        continue;
      }
      existente.nome = nomeLimpo;
      if (matLimpa) existente.matricula = matLimpa;
      if (cargoLimpo) existente.cargo = cargoLimpo;
      if (!item.grupoPendente) existente.grupoId = grupoId;
      if (item.turnoPadrao) existente.turnoPadrao = turnoPadrao;
      if (postoLimpo) existente.postoPadrao = postoLimpo;
      existente.ativo = true;
      atualizados += 1;
    } else {
      proximo.colaboradores.push({
        id: gerarColaboradorId(),
        nome: nomeLimpo,
        matricula: matLimpa,
        cargo: cargoLimpo,
        grupoId,
        turnoPadrao,
        postoPadrao: postoLimpo,
        habilitadoCftv: false,
        proficienciaPostos: {},
        postosPreferenciais: [],
        proficienciaInicializada: true,
        alocacaoMensal: {},
        ativo: true,
      });
      adicionados += 1;
    }
  }

  const salvo = salvarDadosLocais(storage, proximo, { bloqueado, gruposValidosIds });
  return {
    dados: salvo,
    resumo: { adicionados, atualizados, ignorados },
  };
}

/* =========================================================
   EXCEÇÕES, PERÍODOS E TROCA DE FOLGA POR COLABORADOR
   ========================================================= */

export function encontrarParceiroTroca(excecoesColab, dataISO, trocaId) {
  if (!trocaId || !excecoesColab) return null;
  for (const [outraData, reg] of Object.entries(excecoesColab)) {
    if (outraData !== dataISO && reg && reg.trocaId === trocaId) {
      return { data: outraData, excecao: reg };
    }
  }
  return null;
}

export function detectarConflitosPeriodo(dados, colaboradorId, inicioISO, fimISO = inicioISO) {
  const datas = listarDatasNoPeriodo(inicioISO, fimISO);
  const excecoesColab = (dados.excecoes && dados.excecoes[colaboradorId]) || {};
  const conflitos = [];

  for (const data of datas) {
    if (Object.prototype.hasOwnProperty.call(excecoesColab, data)) {
      const excecao = excecoesColab[data];
      const parceiro = excecao.trocaId
        ? encontrarParceiroTroca(excecoesColab, data, excecao.trocaId)
        : null;
      conflitos.push({
        data,
        excecao: { ...excecao },
        parceiroTrocaData: parceiro ? parceiro.data : null,
      });
    }
  }

  return { datas, conflitos };
}

export function salvarExcecaoPeriodo(
  storage,
  dadosAtuais,
  {
    colaboradorId,
    inicioISO,
    fimISO = inicioISO,
    tipo,
    obs = "",
    confirmarSubstituicao = false,
    bloqueado = false,
  },
) {
  if (!dadosAtuais.colaboradores.some((c) => c.id === colaboradorId)) {
    throw new Error("Colaborador não encontrado.");
  }
  if (!TIPOS_EXCECAO_VALIDOS.includes(tipo)) {
    throw new Error(`Tipo de exceção inválido: "${String(tipo)}".`);
  }
  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const { datas, conflitos } = detectarConflitosPeriodo(
    dadosAtuais,
    colaboradorId,
    inicioISO,
    fimISO,
  );
  if (conflitos.length > 0 && !confirmarSubstituicao) {
    throw new Error(
      "Existem conflitos com exceções já cadastradas. Confirme a substituição antes de salvar.",
    );
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.excecoes[colaboradorId]) {
    proximo.excecoes[colaboradorId] = {};
  }

  for (const conflito of conflitos) {
    if (conflito.parceiroTrocaData) {
      delete proximo.excecoes[colaboradorId][conflito.parceiroTrocaData];
    }
  }

  for (const data of datas) {
    proximo.excecoes[colaboradorId][data] = {
      tipo,
      obs: obsLimpa,
      trocaId: null,
    };
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function criarTrocaFolga(
  storage,
  dadosAtuais,
  { colaboradorId, grupo, feriados = {}, dataFolga, dataTrabalho, obs = "", bloqueado = false },
) {
  paraTimestampUTC(dataFolga);
  paraTimestampUTC(dataTrabalho);

  if (!dadosAtuais.colaboradores.some((c) => c.id === colaboradorId)) {
    throw new Error("Colaborador não encontrado.");
  }
  if (!grupo) {
    throw new Error("Grupo do colaborador não encontrado.");
  }
  if (dataFolga === dataTrabalho) {
    throw new Error("As duas datas da troca precisam ser diferentes.");
  }

  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const excecoesColab = (dadosAtuais.excecoes && dadosAtuais.excecoes[colaboradorId]) || {};
  if (Object.prototype.hasOwnProperty.call(excecoesColab, dataFolga)) {
    throw new Error(
      `A data ${dataFolga} já possui uma exceção cadastrada. Remova ou resolva o conflito antes de trocar.`,
    );
  }
  if (Object.prototype.hasOwnProperty.call(excecoesColab, dataTrabalho)) {
    throw new Error(
      `A data ${dataTrabalho} já possui uma exceção cadastrada. Remova ou resolva o conflito antes de trocar.`,
    );
  }

  const infoFolga = resolverDia(dataFolga, grupo, feriados, excecoesColab);
  if (infoFolga.situacao !== "folga") {
    throw new Error("A primeira data deve ser um dia de folga para o colaborador.");
  }

  const infoTrabalho = resolverDia(dataTrabalho, grupo, feriados, excecoesColab);
  if (infoTrabalho.situacao !== "trabalho") {
    throw new Error("A segunda data deve ser um dia de trabalho para o colaborador.");
  }

  const trocaId = gerarTrocaId();
  const proximo = clonar(dadosAtuais);
  if (!proximo.excecoes[colaboradorId]) {
    proximo.excecoes[colaboradorId] = {};
  }

  proximo.excecoes[colaboradorId][dataFolga] = {
    tipo: "trabalho_extra",
    obs: obsLimpa,
    trocaId,
  };
  proximo.excecoes[colaboradorId][dataTrabalho] = {
    tipo: "folga_extra",
    obs: obsLimpa,
    trocaId,
  };

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function editarTrocaFolga(
  storage,
  dadosAtuais,
  {
    colaboradorId,
    grupo,
    feriados = {},
    trocaId,
    novaDataFolga,
    novaDataTrabalho,
    obs = "",
    bloqueado = false,
  },
) {
  paraTimestampUTC(novaDataFolga);
  paraTimestampUTC(novaDataTrabalho);

  if (!trocaId) {
    throw new Error("trocaId obrigatório para editar troca.");
  }
  if (novaDataFolga === novaDataTrabalho) {
    throw new Error("As duas datas da troca precisam ser diferentes.");
  }

  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  const excecoesColab = proximo.excecoes[colaboradorId] || {};
  const datasAntigas = Object.entries(excecoesColab)
    .filter(([, reg]) => reg && reg.trocaId === trocaId)
    .map(([data]) => data);

  if (datasAntigas.length !== 2) {
    throw new Error("Troca original não encontrada ou inconsistente.");
  }

  for (const d of datasAntigas) {
    delete excecoesColab[d];
  }

  if (Object.prototype.hasOwnProperty.call(excecoesColab, novaDataFolga)) {
    throw new Error(`A data ${novaDataFolga} já possui outra exceção cadastrada.`);
  }
  if (Object.prototype.hasOwnProperty.call(excecoesColab, novaDataTrabalho)) {
    throw new Error(`A data ${novaDataTrabalho} já possui outra exceção cadastrada.`);
  }

  const infoFolga = resolverDia(novaDataFolga, grupo, feriados, excecoesColab);
  if (infoFolga.situacao !== "folga") {
    throw new Error("A primeira data deve ser um dia de folga para o colaborador.");
  }

  const infoTrabalho = resolverDia(novaDataTrabalho, grupo, feriados, excecoesColab);
  if (infoTrabalho.situacao !== "trabalho") {
    throw new Error("A segunda data deve ser um dia de trabalho para o colaborador.");
  }

  excecoesColab[novaDataFolga] = {
    tipo: "trabalho_extra",
    obs: obsLimpa,
    trocaId,
  };
  excecoesColab[novaDataTrabalho] = {
    tipo: "folga_extra",
    obs: obsLimpa,
    trocaId,
  };
  proximo.excecoes[colaboradorId] = excecoesColab;

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function removerExcecao(
  storage,
  dadosAtuais,
  { colaboradorId, dataISO, bloqueado = false },
) {
  paraTimestampUTC(dataISO);
  const proximo = clonar(dadosAtuais);
  const excecoesColab = proximo.excecoes[colaboradorId];
  if (!excecoesColab || !Object.prototype.hasOwnProperty.call(excecoesColab, dataISO)) {
    return dadosAtuais;
  }

  const alvo = excecoesColab[dataISO];
  delete excecoesColab[dataISO];

  if (alvo.trocaId) {
    for (const [outraData, reg] of Object.entries(excecoesColab)) {
      if (reg && reg.trocaId === alvo.trocaId) {
        delete excecoesColab[outraData];
      }
    }
  }

  if (Object.keys(excecoesColab).length === 0) {
    delete proximo.excecoes[colaboradorId];
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function removerPeriodoExcecoes(
  storage,
  dadosAtuais,
  { colaboradorId, datas = [], bloqueado = false },
) {
  const proximo = clonar(dadosAtuais);
  const excecoesColab = proximo.excecoes[colaboradorId];
  if (!excecoesColab || !Array.isArray(datas) || datas.length === 0) {
    return dadosAtuais;
  }

  for (const dataISO of datas) {
    paraTimestampUTC(dataISO);
    const alvo = excecoesColab[dataISO];
    if (!alvo) continue;
    delete excecoesColab[dataISO];
    if (alvo.trocaId) {
      for (const [outraData, reg] of Object.entries(excecoesColab)) {
        if (reg && reg.trocaId === alvo.trocaId) {
          delete excecoesColab[outraData];
        }
      }
    }
  }

  if (Object.keys(excecoesColab).length === 0) {
    delete proximo.excecoes[colaboradorId];
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/* =========================================================
   ESCALA DIÁRIA (AJUSTES PONTUAIS DE TURNO, POSTO E OBS)
   ========================================================= */

export function salvarAlocacaoDia(
  storage,
  dadosAtuais,
  {
    dataISO,
    colaboradorId,
    turno = "",
    posto = "",
    obs = "",
    horario = "",
    intervalo = "",
    bloqueado = false,
  },
) {
  paraTimestampUTC(dataISO);
  const turnoLimpo = String(turno || "").trim();
  if (turnoLimpo !== "" && !TURNOS_VALIDOS.includes(turnoLimpo)) {
    throw new Error("Turno inválido para alocação.");
  }
  const postoLimpo = limparPostoSeNomeSetor(posto);
  if (postoLimpo.length > MAX_POSTO_LENGTH) {
    throw new Error(`Posto deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
  }
  const obsLimpa = String(obs || "").trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }
  const horarioLimpo = String(horario || "").trim();
  if (horarioLimpo !== "" && !HORARIOS_ESPECIAIS_IDS.includes(horarioLimpo)) {
    throw new Error("Horário inválido para alocação.");
  }
  const intervaloLimpo = String(intervalo || "").trim();
  if (intervaloLimpo.length > MAX_INTERVALO_LENGTH) {
    throw new Error(`Intervalo deve ter no máximo ${MAX_INTERVALO_LENGTH} caracteres.`);
  }

  const colab = dadosAtuais.colaboradores.find((c) => c.id === colaboradorId);
  if (!colab) {
    throw new Error("Colaborador não encontrado.");
  }

  if (horarioLimpo === HORARIO_ABERTURA_0700_ID) {
    if (turnoLimpo !== "abertura") {
      throw new Error("A entrada às 07:00 só pode ser atribuída no turno da Abertura.");
    }
    if (!ehElegivelAbertura0700(colab)) {
      throw new Error(
        "A entrada às 07:00 exige no mínimo Prevenção Nível 2 ou cargo de Gestão.",
      );
    }
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.escalaDiaria[dataISO]) {
    proximo.escalaDiaria[dataISO] = { alocacoes: {}, observacaoGeral: "" };
  }

  const vazio =
    turnoLimpo === "" &&
    postoLimpo === "" &&
    obsLimpa.length === 0 &&
    horarioLimpo === "" &&
    intervaloLimpo === "";

  if (vazio) {
    delete proximo.escalaDiaria[dataISO].alocacoes[colaboradorId];
  } else {
    const regNovo = {
      turno: turnoLimpo,
      posto: postoLimpo,
      obs: obsLimpa,
    };
    if (horarioLimpo) {
      regNovo.horario = horarioLimpo;
    }
    if (intervaloLimpo) {
      regNovo.intervalo = intervaloLimpo;
    }
    proximo.escalaDiaria[dataISO].alocacoes[colaboradorId] = regNovo;
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function limparAlocacaoDia(
  storage,
  dadosAtuais,
  { dataISO, colaboradorId, bloqueado = false },
) {
  paraTimestampUTC(dataISO);
  const proximo = clonar(dadosAtuais);
  if (proximo.escalaDiaria[dataISO]?.alocacoes) {
    delete proximo.escalaDiaria[dataISO].alocacoes[colaboradorId];
  }
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function salvarObservacaoDia(
  storage,
  dadosAtuais,
  { dataISO, observacaoGeral = "", bloqueado = false },
) {
  paraTimestampUTC(dataISO);
  const obsLimpa = String(observacaoGeral || "").trim();
  if (obsLimpa.length > MAX_OBS_GERAL_LENGTH) {
    throw new Error(`Observação geral deve ter no máximo ${MAX_OBS_GERAL_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.escalaDiaria[dataISO]) {
    proximo.escalaDiaria[dataISO] = { alocacoes: {}, observacaoGeral: "" };
  }
  proximo.escalaDiaria[dataISO].observacaoGeral = obsLimpa;

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function limparAjustesDia(storage, dadosAtuais, { dataISO, bloqueado = false }) {
  paraTimestampUTC(dataISO);
  const proximo = clonar(dadosAtuais);
  delete proximo.escalaDiaria[dataISO];
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

function gerarMissaoId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `mis-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `mis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/* =========================================================
   AUDITORIAS E MISSÕES (CATÁLOGO E ESCALA DO DIA)
   ========================================================= */

export function adicionarMissaoCatalogo(storage, dadosAtuais, { nomeMissao, bloqueado = false }) {
  const limpo = String(nomeMissao || "").trim();
  if (!limpo) {
    throw new Error("Informe o nome da missão ou auditoria.");
  }
  if (limpo.length > MAX_MISSAO_NOME_LENGTH) {
    throw new Error(`O nome da missão deve ter no máximo ${MAX_MISSAO_NOME_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  if (!Array.isArray(proximo.configuracoes.missoes)) {
    proximo.configuracoes.missoes = [];
  }
  const jaExiste = proximo.configuracoes.missoes.some(
    (m) => m.toLowerCase() === limpo.toLowerCase(),
  );
  if (jaExiste) {
    throw new Error(`A missão "${limpo}" já está cadastrada.`);
  }

  proximo.configuracoes.missoes.push(limpo);
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function removerMissaoCatalogo(storage, dadosAtuais, { nomeMissao, bloqueado = false }) {
  const alvo = String(nomeMissao || "").trim().toLowerCase();
  const proximo = clonar(dadosAtuais);
  proximo.configuracoes.missoes = (proximo.configuracoes.missoes || []).filter(
    (m) => m.toLowerCase() !== alvo,
  );
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function salvarMissaoDia(
  storage,
  dadosAtuais,
  {
    dataISO,
    id = null,
    nome,
    horario = HORARIO_MISSAO_PADRAO,
    colaboradorIds = [],
    coberturas = {},
    obs = "",
    salvarNoCatalogo = true,
    bloqueado = false,
  },
) {
  paraTimestampUTC(dataISO);
  const nomeLimpo = String(nome || "").trim();
  if (!nomeLimpo) {
    throw new Error("Informe ou selecione o nome da missão ou auditoria.");
  }
  if (nomeLimpo.length > MAX_MISSAO_NOME_LENGTH) {
    throw new Error(`O nome da missão deve ter no máximo ${MAX_MISSAO_NOME_LENGTH} caracteres.`);
  }

  const horarioLimpo = String(horario || "").trim() || HORARIO_MISSAO_PADRAO;
  if (horarioLimpo.length > MAX_INTERVALO_LENGTH) {
    throw new Error(`O horário da missão deve ter no máximo ${MAX_INTERVALO_LENGTH} caracteres.`);
  }

  const obsLimpa = String(obs || "").trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`A observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const colabsValidos = new Set((dadosAtuais.colaboradores || []).map((c) => c.id));
  const idsUnicos = Array.from(
    new Set((Array.isArray(colaboradorIds) ? colaboradorIds : []).filter((cid) => colabsValidos.has(cid))),
  );
  if (idsUnicos.length === 0) {
    throw new Error("Selecione ao menos um colaborador para realizar a missão.");
  }

  const idsSet = new Set(idsUnicos);
  const coberturasLimpas = {};
  if (ehObjetoSimples(coberturas)) {
    for (const [kCid, vCid] of Object.entries(coberturas)) {
      if (idsSet.has(kCid) && typeof vCid === "string" && colabsValidos.has(vCid) && vCid !== kCid) {
        coberturasLimpas[kCid] = vCid;
      }
    }
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.escalaDiaria[dataISO]) {
    proximo.escalaDiaria[dataISO] = { alocacoes: {}, observacaoGeral: "", missoes: [] };
  }
  if (!Array.isArray(proximo.escalaDiaria[dataISO].missoes)) {
    proximo.escalaDiaria[dataISO].missoes = [];
  }

  const missaoId = id && REGEX_ID.test(String(id)) ? String(id) : gerarMissaoId();
  const registroMissao = {
    id: missaoId,
    nome: nomeLimpo,
    horario: horarioLimpo,
    colaboradorIds: idsUnicos,
    coberturas: coberturasLimpas,
    obs: obsLimpa,
  };

  const idxExistente = proximo.escalaDiaria[dataISO].missoes.findIndex((m) => m.id === missaoId);
  if (idxExistente >= 0) {
    proximo.escalaDiaria[dataISO].missoes[idxExistente] = registroMissao;
  } else {
    proximo.escalaDiaria[dataISO].missoes.push(registroMissao);
  }

  if (salvarNoCatalogo) {
    if (!Array.isArray(proximo.configuracoes.missoes)) {
      proximo.configuracoes.missoes = [];
    }
    const jaExiste = proximo.configuracoes.missoes.some(
      (m) => m.toLowerCase() === nomeLimpo.toLowerCase(),
    );
    if (!jaExiste) {
      proximo.configuracoes.missoes.push(nomeLimpo);
    }
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function removerMissaoDia(storage, dadosAtuais, { dataISO, missaoId, bloqueado = false }) {
  paraTimestampUTC(dataISO);
  const proximo = clonar(dadosAtuais);
  const regDia = proximo.escalaDiaria[dataISO];
  if (regDia && Array.isArray(regDia.missoes)) {
    regDia.missoes = regDia.missoes.filter((m) => m.id !== missaoId);
    if (regDia.missoes.length === 0) {
      delete regDia.missoes;
    }
  }
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/* =========================================================
   CONFIGURAÇÕES (POSTOS OPCIONAIS E MÍNIMO DIÁRIO)
   ========================================================= */

export function adicionarPosto(storage, dadosAtuais, { nomePosto, bloqueado = false }) {
  const limpo = String(nomePosto || "").trim();
  if (!limpo) {
    throw new Error("Informe o nome do posto ou setor.");
  }
  if (limpo.length > MAX_POSTO_LENGTH) {
    throw new Error(`O nome do posto deve ter no máximo ${MAX_POSTO_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  const jaExiste = proximo.configuracoes.postos.some(
    (p) => p.toLowerCase() === limpo.toLowerCase(),
  );
  if (jaExiste) {
    throw new Error(`O posto "${limpo}" já está cadastrado.`);
  }

  proximo.configuracoes.postos.push(limpo);
  proximo.configuracoes.postosPersonalizados = true;
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function removerPosto(storage, dadosAtuais, { nomePosto, bloqueado = false }) {
  const alvo = String(nomePosto || "").trim().toLowerCase();
  const proximo = clonar(dadosAtuais);
  proximo.configuracoes.postos = proximo.configuracoes.postos.filter(
    (p) => p.toLowerCase() !== alvo,
  );
  proximo.configuracoes.postosPersonalizados = true;
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function restaurarPostosPadrao(storage, dadosAtuais, { bloqueado = false } = {}) {
  const proximo = clonar(dadosAtuais);
  proximo.configuracoes.postos = [...POSTOS_PADRAO_PP];
  proximo.configuracoes.postosPersonalizados = false;
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

export function definirMinimoEquipeDia(storage, dadosAtuais, { minimo = null, bloqueado = false }) {
  let valor = null;
  if (minimo !== null && minimo !== "" && minimo !== undefined) {
    const num = Number(minimo);
    if (!Number.isInteger(num) || num < 1 || num > 200) {
      throw new Error("Informe um número inteiro entre 1 e 200 ou deixe em branco para desativar.");
    }
    valor = num;
  }

  const proximo = clonar(dadosAtuais);
  proximo.configuracoes.minimoEquipeDia = valor;
  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/* =========================================================
   BACKUP JSON ATÔMICO COM PRÉVIA
   ========================================================= */

export function exportarBackupJSON(dados) {
  validarDadosArmazenados(dados);
  return JSON.stringify(normalizarDados(dados), null, 2);
}

export function analisarBackupJSON(textoJSON, gruposValidosIds = null) {
  let analisado;
  try {
    analisado = JSON.parse(textoJSON);
  } catch {
    return { ok: false, erro: "Arquivo inválido: não é um JSON válido." };
  }

  try {
    validarDadosArmazenados(analisado, gruposValidosIds);
  } catch (erro) {
    return {
      ok: false,
      erro: erro instanceof Error ? erro.message : "Backup inválido.",
    };
  }

  const normalizado = normalizarDados(analisado);
  const totalColaboradores = normalizado.colaboradores.length;
  const colaboradoresAtivos = normalizado.colaboradores.filter((c) => c.ativo).length;
  const colaboradoresInativos = totalColaboradores - colaboradoresAtivos;

  let totalExcecoes = 0;
  for (const mapa of Object.values(normalizado.excecoes)) {
    totalExcecoes += Object.keys(mapa).length;
  }

  const totalDiasEscala = Object.keys(normalizado.escalaDiaria).length;
  const totalPostos = normalizado.configuracoes.postos.length;

  return {
    ok: true,
    dados: normalizado,
    previa: {
      totalColaboradores,
      colaboradoresAtivos,
      colaboradoresInativos,
      totalExcecoes,
      totalDiasEscala,
      totalPostos,
      minimoEquipeDia: normalizado.configuracoes.minimoEquipeDia,
    },
  };
}

export function importarBackupAtomico(storage, textoJSON, gruposValidosIds = null) {
  const analise = analisarBackupJSON(textoJSON, gruposValidosIds);
  if (!analise.ok) {
    throw new Error(analise.erro);
  }
  return salvarDadosLocais(storage, analise.dados, {
    bloqueado: false,
    permitirSobrescreverBloqueado: true,
    gruposValidosIds,
  });
}

export async function solicitarPersistenciaArmazenamento() {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return { suportado: false, persistido: false };
  }
  try {
    const persistido = await navigator.storage.persist();
    return { suportado: true, persistido: Boolean(persistido) };
  } catch {
    return { suportado: true, persistido: false };
  }
}
