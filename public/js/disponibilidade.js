/**
 * Cálculo puro de disponibilidade diária, resumo semanal e formatação para WhatsApp.
 * Sem acesso ao DOM, armazenamento ou rede.
 */

import {
  obterDiaSemanaISO,
  paraTimestampUTC,
  resolverDia,
  somarDias,
} from "./motor.js";
import {
  NOMES_DIAS_SEMANA,
  ROTULOS_EXCECAO,
  ROTULOS_TURNO,
  capitalizarPrimeira,
  ehColaboradorGestao,
  encurtarNomeColaborador,
  formatarDataBR,
} from "./ui.js";

export const TURNOS_VALIDOS = Object.freeze(["abertura", "intermedio", "fechamento"]);
export const CATEGORIAS_VALIDAS = Object.freeze(["Masculino", "Feminino"]);
export const NIVEIS_PROFICIENCIA_VALIDOS = Object.freeze(["domina", "treinamento", "nao_apto"]);
export const ROTULOS_PROFICIENCIA = Object.freeze({
  domina: "Domina",
  treinamento: "Em treinamento",
  nao_apto: "Não sabe",
});

export const HORARIO_ABERTURA_0700_ID = "abertura_0700";

export const CARGOS_ELEGIVEIS_ABERTURA_0700 = Object.freeze([
  "auxiliar_2",
  "encarregado",
  "supervisor",
  "gerente",
]);

/**
 * A entrada às 07:00 (troca de turno dos vigilantes e procedimentos iniciais)
 * exige no mínimo Prevenção Nível 2 ou cargo de Gestão (Encarregado, Supervisor ou Gerente).
 */
export function ehElegivelAbertura0700(colaborador) {
  if (!colaborador || typeof colaborador !== "object") return false;
  return CARGOS_ELEGIVEIS_ABERTURA_0700.includes(colaborador.cargo);
}

export const HORARIOS_ESPECIAIS_DOMFER = Object.freeze({
  abertura_0700: Object.freeze({
    id: HORARIO_ABERTURA_0700_ID,
    rotuloCurto: "07:00 às 16:54",
    rotuloBotao: "07:00",
    rotuloCompleto: "07:00 às 16:54 · QRF 11:30 às 13:00",
    entrada: "07:00",
    saida: "16:54",
    intervalo: Object.freeze(["11:30", "13:00"]),
    turnos: Object.freeze(["abertura"]),
    todosOsDias: true,
    exigeNivel2OuGestao: true,
  }),
  dom_0845: Object.freeze({
    id: "dom_0845",
    rotuloCurto: "08:45 às 18:00",
    rotuloBotao: "08:45",
    rotuloCompleto: "08:45 às 18:00 · QRF 12:00 às 13:10",
    entrada: "08:45",
    saida: "18:00",
    intervalo: Object.freeze(["12:00", "13:10"]),
    turnos: Object.freeze(["abertura"]),
  }),
  dom_1000: Object.freeze({
    id: "dom_1000",
    rotuloCurto: "10:00 às 19:30",
    rotuloBotao: "10:00",
    rotuloCompleto: "10:00 às 19:30 · QRF 13:10 às 14:20",
    entrada: "10:00",
    saida: "19:30",
    intervalo: Object.freeze(["13:10", "14:20"]),
    turnos: Object.freeze(["abertura", "intermedio", "fechamento"]),
  }),
  dom_1030: Object.freeze({
    id: "dom_1030",
    rotuloCurto: "10:30 às 20:30",
    rotuloBotao: "10:30",
    rotuloCompleto: "10:30 às 20:30 · QRF 14:20 às 15:30",
    entrada: "10:30",
    saida: "20:30",
    intervalo: Object.freeze(["14:20", "15:30"]),
    turnos: Object.freeze(["fechamento"]),
  }),
  dom_1100: Object.freeze({
    id: "dom_1100",
    rotuloCurto: "11:00 às 20:30",
    rotuloBotao: "11:00",
    rotuloCompleto: "11:00 às 20:30 · QRF 14:20 às 15:30",
    entrada: "11:00",
    saida: "20:30",
    intervalo: Object.freeze(["14:20", "15:30"]),
    turnos: Object.freeze(["fechamento"]),
  }),
});

export const HORARIOS_ESPECIAIS_IDS = Object.freeze(Object.keys(HORARIOS_ESPECIAIS_DOMFER));

export function obterHorarioEspecial(horarioId) {
  if (!horarioId || typeof horarioId !== "string") return null;
  return Object.prototype.hasOwnProperty.call(HORARIOS_ESPECIAIS_DOMFER, horarioId)
    ? HORARIOS_ESPECIAIS_DOMFER[horarioId]
    : null;
}

export function obterOpcoesHorarioDomFer(turnoId) {
  if (turnoId === "abertura") {
    return [HORARIOS_ESPECIAIS_DOMFER.dom_0845, HORARIOS_ESPECIAIS_DOMFER.dom_1000];
  }
  if (turnoId === "intermedio") {
    return [HORARIOS_ESPECIAIS_DOMFER.dom_1000];
  }
  if (turnoId === "fechamento") {
    return [
      HORARIOS_ESPECIAIS_DOMFER.dom_1000,
      HORARIOS_ESPECIAIS_DOMFER.dom_1030,
      HORARIOS_ESPECIAIS_DOMFER.dom_1100,
    ];
  }
  return [];
}

export const TURNOS_REFERENCIA = Object.freeze({
  abertura: Object.freeze({
    id: "abertura",
    nome: "Abertura",
    semana: Object.freeze({
      entrada: "07:45",
      saida: "17:40",
      intervalo: Object.freeze(["11:30", "13:00"]),
    }),
    domingoFeriado: Object.freeze({
      entrada: "08:45",
      saida: "18:00",
      intervalo: Object.freeze(["12:00", "13:10"]),
    }),
  }),
  intermedio: Object.freeze({
    id: "intermedio",
    nome: "Intermédio",
    semana: Object.freeze({
      entrada: "09:00",
      saida: "19:00",
      intervalo: Object.freeze(["13:00", "14:30"]),
    }),
    domingoFeriado: Object.freeze({
      entrada: "10:00",
      saida: "19:30",
      intervalo: Object.freeze(["13:10", "14:20"]),
    }),
  }),
  fechamento: Object.freeze({
    id: "fechamento",
    nome: "Fechamento",
    semana: Object.freeze({
      entrada: "11:00",
      saida: "20:54",
      intervalo: Object.freeze(["15:00", "16:30"]),
    }),
    domingoFeriado: Object.freeze({
      texto: "10:00 / 10:30 / 11:00 (saída 19:30 ou 20:30)",
      intervaloTexto: "13:10 às 14:20 ou 14:20 às 15:30",
    }),
  }),
});

/**
 * Retorna texto amigável do horário de referência de um turno.
 * Em domingos e feriados (ehDiaEspecial = true), a loja funciona das 09:00 às 19:00 com intervalo de 1h10.
 */
export function obterTextoHorarioTurno(turnoId, ehDiaEspecial = false) {
  const ref = TURNOS_REFERENCIA[turnoId];
  if (!ref) return "";
  if (ehDiaEspecial && ref.domingoFeriado) {
    if (ref.domingoFeriado.texto) return ref.domingoFeriado.texto;
    return `${ref.domingoFeriado.entrada} às ${ref.domingoFeriado.saida}`;
  }
  return `${ref.semana.entrada} às ${ref.semana.saida}`;
}

