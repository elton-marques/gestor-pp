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

export const TURNOS_REFERENCIA = Object.freeze({
  abertura: Object.freeze({
    id: "abertura",
    nome: "Abertura",
    semana: Object.freeze({
      entrada: "07:45",
      saida: "17:40",
      intervalo: Object.freeze(["11:30", "13:00"]),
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
  }),
  fechamento: Object.freeze({
    id: "fechamento",
    nome: "Fechamento",
    semana: Object.freeze({
      entrada: "11:00",
      saida: "20:54",
      intervalo: Object.freeze(["15:00", "16:30"]),
    }),
  }),
});

/**
 * Retorna texto amigável do horário de referência de um turno.
 */
export function obterTextoHorarioTurno(turnoId) {
  const ref = TURNOS_REFERENCIA[turnoId];
  if (!ref) return "";
  return `${ref.semana.entrada} às ${ref.semana.saida}`;
}

/**
 * Retorna texto amigável do intervalo (1h30) de um turno.
 */
export function obterTextoIntervaloTurno(turnoId) {
  const ref = TURNOS_REFERENCIA[turnoId];
  if (!ref || !Array.isArray(ref.semana.intervalo) || ref.semana.intervalo.length < 2) {
    return "";
  }
  return `${ref.semana.intervalo[0]} às ${ref.semana.intervalo[1]}`;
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

export const POSTOS_ESSENCIAIS_PP = Object.freeze([
  "Gestão",
  "CFTV",
  "P1",
  "P4",
  "P5",
  "P7",
  "Self Checkout",
]);

function normalizarNomePosto(posto) {
  return String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CHAVES_POSTOS_ESSENCIAIS_OPERACAO = new Set(
  ["CFTV", "P1", "P4", "P5", "P7", "Self Checkout"].map(normalizarNomePosto),
);

/**
 * Retorna true se o posto for essencial (não pode ficar sem cobertura):
 * - No Intermédio, NENHUM posto é obrigatório.
 * - Na Abertura e no Fechamento: Gestão, CFTV, P1, P4, P5, P7 e Self Checkout.
 */
export function ehPostoEssencial(posto, turnoId = null) {
  if (turnoId === "intermedio") return false;
  const norm = normalizarNomePosto(posto);
  if (!norm) return false;
  if (norm === "gestao") {
    return turnoId === null || turnoId === "abertura" || turnoId === "fechamento";
  }
  if (norm === "selfcheckout") return true;
  return CHAVES_POSTOS_ESSENCIAIS_OPERACAO.has(norm);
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
  const ehDiaEspecial = ehDomingo || ehFeriadoTrabalhado;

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
    disponiveis.some((d) => d.alocadoManual) || observacaoGeral.trim().length > 0,
  );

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
 * Gera texto limpo formatado para WhatsApp, agrupado por turno com horários de referência,
 * nome + posto + grupo e resumo de ausências no final. Sem travessões.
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

  linhas.push("");

  if (resultadoDia.disponiveis.length === 0) {
    linhas.push("Nenhum colaborador disponível para esta data.");
  } else {
    const temAlocacaoExplicita = resultadoDia.disponiveis.some((item) => item.alocadoNoDia);
    if (resultadoDia.resumo.totalGestaoDisponiveis > 0) {
      linhas.push(
        `Operação: ${resultadoDia.resumo.totalOperacaoDisponiveis} | Gestão: ${resultadoDia.resumo.totalGestaoDisponiveis}`,
      );
      linhas.push("");
    }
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

      const qtdOper = listaTurno.filter((i) => !i.ehGestao).length;
      const qtdGest = listaTurno.length - qtdOper;
      const contagemTxt =
        qtdGest > 0
          ? qtdOper > 0
            ? `${qtdOper} oper. + ${qtdGest} gestão`
            : `${qtdGest} gestão`
          : `${qtdOper} oper.`;

      const horarioTxt = obterTextoHorarioTurno(turnoId);
      const intervaloTxt = obterTextoIntervaloTurno(turnoId);
      const nomeTurno = ROTULOS_TURNO[turnoId];
      const faixaTxt = intervaloTxt ? `${horarioTxt} | Int. ${intervaloTxt}` : horarioTxt;
      linhas.push(`*${nomeTurno} (${faixaTxt})* (${contagemTxt})`);

      for (const item of listaTurno) {
        const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
        const postoUsado = temAlocacaoExplicita ? item.postoAlocadoDia : item.postoEfetivo;
        const postoTxt = postoUsado && postoUsado.trim() ? ` (${postoUsado.trim()})` : "";
        const extras = [];
        if (item.tagDisponivel) extras.push(item.tagDisponivel);
        if (item.obsDia && item.obsDia.trim()) extras.push(item.obsDia.trim());
        const sufixoExtra = extras.length > 0 ? ` [${extras.join(" | ")}]` : "";
        linhas.push(`• ${nomeCurto}${postoTxt}${sufixoExtra}`);
      }

      linhas.push("");
    }

    const semDefinicaoLista = temAlocacaoExplicita
      ? resultadoDia.disponiveis.filter((item) => !item.alocadoNoDia)
      : resultadoDia.disponiveis.filter((item) => !item.turnoEfetivo);
    if (semDefinicaoLista.length > 0) {
      linhas.push(
        temAlocacaoExplicita
          ? `*Disponíveis sem posto* (${semDefinicaoLista.length})`
          : `*Turno a definir* (${semDefinicaoLista.length})`,
      );
      for (const item of semDefinicaoLista) {
        const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
        linhas.push(`• ${nomeCurto}`);
      }
      linhas.push("");
    }
  }

  if (resultadoDia.observacaoGeral && resultadoDia.observacaoGeral.trim()) {
    linhas.push("*Observação do dia:*");
    linhas.push(resultadoDia.observacaoGeral.trim());
    linhas.push("");
  }

  if (resultadoDia.indisponiveis.length > 0) {
    linhas.push(`*Ausentes / Folgas (${resultadoDia.indisponiveis.length}):*`);
    for (const item of resultadoDia.indisponiveis) {
      const nomeCurto = encurtarNomeColaborador(item.colaborador.nome);
      const obsExcecao =
        item.infoDia && item.infoDia.excecao && item.infoDia.excecao.obs
          ? ` (${item.infoDia.excecao.obs})`
          : "";
      linhas.push(`• ${nomeCurto}: ${item.motivoAusencia}${obsExcecao}`);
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