/**
 * Retorna texto amigável do intervalo de um turno (1h30 seg a sáb; 1h10 dom/fer).
 */
export function obterTextoIntervaloTurno(turnoId, ehDiaEspecial = false) {
  const ref = TURNOS_REFERENCIA[turnoId];
  if (!ref) return "";
  if (ehDiaEspecial && ref.domingoFeriado) {
    if (ref.domingoFeriado.intervaloTexto) return ref.domingoFeriado.intervaloTexto;
    if (Array.isArray(ref.domingoFeriado.intervalo) && ref.domingoFeriado.intervalo.length >= 2) {
      return `${ref.domingoFeriado.intervalo[0]} às ${ref.domingoFeriado.intervalo[1]}`;
    }
    return "";
  }
  if (!Array.isArray(ref.semana.intervalo) || ref.semana.intervalo.length < 2) {
    return "";
  }
  return `${ref.semana.intervalo[0]} às ${ref.semana.intervalo[1]}`;
}

function extrairMinutosInicioQrf(texto) {
  const m = String(texto || "").match(/(\d{1,2}):(\d{2})/);
  if (!m) return 9999;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Resolve o horário efetivo de QRF de um colaborador alocado no dia:
 * 1) QRF atípico salvo no dia (item.intervaloDia)
 * 2) QRF do horário especial de domingo/feriado (item.horarioDia)
 * 3) QRF padrão do turno (Abertura, Intermédio ou Fechamento)
 */
export function resolverQrfColaboradorNoDia(item, ehDiaEspecial = false) {
  if (!item || !item.alocadoNoDia) return null;
  const intAtipico = typeof item.intervaloDia === "string" ? item.intervaloDia.trim() : "";
  if (intAtipico) {
    return {
      horario: intAtipico,
      ordemMinutos: extrairMinutosInicioQrf(intAtipico),
      atipico: true,
    };
  }
  if ((ehDiaEspecial || item.horarioDia === HORARIO_ABERTURA_0700_ID) && item.horarioDia) {
    const hEsp = obterHorarioEspecial(item.horarioDia);
    if (hEsp && Array.isArray(hEsp.intervalo) && hEsp.intervalo.length >= 2) {
      const txt = `${hEsp.intervalo[0]} às ${hEsp.intervalo[1]}`;
      return {
        horario: txt,
        ordemMinutos: extrairMinutosInicioQrf(txt),
        atipico: false,
      };
    }
  }
  if (ehDiaEspecial && item.turnoAlocadoDia === "fechamento") {
    return {
      horario: "A definir (13:10 ou 14:20)",
      ordemMinutos: 9998,
      atipico: false,
    };
  }
  const padrao = obterTextoIntervaloTurno(item.turnoAlocadoDia, ehDiaEspecial);
  if (!padrao) {
    return {
      horario: "A definir",
      ordemMinutos: 9999,
      atipico: false,
    };
  }
  return {
    horario: padrao,
    ordemMinutos: extrairMinutosInicioQrf(padrao),
    atipico: false,
  };
}

/**
 * Agrupa todos os colaboradores alocados no dia por faixa de horário de QRF,
 * ordenados cronologicamente (do QRF mais cedo ao mais tarde).
 */
export function agruparQrfDoDia(disponiveis, ehDiaEspecial = false) {
  const mapa = new Map();

  for (const item of disponiveis || []) {
    if (!item || !item.alocadoNoDia) continue;
    const qrf = resolverQrfColaboradorNoDia(item, ehDiaEspecial);
    if (!qrf) continue;
    const chave = qrf.horario;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        horario: qrf.horario,
        ordemMinutos: qrf.ordemMinutos,
        itens: [],
      });
    }
    mapa.get(chave).itens.push({ item, qrf });
  }

  const grupos = Array.from(mapa.values()).sort((a, b) => {
    if (a.ordemMinutos !== b.ordemMinutos) return a.ordemMinutos - b.ordemMinutos;
    return a.horario.localeCompare(b.horario, "pt-BR", { sensitivity: "base" });
  });

  for (const g of grupos) {
    g.itens.sort((a, b) => {
      const rA = obterOrdemPosto(a.item.postoAlocadoDia);
      const rB = obterOrdemPosto(b.item.postoAlocadoDia);
      if (rA !== rB) return rA - rB;
      return encurtarNomeColaborador(a.item.colaborador.nome).localeCompare(
        encurtarNomeColaborador(b.item.colaborador.nome),
        "pt-BR",
        { sensitivity: "base" },
      );
    });
  }

  return grupos;
}

/**
 * Retorna o nível de proficiência de um colaborador em um posto específico:
 * "domina" | "treinamento" | "nao_apto" | "" (não avaliado).
 * Mantém compatibilidade retroativa com habilitadoCftv === true para o posto CFTV.
 */
export function obterProficienciaColaborador(colaborador, posto) {
  const chaveAlvo = normalizarNomePosto(posto);
  if (!chaveAlvo || !colaborador) return "";

  const mapa = colaborador.proficienciaPostos;
  if (mapa && typeof mapa === "object") {
    for (const [nomePosto, nivel] of Object.entries(mapa)) {
      if (normalizarNomePosto(nomePosto) === chaveAlvo) {
        if (NIVEIS_PROFICIENCIA_VALIDOS.includes(nivel)) {
          return nivel;
        }
      }
    }
  }

  if (chaveAlvo === "cftv" && colaborador.habilitadoCftv === true) {
    return "domina";
  }

  return "";
}

/**
 * Retorna true se o posto estiver marcado como preferencial para o colaborador.
 */
export function ehPostoPreferencialColaborador(colaborador, posto) {
  const chaveAlvo = normalizarNomePosto(posto);
  if (!chaveAlvo || !colaborador || !Array.isArray(colaborador.postosPreferenciais)) {
    return false;
  }
  return colaborador.postosPreferenciais.some((p) => normalizarNomePosto(p) === chaveAlvo);
}

/**
 * Indica se um colaborador é elegível para receber sugestão automática em um posto.
 * Nunca sugere quem está marcado como "nao_apto" ou "treinamento".
 */
function podeSerSugeridoNoPosto(item, posto) {
  const norm = normalizarNomePosto(posto);
  if (!norm) return false;
  if (norm === "gestao") {
    return item.ehGestao === true;
  }
  const prof = obterProficienciaColaborador(item.colaborador, posto);
  if (norm === "cftv") {
    return prof === "domina";
  }
  if (prof === "nao_apto" || prof === "treinamento") {
    return false;
  }
  return true;
}

/**
 * Gera sugestões inteligentes e sem conflito para os postos vagos de um turno:
 * - Passo 1: Definição mensal/padrão do colaborador para aquele posto e turno.
 * - Passo 2: Postos PREFERENCIAIS do colaborador no mesmo turno (ex.: quem prefere retaguarda P6/P7/P8
 *   é direcionado para lá ANTES de ser puxado para P1/P4 por apenas dominar).
 * - Passo 3: Proficiência "Domina" no mesmo turno (evitando puxar quem ainda tem posto preferencial vago).
 * - Passo 4: Para postos essenciais ainda vagos, sugere quem tem o posto como PREFERENCIAL em outro turno/sem turno.
 * - Passo 5: Para postos essenciais ainda vagos, sugere quem DOMINA em outro turno/sem turno.
 *
 * Retorna Map<chavePostoNormalizada, Array<{ item, motivo, tier, proficiencia, preferencial }>>.
 */
export function gerarSugestoesInteligentesTurno({
  postosVagos = [],
  turnoId,
  disponiveisSemPosto = [],
  ehDiaEspecial = false,
}) {
  const resultado = new Map();
  const usados = new Set();

  const ordenaPorNome = (a, b) =>
    encurtarNomeColaborador(a.colaborador.nome).localeCompare(
      encurtarNomeColaborador(b.colaborador.nome),
      "pt-BR",
      { sensitivity: "base" },
    );

  // Ordena postos vagos colocando essenciais (e CFTV/Gestão) primeiro para não roubar especialistas
  const postosOrdenados = [...postosVagos].sort((a, b) => {
    const essA = ehPostoEssencial(a, turnoId, ehDiaEspecial) ? 0 : 1;
    const essB = ehPostoEssencial(b, turnoId, ehDiaEspecial) ? 0 : 1;
    if (essA !== essB) return essA - essB;
    return obterOrdemPosto(a) - obterOrdemPosto(b);
  });

  const adicionarSugestao = (chave, entrada) => {
    if (!resultado.has(chave)) resultado.set(chave, []);
    resultado.get(chave).push(entrada);
  };

  const temOutroPostoPreferencialVago = (colab, chaveAtual) => {
    for (const p of postosOrdenados) {
      const ch = normalizarNomePosto(p);
      if (ch === chaveAtual || resultado.has(ch)) continue;
      if (ehPostoPreferencialColaborador(colab, p)) return true;
    }
    return false;
  };

  const contarPreferenciasVagas = (colab) => {
    let qtd = 0;
    for (const p of postosOrdenados) {
      const ch = normalizarNomePosto(p);
      if (resultado.has(ch)) continue;
      if (ehPostoPreferencialColaborador(colab, p)) qtd += 1;
    }
    return qtd;
  };

  // Passo 1: Match exato (posto mensal/padrão + mesmo turno)
  for (const posto of postosOrdenados) {
    const chave = normalizarNomePosto(posto);
    const candidatos = disponiveisSemPosto
      .filter((item) => {
        if (usados.has(item.colaborador.id)) return false;
        if (item.turnoSugerido !== turnoId) return false;
        if (normalizarNomePosto(item.postoSugerido) !== chave) return false;
        return podeSerSugeridoNoPosto(item, posto);
      })
      .sort((a, b) => {
        const prefA = ehPostoPreferencialColaborador(a.colaborador, posto) ? 0 : 1;
        const prefB = ehPostoPreferencialColaborador(b.colaborador, posto) ? 0 : 1;
        if (prefA !== prefB) return prefA - prefB;
        const pA = obterProficienciaColaborador(a.colaborador, posto) === "domina" ? 0 : 1;
        const pB = obterProficienciaColaborador(b.colaborador, posto) === "domina" ? 0 : 1;
        if (pA !== pB) return pA - pB;
        return ordenaPorNome(a, b);
      });

    if (candidatos.length > 0) {
      const escolhido = candidatos[0];
      usados.add(escolhido.colaborador.id);
      const prof = obterProficienciaColaborador(escolhido.colaborador, posto);
      const pref = ehPostoPreferencialColaborador(escolhido.colaborador, posto);
      adicionarSugestao(chave, {
        item: escolhido,
        tier: 1,
        proficiencia: prof,
        preferencial: pref,
        motivo: pref
          ? "Posto mensal · Preferencial"
          : prof === "domina"
            ? "Posto mensal · Domina"
            : "Posto mensal",
      });
    }
  }

  // Passo 2: Posto PREFERENCIAL no mesmo turno (roda antes do Domina genérico!)
  for (const posto of postosOrdenados) {
    const chave = normalizarNomePosto(posto);
    if (resultado.has(chave)) continue;
    if (chave === "gestao") continue;

    const candidatos = disponiveisSemPosto
      .filter((item) => {
        if (usados.has(item.colaborador.id)) return false;
        if (item.turnoSugerido !== turnoId) return false;
        if (item.ehGestao) return false;
        if (!ehPostoPreferencialColaborador(item.colaborador, posto)) return false;
        return podeSerSugeridoNoPosto(item, posto);
      })
      .sort((a, b) => {
        // Quem tem menos postos preferenciais vagos (mais especialista) ganha prioridade
        const espA = contarPreferenciasVagas(a.colaborador);
        const espB = contarPreferenciasVagas(b.colaborador);
        if (espA !== espB) return espA - espB;
        return ordenaPorNome(a, b);
      });

    if (candidatos.length > 0) {
      const escolhido = candidatos[0];
      usados.add(escolhido.colaborador.id);
      adicionarSugestao(chave, {
        item: escolhido,
        tier: 2,
        proficiencia: "domina",
        preferencial: true,
        motivo: "Preferencial",
      });
    }
  }

  // Passo 3: Proficiência "Domina" no mesmo turno (preferindo quem não tem outro preferencial vago)
  for (const posto of postosOrdenados) {
    const chave = normalizarNomePosto(posto);
    if (resultado.has(chave)) continue;
    const ehGest = chave === "gestao";

    const candidatos = disponiveisSemPosto
      .filter((item) => {
        if (usados.has(item.colaborador.id)) return false;
        if (item.turnoSugerido !== turnoId) return false;
        if (ehGest) return item.ehGestao === true;
        if (item.ehGestao) return false;
        return obterProficienciaColaborador(item.colaborador, posto) === "domina";
      })
      .sort((a, b) => {
        const resA = temOutroPostoPreferencialVago(a.colaborador, chave) ? 1 : 0;
        const resB = temOutroPostoPreferencialVago(b.colaborador, chave) ? 1 : 0;
        if (resA !== resB) return resA - resB;
        return ordenaPorNome(a, b);
      });

    if (candidatos.length > 0) {
      const escolhido = candidatos[0];
      usados.add(escolhido.colaborador.id);
      adicionarSugestao(chave, {
        item: escolhido,
        tier: 3,
        proficiencia: ehGest ? "" : "domina",
        preferencial: false,
        motivo: ehGest ? "Gestão disponível" : "Domina o posto",
      });
    }
  }

  // Passo 4: Para postos essenciais ainda vagos, sugere PREFERENCIAL de sem turno / outro turno
  for (const posto of postosOrdenados) {
    const chave = normalizarNomePosto(posto);
    if (resultado.has(chave)) continue;
    if (chave === "gestao") continue;
    if (!ehPostoEssencial(posto, turnoId, ehDiaEspecial)) continue;

    const candidatos = disponiveisSemPosto
      .filter((item) => {
        if (usados.has(item.colaborador.id)) return false;
        if (item.ehGestao) return false;
        if (!ehPostoPreferencialColaborador(item.colaborador, posto)) return false;
        return podeSerSugeridoNoPosto(item, posto);
      })
      .sort((a, b) => {
        const sA = !a.turnoSugerido ? 0 : 1;
        const sB = !b.turnoSugerido ? 0 : 1;
        if (sA !== sB) return sA - sB;
        const espA = contarPreferenciasVagas(a.colaborador);
        const espB = contarPreferenciasVagas(b.colaborador);
        if (espA !== espB) return espA - espB;
        return ordenaPorNome(a, b);
      });

    if (candidatos.length > 0) {
      const escolhido = candidatos[0];
      usados.add(escolhido.colaborador.id);
      const turnoOrig = escolhido.turnoSugerido
        ? ROTULOS_TURNO[escolhido.turnoSugerido] || escolhido.turnoSugerido
        : "";
      adicionarSugestao(chave, {
        item: escolhido,
        tier: 4,
        proficiencia: "domina",
        preferencial: true,
        motivo: turnoOrig ? `Preferencial · Padrão ${turnoOrig}` : "Preferencial",
      });
    }
  }

  // Passo 5: Para postos essenciais ainda vagos, sugere quem DOMINA (ou gestor) de sem turno / outro turno
  for (const posto of postosOrdenados) {
    const chave = normalizarNomePosto(posto);
    if (resultado.has(chave)) continue;
    if (!ehPostoEssencial(posto, turnoId, ehDiaEspecial)) continue;
    const ehGest = chave === "gestao";

    const candidatos = disponiveisSemPosto
      .filter((item) => {
        if (usados.has(item.colaborador.id)) return false;
        if (ehGest) return item.ehGestao === true;
        if (item.ehGestao) return false;
        return obterProficienciaColaborador(item.colaborador, posto) === "domina";
      })
      .sort((a, b) => {
        const resA = temOutroPostoPreferencialVago(a.colaborador, chave) ? 1 : 0;
        const resB = temOutroPostoPreferencialVago(b.colaborador, chave) ? 1 : 0;
        if (resA !== resB) return resA - resB;
        const sA = !a.turnoSugerido ? 0 : 1;
        const sB = !b.turnoSugerido ? 0 : 1;
        if (sA !== sB) return sA - sB;
        return ordenaPorNome(a, b);
      });

    if (candidatos.length > 0) {
      const escolhido = candidatos[0];
      usados.add(escolhido.colaborador.id);
      const turnoOrig = escolhido.turnoSugerido
        ? ROTULOS_TURNO[escolhido.turnoSugerido] || escolhido.turnoSugerido
        : "";
      adicionarSugestao(chave, {
        item: escolhido,
        tier: 5,
        proficiencia: ehGest ? "" : "domina",
        preferencial: false,
        motivo: ehGest
          ? turnoOrig
            ? `Gestão · Padrão ${turnoOrig}`
            : "Gestão disponível"
          : turnoOrig
            ? `Domina · Padrão ${turnoOrig}`
            : "Domina o posto",
      });
    }
  }

  return resultado;
}

/**
 * Classifica um único colaborador em uma data específica, sem projetar semanas não confirmadas.
 */
export function classificarColaboradorNoDia(
  colaborador,
  dataISO,
  gruposPorId,
  feriados = {},
  excecoesColaborador = {},
  alocacaoDia = null,
) {
  const grupo = gruposPorId instanceof Map ? gruposPorId.get(colaborador.grupoId) || null : null;
  const ehGestao = ehColaboradorGestao(colaborador, grupo);
  const mesISO = dataISO.slice(0, 7);
  const regMensal =
    colaborador.alocacaoMensal &&
    typeof colaborador.alocacaoMensal === "object" &&
    Object.prototype.hasOwnProperty.call(colaborador.alocacaoMensal, mesISO)
      ? colaborador.alocacaoMensal[mesISO]
      : null;

  const turnoPadrao = TURNOS_VALIDOS.includes(colaborador.turnoPadrao)
    ? colaborador.turnoPadrao
    : "";
  const postoPadrao = typeof colaborador.postoPadrao === "string" ? colaborador.postoPadrao : "";

  const turnoMensal =
    regMensal && TURNOS_VALIDOS.includes(regMensal.turno) ? regMensal.turno : null;
  const postoMensal =
    regMensal && typeof regMensal.posto === "string" && regMensal.posto.trim().length > 0
      ? regMensal.posto.trim()
      : null;

  const turnoBaseMes = turnoMensal || turnoPadrao;
  const postoBaseMes = postoMensal !== null ? postoMensal : postoPadrao;
  const usaDefinicaoMensal = Boolean(turnoMensal || postoMensal);

  if (!grupo) {
    return {
      colaborador: { ...colaborador },
      grupo: null,
      categoria: null,
      ehGestao,
      categoriaDisponibilidade: "sem_confirmacao",
      motivoCodigo: "sem_escala",
      motivoAusencia: "Grupo não encontrado",
      tagDisponivel: null,
      turnoEfetivo: turnoBaseMes,
      postoEfetivo: postoBaseMes,
      usaDefinicaoMensal,
      obsDia: "",
      alocadoManual: false,
      vigenteAte: null,
      infoDia: null,
    };
  }

  const ultimaEscala =
    Array.isArray(grupo.escalas) && grupo.escalas.length > 0
      ? grupo.escalas[grupo.escalas.length - 1]
      : null;
  const vigenteAte = ultimaEscala && ultimaEscala.vigenteAte ? ultimaEscala.vigenteAte : null;

  const infoDia = resolverDia(dataISO, grupo, feriados, excecoesColaborador);

  if (infoDia.situacao === "sem_escala") {
    return {
      colaborador: { ...colaborador },
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        categoria: grupo.categoria || null,
        perfil: grupo.perfil || "operacao",
      },
      categoria: grupo.categoria || null,
      ehGestao,
      categoriaDisponibilidade: "sem_confirmacao",
      motivoCodigo: "sem_escala",
      motivoAusencia: vigenteAte
        ? `Confirmada até ${formatarDataBR(vigenteAte)}`
        : "Escala não confirmada",
      tagDisponivel: null,
      turnoEfetivo: turnoBaseMes,
      postoEfetivo: postoBaseMes,
      usaDefinicaoMensal,
      obsDia: "",
      alocadoManual: false,
      vigenteAte,
      infoDia,
    };
  }

  if (infoDia.situacao === "trabalho") {
    const ehTroca = Boolean(infoDia.excecao && infoDia.excecao.trocaId);
    const trabalhaPorExcecao = infoDia.origem === "excecao";
    const tagDisponivel = ehTroca
      ? "Troca de folga"
      : trabalhaPorExcecao
        ? "Trabalho extra"
        : null;

    const turnoAlocadoDia =
      alocacaoDia && TURNOS_VALIDOS.includes(alocacaoDia.turno) ? alocacaoDia.turno : "";
    const postoAlocadoDia =
      alocacaoDia && typeof alocacaoDia.posto === "string" ? alocacaoDia.posto.trim() : "";
    const alocadoNoDia = Boolean(turnoAlocadoDia && postoAlocadoDia);

    const turnoEfetivo = turnoAlocadoDia || turnoBaseMes;
    const postoEfetivo =
      alocacaoDia && typeof alocacaoDia.posto === "string"
        ? alocacaoDia.posto
        : postoBaseMes;
    const obsDia =
      alocacaoDia && typeof alocacaoDia.obs === "string" ? alocacaoDia.obs : "";
    const horarioDia =
      alocacaoDia &&
      typeof alocacaoDia.horario === "string" &&
      HORARIOS_ESPECIAIS_IDS.includes(alocacaoDia.horario)
        ? alocacaoDia.horario
        : "";
    const intervaloDia =
      alocacaoDia && typeof alocacaoDia.intervalo === "string"
        ? alocacaoDia.intervalo.trim()
        : "";
    const alocadoManual = Boolean(alocacaoDia);

    return {
      colaborador: { ...colaborador },
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        categoria: grupo.categoria || null,
        perfil: grupo.perfil || "operacao",
      },
      categoria: grupo.categoria || null,
      ehGestao,
      categoriaDisponibilidade: "disponivel",
      motivoCodigo: null,
      motivoAusencia: null,
      tagDisponivel,
      turnoSugerido: turnoBaseMes,
      postoSugerido: postoBaseMes,
      turnoAlocadoDia,
      postoAlocadoDia,
      horarioDia,
      intervaloDia,
      alocadoNoDia,
      turnoEfetivo,
      postoEfetivo,
      usaDefinicaoMensal,
      obsDia,
      alocadoManual,
      vigenteAte,
      infoDia,
    };
  }

  // Indisponível / Ausente
  let motivoCodigo = "dsr";
  let motivoAusencia = "DSR";

  if (infoDia.origem === "excecao" && infoDia.excecao) {
    if (infoDia.excecao.trocaId) {
      motivoCodigo = "troca_folga";
      motivoAusencia = "Troca de folga";
    } else {
      motivoCodigo = infoDia.excecao.tipo;
      motivoAusencia = ROTULOS_EXCECAO[infoDia.excecao.tipo] || "Folga extra";
    }
  } else if (infoDia.origem === "feriado_loja_fechada") {
    motivoCodigo = "feriado_loja_fechada";
    motivoAusencia = "Feriado (loja fechada)";
  }

  return {
    colaborador: { ...colaborador },
    grupo: {
      id: grupo.id,
      nome: grupo.nome,
      categoria: grupo.categoria || null,
      perfil: grupo.perfil || "operacao",
    },
    categoria: grupo.categoria || null,
    ehGestao,
    categoriaDisponibilidade: "indisponivel",
    motivoCodigo,
    motivoAusencia,
    tagDisponivel: null,
    turnoEfetivo: turnoPadrao,
    postoEfetivo: postoPadrao,
    obsDia: "",
    alocadoManual: false,
    vigenteAte,
    infoDia,
  };
}

export const POSTOS_ESSENCIAIS_SEMANA_PP = Object.freeze([
  "Gestão",
  "CFTV",
  "P1",
  "P4",
  "P5",
  "P6",
  "P7",
  "P8",
  "Self Checkout",
]);

export const POSTOS_ESSENCIAIS_DOMFER_PP = Object.freeze([
  "Gestão",
  "CFTV",
  "P1",
  "P4",
  "P5",
  "P7",
  "Self Checkout",
]);

export const POSTOS_ESSENCIAIS_PP = POSTOS_ESSENCIAIS_SEMANA_PP;

function normalizarNomePosto(posto) {
  return String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CHAVES_POSTOS_ESSENCIAIS_SEMPRE = new Set(
  ["CFTV", "P1", "P4", "P5", "P7", "Self Checkout"].map(normalizarNomePosto),
);
const CHAVES_POSTOS_ESSENCIAIS_SEMANA_SABADO = new Set(
  ["P6", "P8"].map(normalizarNomePosto),
);

/**
 * Retorna true se o posto for essencial (não pode ficar sem cobertura):
 * - No Intermédio, NENHUM posto é obrigatório.
 * - Dias de semana e sábados (ehDiaEspecial = false): Gestão, CFTV, P1, P4, P5, P6, P7, P8 e Self Checkout.
 * - Domingos e feriados (ehDiaEspecial = true): Gestão, CFTV, P1, P4, P5, P7 e Self Checkout (P6 e P8 opcionais).
 */
export function ehPostoEssencial(posto, turnoId = null, ehDiaEspecial = false) {
  if (turnoId === "intermedio") return false;
  const norm = normalizarNomePosto(posto);
  if (!norm) return false;
  if (norm === "gestao") {
    return turnoId === null || turnoId === "abertura" || turnoId === "fechamento";
  }
  if (norm === "selfcheckout") return true;
  if (CHAVES_POSTOS_ESSENCIAIS_SEMPRE.has(norm)) return true;
  if (CHAVES_POSTOS_ESSENCIAIS_SEMANA_SABADO.has(norm)) return !ehDiaEspecial;
  return false;
}

/**
 * Retorna prioridade numérica de ordenação para um posto na Escala do Dia:
 * Gestão -> CFTV -> P1..P8 -> Móvel Geral -> Móvel 1 Não Construção ->
 * Móvel 2 Construção -> Móvel 3 Cinefoto -> Self Checkout -> outros -> sem posto.
 */
export function obterOrdemPosto(posto) {
  const bruto = typeof posto === "string" ? posto.trim() : "";
  if (!bruto) return 900;

  const norm = normalizarNomePosto(bruto);

  if (norm === "gestao") return 50;
  if (norm === "cftv") return 100;

  const matchP = norm.match(/^p\s*(\d+)$/);
  if (matchP) {
    const num = Number(matchP[1]);
    return 200 + Math.min(num, 99);
  }

  if (norm.includes("movel")) {
    if (norm.includes("geral")) return 310;
    if (norm.includes("nao") && norm.includes("construcao")) return 320;
    if (norm.includes("construcao") && !norm.includes("nao")) return 330;
    if (norm.includes("cine")) return 340;
    return 390;
  }

  if (norm.includes("self") && norm.includes("checkout")) return 400;
  if (norm === "selfcheckout") return 400;

  return 600;
}

function ordenarDisponiveis(a, b) {
  const ordem = ["abertura", "intermedio", "fechamento", ""];
  const idxA = ordem.indexOf(a.turnoEfetivo || "");
  const idxB = ordem.indexOf(b.turnoEfetivo || "");
  if (idxA !== idxB) return idxA - idxB;

  const postoA = typeof a.postoEfetivo === "string" ? a.postoEfetivo.trim() : "";
  const postoB = typeof b.postoEfetivo === "string" ? b.postoEfetivo.trim() : "";
  const rankA = obterOrdemPosto(postoA);
  const rankB = obterOrdemPosto(postoB);
  if (rankA !== rankB) return rankA - rankB;

  if (rankA === 600 && postoA.toLowerCase() !== postoB.toLowerCase()) {
    return postoA.localeCompare(postoB, "pt-BR", { sensitivity: "base" });
  }

  return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
    encurtarNomeColaborador(b.colaborador.nome),
    "pt-BR",
    { sensitivity: "base" },
  );
}

function ordenarPorNome(a, b) {
  return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
    encurtarNomeColaborador(b.colaborador.nome),
    "pt-BR",
    { sensitivity: "base" },
  );
}

/**
 * Calcula a disponibilidade completa da equipe em dataISO.
 */
export function calcularDisponibilidadeDia(
  dataISO,
  {
    colaboradores = [],
    excecoes = {},
    escalaDiaria = {},
    gruposConfig,
    feriados = {},
    incluirInativos = false,
  },
) {
  paraTimestampUTC(dataISO);

  const gruposLista = Array.isArray(gruposConfig?.grupos) ? gruposConfig.grupos : [];
  const gruposPorId = new Map(gruposLista.map((g) => [g.id, g]));

  const registroDia =
    escalaDiaria && Object.prototype.hasOwnProperty.call(escalaDiaria, dataISO)
      ? escalaDiaria[dataISO]
      : null;
  const alocacoesDia = (registroDia && registroDia.alocacoes) || {};
  const observacaoGeral =
    registroDia && typeof registroDia.observacaoGeral === "string"
      ? registroDia.observacaoGeral
      : "";

  const feriado =
    feriados && Object.prototype.hasOwnProperty.call(feriados, dataISO)
      ? { ...feriados[dataISO] }
      : null;
  const diaSemana = obterDiaSemanaISO(dataISO);
  const ehDomingo = diaSemana === 7;
  const ehFeriadoTrabalhado = Boolean(feriado && feriado.status === "trabalhado");
  const ehLojaFechadaConfirmada = Boolean(
    feriado && feriado.status === "loja_fechada" && feriado.previsto === false,
  );
  const ehLojaFechadaPrevista = Boolean(
    feriado && feriado.status === "loja_fechada" && feriado.previsto === true,
  );
  const ehDiaEspecial = ehDomingo || Boolean(feriado);

  const disponiveis = [];
  const indisponiveis = [];
  const semConfirmacao = [];

  const elegiveis = incluirInativos
    ? colaboradores
    : colaboradores.filter((c) => c && c.ativo !== false);

  for (const colab of elegiveis) {
    const excecoesColab =
      excecoes && Object.prototype.hasOwnProperty.call(excecoes, colab.id)
        ? excecoes[colab.id]
        : {};
    const alocacaoColab = Object.prototype.hasOwnProperty.call(alocacoesDia, colab.id)
      ? alocacoesDia[colab.id]
      : null;

    const item = classificarColaboradorNoDia(
      colab,
      dataISO,
      gruposPorId,
      feriados,
      excecoesColab,
      alocacaoColab,
    );

    if (item.categoriaDisponibilidade === "disponivel") {
      disponiveis.push(item);
    } else if (item.categoriaDisponibilidade === "sem_confirmacao") {
      semConfirmacao.push(item);
    } else {
      indisponiveis.push(item);
    }
  }

  disponiveis.sort(ordenarDisponiveis);
  indisponiveis.sort(ordenarPorNome);
  semConfirmacao.sort(ordenarPorNome);

  const porTurno = { abertura: 0, intermedio: 0, fechamento: 0, semTurno: 0 };
  const porTurnoOperacao = { abertura: 0, intermedio: 0, fechamento: 0, semTurno: 0 };
  const porTurnoGestao = { abertura: 0, intermedio: 0, fechamento: 0, semTurno: 0 };
  const porCategoria = { Masculino: 0, Feminino: 0 };
  let totalOperacaoDisponiveis = 0;
  let totalGestaoDisponiveis = 0;
  let totalOperacaoAtivos = 0;
  let totalGestaoAtivos = 0;

  for (const colab of elegiveis) {
    const grupo = gruposPorId.get(colab.grupoId) || null;
    if (ehColaboradorGestao(colab, grupo)) {
      totalGestaoAtivos += 1;
    } else {
      totalOperacaoAtivos += 1;
    }
  }

  for (const item of disponiveis) {
    const chaveTurno =
      item.turnoEfetivo && Object.prototype.hasOwnProperty.call(porTurno, item.turnoEfetivo)
        ? item.turnoEfetivo
        : "semTurno";
    porTurno[chaveTurno] += 1;

    if (item.ehGestao) {
      totalGestaoDisponiveis += 1;
      porTurnoGestao[chaveTurno] += 1;
    } else {
      totalOperacaoDisponiveis += 1;
      porTurnoOperacao[chaveTurno] += 1;
    }

    if (item.categoria && Object.prototype.hasOwnProperty.call(porCategoria, item.categoria)) {
      porCategoria[item.categoria] += 1;
    }
  }

  const temAjusteManual = Boolean(
    disponiveis.some((d) => d.alocadoManual) ||
      observacaoGeral.trim().length > 0 ||
      (Array.isArray(registroDia?.missoes) && registroDia.missoes.length > 0),
  );

  const dispPorId = new Map(disponiveis.map((d) => [d.colaborador.id, d]));
  const todosColabPorId = new Map(colaboradores.map((c) => [c.id, c]));
  const missoesDia = [];
  if (Array.isArray(registroDia?.missoes)) {
    for (const mis of registroDia.missoes) {
      if (!mis || !mis.nome) continue;
      const participantes = [];
      for (const cid of mis.colaboradorIds || []) {
        const itemDisp = dispPorId.get(cid) || null;
        const colabObj = itemDisp ? itemDisp.colaborador : todosColabPorId.get(cid) || null;
        if (!colabObj) continue;
        const postoOrigem = itemDisp && itemDisp.alocadoNoDia ? itemDisp.postoAlocadoDia || "" : "";
        const turnoOrigem = itemDisp && itemDisp.alocadoNoDia ? itemDisp.turnoAlocadoDia || "" : "";
        const cobId = mis.coberturas && mis.coberturas[cid] ? mis.coberturas[cid] : "";
        const cobItem = cobId ? dispPorId.get(cobId) || null : null;
        const cobColab = cobItem ? cobItem.colaborador : cobId ? todosColabPorId.get(cobId) || null : null;
        const precisaCobertura = Boolean(
          postoOrigem && ehPostoEssencial(postoOrigem, turnoOrigem || "abertura", ehDiaEspecial),
        );
        participantes.push({
          colaboradorId: cid,
          colaborador: colabObj,
          itemDia: itemDisp,
          postoOrigem,
          turnoOrigem,
          precisaCobertura,
          coberturaId: cobColab ? cobColab.id : "",
          coberturaColaborador: cobColab,
          coberturaItemDia: cobItem,
        });
      }
      if (participantes.length === 0) continue;
      missoesDia.push({
        id: mis.id,
        nome: mis.nome,
        horario: mis.horario || "13:00 às 15:00",
        obs: mis.obs || "",
        participantes,
        coberturasPendentes: participantes.filter((p) => p.precisaCobertura && !p.coberturaColaborador).length,
      });
    }
  }

  const gruposEmDsr = [];
  for (const grupo of gruposLista) {
    const infoGrupo = resolverDia(dataISO, grupo, feriados, {});
    if (infoGrupo && infoGrupo.situacao === "folga") {
      gruposEmDsr.push({
        id: grupo.id,
        nome: grupo.nome,
        perfil: grupo.perfil || "operacao",
      });
    }
  }

  return {
    data: dataISO,
    diaSemana,
    ehDomingo,
    ehDiaEspecial,
    feriado,
    ehLojaFechadaConfirmada,
    ehLojaFechadaPrevista,
    observacaoGeral,
    missoesDia,
    temAjusteManual,
    gruposEmDsr,
    disponiveis,
    indisponiveis,
    semConfirmacao,
    resumo: {
      totalAtivos: elegiveis.length,
      totalOperacaoAtivos,
      totalGestaoAtivos,
      totalDisponiveis: disponiveis.length,
      totalOperacaoDisponiveis,
      totalGestaoDisponiveis,
      totalIndisponiveis: indisponiveis.length,
      totalSemConfirmacao: semConfirmacao.length,
      porTurno,
      porTurnoOperacao,
      porTurnoGestao,
      porCategoria,
    },
  };
}

/**
 * Aplica filtros de turno, categoria e cargo sobre o resultado diário.
 * O filtro de turno atua sobre os disponíveis; categoria e cargo atuam em todas as listas.
 */
export function filtrarDisponibilidadeDia(
  resultadoDia,
  { turno = "todos", categoria = "todas", cargo = "todos" } = {},
) {
  const passaCategoria = (item) =>
    categoria === "todas" || item.categoria === categoria;
  const passaCargo = (item) => {
    if (cargo === "todos") return true;
    if (cargo === "operacao") return !item.ehGestao;
    if (cargo === "gestao") return Boolean(item.ehGestao);
    return (item.colaborador.cargo || "") === cargo;
  };
  const passaTurno = (item) => {
    if (turno === "todos") return true;
    if (turno === "sem_turno") return !item.turnoEfetivo;
    return item.turnoEfetivo === turno;
  };

  return {
    ...resultadoDia,
    disponiveisFiltrados: resultadoDia.disponiveis.filter(
      (item) => passaCategoria(item) && passaCargo(item) && passaTurno(item),
    ),
    indisponiveisFiltrados: resultadoDia.indisponiveis.filter(
      (item) => passaCategoria(item) && passaCargo(item),
    ),
    semConfirmacaoFiltrados: resultadoDia.semConfirmacao.filter(
      (item) => passaCategoria(item) && passaCargo(item),
    ),
  };
}

/**
 * Retorna a segunda-feira (AAAA-MM-DD) da semana ISO que contém dataISO.
 */
export function obterInicioSemanaISO(dataISO) {
  const diaSemana = obterDiaSemanaISO(dataISO);
  return somarDias(dataISO, -(diaSemana - 1));
}

/**
 * Calcula o resumo de segunda a domingo para a aba Semana.
 */
export function calcularResumoSemana(
  dataReferenciaISO,
  {
    colaboradores = [],
    excecoes = {},
    escalaDiaria = {},
    gruposConfig,
    feriados = {},
    minimoEquipeDia = null,
  },
) {
  const inicioSemanaISO = obterInicioSemanaISO(dataReferenciaISO);
  const fimSemanaISO = somarDias(inicioSemanaISO, 6);
  const dias = [];

  for (let i = 0; i < 7; i += 1) {
    const dataISO = somarDias(inicioSemanaISO, i);
    const dia = calcularDisponibilidadeDia(dataISO, {
      colaboradores,
      excecoes,
      escalaDiaria,
      gruposConfig,
      feriados,
    });

    const lojaFechada = dia.ehLojaFechadaConfirmada || dia.ehLojaFechadaPrevista;
    const baseMinimo =
      dia.resumo.totalOperacaoAtivos > 0
        ? dia.resumo.totalOperacaoDisponiveis
        : dia.resumo.totalDisponiveis;
    const abaixoDoMinimo = Boolean(
      !lojaFechada &&
        dia.resumo.totalAtivos > 0 &&
        typeof minimoEquipeDia === "number" &&
        minimoEquipeDia > 0 &&
        baseMinimo < minimoEquipeDia,
    );
    const semNinguemDisponivel = Boolean(
      !lojaFechada && dia.resumo.totalAtivos > 0 && dia.resumo.totalDisponiveis === 0,
    );
    const equipeReduzida = abaixoDoMinimo || semNinguemDisponivel;

    dias.push({
      data: dataISO,
      diaSemana: dia.diaSemana,
      ehDomingo: dia.ehDomingo,
      feriado: dia.feriado,
      ehLojaFechadaConfirmada: dia.ehLojaFechadaConfirmada,
      ehLojaFechadaPrevista: dia.ehLojaFechadaPrevista,
      resumo: dia.resumo,
      equipeReduzida,
      abaixoDoMinimo,
      temSemConfirmacao: dia.resumo.totalSemConfirmacao > 0,
    });
  }

  return {
    inicioSemanaISO,
    fimSemanaISO,
    minimoEquipeDia:
      typeof minimoEquipeDia === "number" && minimoEquipeDia > 0 ? minimoEquipeDia : null,
    dias,
  };
}

/**
 * Gera texto limpo e enxuto formatado para WhatsApp:
 * - Posto em destaque antes do nome (ex.: "• *P1:* Pessoa A").
 * - Entrada 07:00 informada sem repetir o QRF padrão da Abertura (mostra QRF apenas se atípico).
 * - Domingos/feriados sem repetição de horário padrão na Abertura e Intermédio.
 * - Ausentes agrupados em linhas compactas (DSR com grupos do dia, Férias, Atestado e Outras),
 *   sem expor observações internas de atestado/afastamento. Sem travessões.
 */
export function gerarTextoWhatsApp(resultadoDia) {
  const diaNome = capitalizarPrimeira(NOMES_DIAS_SEMANA[resultadoDia.diaSemana - 1]);
  const dataBR = formatarDataBR(resultadoDia.data);

  const linhas = [
    "*Escala Prevenção de Perdas*",
    `${diaNome}, ${dataBR}`,
  ];

  if (resultadoDia.feriado) {
    const statusTxt =
      resultadoDia.feriado.status === "loja_fechada"
        ? resultadoDia.feriado.previsto
          ? "Loja fechada (previsto)"
          : "Loja fechada"
        : resultadoDia.feriado.previsto
          ? "Feriado trabalhado (previsto)"
          : "Feriado trabalhado";
    linhas.push(`Feriado: ${resultadoDia.feriado.nome} (${statusTxt})`);
  }

  if (resultadoDia.ehDiaEspecial && !resultadoDia.ehLojaFechadaConfirmada) {
    linhas.push("Funcionamento da loja: 09:00 às 19:00 (QRF 1h10)");
  }

  linhas.push("");

  if (resultadoDia.disponiveis.length === 0) {
    linhas.push("Nenhum colaborador disponível para esta data.");
  } else {
    const temAlocacaoExplicita = resultadoDia.disponiveis.some((item) => item.alocadoNoDia);

    for (const turnoId of TURNOS_VALIDOS) {
      const listaTurno = resultadoDia.disponiveis
        .filter((item) =>
          temAlocacaoExplicita ? item.turnoAlocadoDia === turnoId && item.alocadoNoDia : item.turnoEfetivo === turnoId,
        )
        .sort((a, b) => {
          const pA = temAlocacaoExplicita ? a.postoAlocadoDia : a.postoEfetivo;
          const pB = temAlocacaoExplicita ? b.postoAlocadoDia : b.postoEfetivo;
          const rA = obterOrdemPosto(pA);
          const rB = obterOrdemPosto(pB);
          if (rA !== rB) return rA - rB;
          return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
            encurtarNomeColaborador(b.colaborador.nome),
            "pt-BR",
            { sensitivity: "base" },
          );
        });
      if (listaTurno.length === 0) continue;

      const nomeTurno = ROTULOS_TURNO[turnoId];
      if (resultadoDia.ehDiaEspecial && turnoId === "fechamento") {
        linhas.push(`*${nomeTurno} (QRF 1h10)*`);
      } else {
        const horarioTxt = obterTextoHorarioTurno(turnoId, resultadoDia.ehDiaEspecial);
        const intervaloTxt = obterTextoIntervaloTurno(turnoId, resultadoDia.ehDiaEspecial);
        const faixaTxt = intervaloTxt ? `${horarioTxt} | QRF ${intervaloTxt}` : horarioTxt;
        linhas.push(`*${nomeTurno} (${faixaTxt})*`);
      }

      for (const item of listaTurno) {
        const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
        const postoUsado = temAlocacaoExplicita ? item.postoAlocadoDia : item.postoEfetivo;
        const postoLimpo = postoUsado && postoUsado.trim() ? postoUsado.trim() : "";
        const prefixoPessoa = postoLimpo ? `*${postoLimpo}:* ${nomeCurto}` : nomeCurto;

        const extras = [];
        const intAtipico = item.intervaloDia && item.intervaloDia.trim() ? item.intervaloDia.trim() : "";
        const eh0700 = item.horarioDia === HORARIO_ABERTURA_0700_ID;

        if (eh0700) {
          // Abertura 07:00 vai para o QRF no horário normal da Abertura: só exibe QRF se for atípico
          const h0700 = obterHorarioEspecial(HORARIO_ABERTURA_0700_ID);
          if (h0700) extras.push(h0700.rotuloCurto);
          if (intAtipico) extras.push(`QRF ${intAtipico}`);
        } else if (resultadoDia.ehDiaEspecial && item.horarioDia) {
          const hEsp = obterHorarioEspecial(item.horarioDia);
          const ehHorarioPadraoDoCabecalho =
            (turnoId === "abertura" && item.horarioDia === "dom_0845") ||
            (turnoId === "intermedio" && item.horarioDia === "dom_1000");

          if (hEsp && !ehHorarioPadraoDoCabecalho) {
            const intTexto = intAtipico || `${hEsp.intervalo[0]} às ${hEsp.intervalo[1]}`;
            extras.push(`${hEsp.rotuloCurto} | QRF ${intTexto}`);
          } else if (intAtipico) {
            extras.push(`QRF ${intAtipico}`);
          }
        } else if (intAtipico) {
          extras.push(`QRF ${intAtipico}`);
        }

        if (item.tagDisponivel) extras.push(item.tagDisponivel);
        if (item.obsDia && item.obsDia.trim()) extras.push(item.obsDia.trim());
        const sufixoExtra = extras.length > 0 ? ` (${extras.join(" | ")})` : "";
        linhas.push(`• ${prefixoPessoa}${sufixoExtra}`);
      }

      linhas.push("");
    }

    const semDefinicaoLista = temAlocacaoExplicita
      ? resultadoDia.disponiveis.filter((item) => !item.alocadoNoDia)
      : resultadoDia.disponiveis.filter((item) => !item.turnoEfetivo);
    if (semDefinicaoLista.length > 0) {
      linhas.push(
        temAlocacaoExplicita
          ? `*Disponíveis sem posto (${semDefinicaoLista.length}):*`
          : `*Turno a definir (${semDefinicaoLista.length}):*`,
      );
      linhas.push(
        `• ${semDefinicaoLista.map((item) => encurtarNomeColaborador(item.colaborador.nome)).join(", ")}`,
      );
      linhas.push("");
    }
  }

  if (Array.isArray(resultadoDia.missoesDia) && resultadoDia.missoesDia.length > 0) {
    const horarioPadraoMis = "13:00 às 15:00";
    const todasPadrao = resultadoDia.missoesDia.every((m) => (m.horario || horarioPadraoMis) === horarioPadraoMis);
    linhas.push(
      todasPadrao ? `*Auditorias e Missões (${horarioPadraoMis}):*` : "*Auditorias e Missões:*",
    );
    for (const mis of resultadoDia.missoesDia) {
      const nomes = mis.participantes.map((p) => encurtarNomeColaborador(p.colaborador.nome)).join(", ");
      const horarioDif =
        !todasPadrao || (mis.horario && mis.horario !== horarioPadraoMis) ? mis.horario : "";
      const coberturasTxt = mis.participantes
        .filter((p) => p.coberturaColaborador && p.postoOrigem)
        .map((p) => `cobre ${p.postoOrigem}: ${encurtarNomeColaborador(p.coberturaColaborador.nome)}`);
      const extrasMis = [];
      if (horarioDif) extrasMis.push(horarioDif);
      if (coberturasTxt.length > 0) extrasMis.push(...coberturasTxt);
      if (mis.obs && mis.obs.trim()) extrasMis.push(mis.obs.trim());
      const sufixoMis = extrasMis.length > 0 ? ` (${extrasMis.join(" | ")})` : "";
      linhas.push(`• *${mis.nome}:* ${nomes}${sufixoMis}`);
    }
    linhas.push("");
  }

  if (resultadoDia.observacaoGeral && resultadoDia.observacaoGeral.trim()) {
    linhas.push("*Observação do dia:*");
    linhas.push(resultadoDia.observacaoGeral.trim());
    linhas.push("");
  }

  if (resultadoDia.indisponiveis.length > 0) {
    const ausDsr = [];
    const ausFerias = [];
    const ausAtestado = [];
    const ausOutras = [];

    for (const item of resultadoDia.indisponiveis) {
      const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
      if (item.motivoCodigo === "dsr") {
        ausDsr.push(nomeCurto);
      } else if (item.motivoCodigo === "ferias") {
        ausFerias.push(nomeCurto);
      } else if (item.motivoCodigo === "atestado") {
        ausAtestado.push(nomeCurto);
      } else {
        ausOutras.push(`${nomeCurto} (${item.motivoAusencia})`);
      }
    }

    linhas.push(`*Ausentes / Folgas (${resultadoDia.indisponiveis.length}):*`);
    if (ausDsr.length > 0) {
      const gruposDsrTxt =
        Array.isArray(resultadoDia.gruposEmDsr) && resultadoDia.gruposEmDsr.length > 0
          ? ` (${resultadoDia.gruposEmDsr.map((g) => g.nome).join(" · ")})`
          : "";
      linhas.push(`• *DSR${gruposDsrTxt}:* ${ausDsr.join(", ")}`);
    }
    if (ausFerias.length > 0) {
      linhas.push(`• *Férias:* ${ausFerias.join(", ")}`);
    }
    if (ausAtestado.length > 0) {
      linhas.push(`• *Atestado:* ${ausAtestado.join(", ")}`);
    }
    if (ausOutras.length > 0) {
      linhas.push(`• *Outras:* ${ausOutras.join(", ")}`);
    }
    linhas.push("");
  }

  if (resultadoDia.semConfirmacao.length > 0) {
    linhas.push(`*Escala não confirmada (${resultadoDia.semConfirmacao.length}):*`);
    for (const item of resultadoDia.semConfirmacao) {
      const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
      const grupoTxt = item.grupo ? ` (${item.grupo.nome})` : "";
      linhas.push(`• ${nomeCurto}${grupoTxt}: confirmar na escala oficial`);
    }
    linhas.push("");
  }

  return linhas.join("\n").trim();
}
