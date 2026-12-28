import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HORARIOS_ESPECIAIS_DOMFER,
  HORARIO_ABERTURA_0700_ID,
  POSTOS_ESSENCIAIS_DOMFER_PP,
  POSTOS_ESSENCIAIS_PP,
  agruparQrfDoDia,
  calcularDisponibilidadeDia,
  calcularResumoSemana,
  ehElegivelAbertura0700,
  ehPostoEssencial,
  ehPostoPreferencialColaborador,
  filtrarDisponibilidadeDia,
  gerarSugestoesInteligentesTurno,
  gerarTextoWhatsApp,
  obterOpcoesHorarioDomFer,
  obterOrdemPosto,
  obterProficienciaColaborador,
  obterTextoHorarioTurno,
  obterTextoIntervaloTurno,
  resolverQrfColaboradorNoDia,
} from "../public/js/disponibilidade.js";
import {
  agruparAusentesDoDia,
  ehPostoCftv,
  ehPostoGestao,
  normalizarHoraHHMM,
  somarMinutosHHMM,
} from "../public/js/views/dia.js";
import {
  agruparExcecoesPorPeriodo,
  filtrarColaboradoresEquipe,
  gerarCsvMatrizProficiencia,
  listarExcecoesOrdenadas,
  resumirProficienciaColaborador,
} from "../public/js/views/equipe.js";
import {
  ROTULOS_TURNO,
  obterClasseCargo,
  obterClasseGrupo,
  obterClassePosto,
  obterRotuloCargo,
} from "../public/js/ui.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "public", "data");

async function carregarBase() {
  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  const feriados = JSON.parse(await readFile(path.join(dataDir, "feriados.json"), "utf8"));
  return { gruposConfig, feriados };
}

test("separa Disponíveis, Ausentes (com motivos) e filtra por turno e categoria", async () => {
  const { gruposConfig, feriados } = await carregarBase();

  // 2026-12-28 é segunda-feira (Semana 3 desde 2026-12-14):
  // D1 semana 3 folga [3, 7] -> segunda trabalha
  // D2 semana 3 folga [6, 7] -> segunda trabalha
  // D3 semana 3 folga [1, 5] -> segunda folga da escala
  // D4 semana 3 folga [2, 4] -> segunda trabalha
  // HP1 semana 3 folga [1, 6] -> segunda folga da escala
  // HP2 semana 3 folga [3, 4] -> segunda trabalha
  const colaboradores = [
    { id: "c1", nome: "Colaborador 1", matricula: "1001", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Portaria", ativo: true },
    { id: "c2", nome: "Colaborador 2", matricula: "1002", cargo: "auxiliar_2", grupoId: "d2", turnoPadrao: "intermedio", postoPadrao: "", ativo: true },
    { id: "c3", nome: "Colaborador 3", matricula: "1003", cargo: "encarregado", grupoId: "d3", turnoPadrao: "fechamento", postoPadrao: "", ativo: true },
    { id: "c4", nome: "Colaborador 4", matricula: "1004", cargo: "supervisor", grupoId: "d4", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c5", nome: "Colaboradora 5", matricula: "1005", cargo: "gerente", grupoId: "hp1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c6", nome: "Colaboradora 6", matricula: "1006", cargo: "auxiliar_2", grupoId: "hp2", turnoPadrao: "fechamento", postoPadrao: "CFTV", ativo: true },
    { id: "c7", nome: "Colaborador Inativo", matricula: "1007", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: false },
  ];

  const excecoes = {
    c2: { "2026-12-28": { tipo: "folga_banco_horas", obs: "Compensação", trocaId: null } },
    c4: {
      "2026-12-28": { tipo: "folga_extra", obs: "Troca combinada", trocaId: "troca-1" },
      "2026-12-29": { tipo: "trabalho_extra", obs: "Troca combinada", trocaId: "troca-1" },
    },
  };

  // Ajuste manual pontual: c1 vai para fechamento neste dia sem mudar turnoPadrao
  const escalaDiaria = {
    "2026-12-28": {
      alocacoes: {
        c1: { turno: "fechamento", posto: "Doca", obs: "Cobertura" },
      },
      observacaoGeral: "Atenção ao recebimento",
    },
  };

  const dia = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    excecoes,
    escalaDiaria,
    gruposConfig,
    feriados,
  });

  // Inativos não entram
  assert.equal(dia.resumo.totalAtivos, 6);
  // Disponíveis: c1 (D1, ajustado para fechamento) e c6 (HP2, fechamento)
  assert.equal(dia.resumo.totalDisponiveis, 2);
  assert.equal(dia.resumo.porTurno.fechamento, 2);
  assert.equal(dia.resumo.porCategoria.Masculino, 1);
  assert.equal(dia.resumo.porCategoria.Feminino, 1);

  const c1Item = dia.disponiveis.find((x) => x.colaborador.id === "c1");
  assert.equal(c1Item.turnoEfetivo, "fechamento");
  assert.equal(c1Item.postoEfetivo, "Doca");
  assert.equal(c1Item.alocadoManual, true);
  assert.equal(colaboradores[0].turnoPadrao, "abertura"); // turno padrão intacto

  // Indisponíveis: c2 (Folga de banco de horas), c3 (DSR), c4 (Troca de folga), c5 (DSR)
  assert.equal(dia.resumo.totalIndisponiveis, 4);
  const motivosPorId = Object.fromEntries(
    dia.indisponiveis.map((x) => [x.colaborador.id, x.motivoAusencia]),
  );
  assert.equal(motivosPorId.c2, "Folga de banco de horas");
  assert.equal(motivosPorId.c3, "DSR");
  assert.equal(motivosPorId.c4, "Troca de folga");
  assert.equal(motivosPorId.c5, "DSR");

  // Filtros
  const soFem = filtrarDisponibilidadeDia(dia, { turno: "todos", categoria: "Feminino" });
  assert.equal(soFem.disponiveisFiltrados.length, 1);
  assert.equal(soFem.disponiveisFiltrados[0].colaborador.id, "c6");
  assert.equal(soFem.indisponiveisFiltrados.length, 1);
  assert.equal(soFem.indisponiveisFiltrados[0].colaborador.id, "c5");

  const soAbertura = filtrarDisponibilidadeDia(dia, { turno: "abertura", categoria: "todas" });
  assert.equal(soAbertura.disponiveisFiltrados.length, 0);

  const soAux2 = filtrarDisponibilidadeDia(dia, { cargo: "auxiliar_2" });
  assert.equal(soAux2.disponiveisFiltrados.length, 1);
  assert.equal(soAux2.disponiveisFiltrados[0].colaborador.id, "c6");
  assert.equal(soAux2.indisponiveisFiltrados.length, 1);
  assert.equal(soAux2.indisponiveisFiltrados[0].colaborador.id, "c2");
});

test("regra crítica: após 2027-01-03 grupos parciais D2, D3, HP2 e I1 entram em semConfirmacao", async () => {
  const { gruposConfig, feriados } = await carregarBase();

  const colaboradores = [
    { id: "c1", nome: "Pessoa D1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c2", nome: "Pessoa D2", grupoId: "d2", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c3", nome: "Pessoa D3", grupoId: "d3", turnoPadrao: "intermedio", postoPadrao: "", ativo: true },
    { id: "c4", nome: "Pessoa D4", grupoId: "d4", turnoPadrao: "fechamento", postoPadrao: "", ativo: true },
    { id: "c5", nome: "Pessoa HP1", grupoId: "hp1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c6", nome: "Pessoa HP2", grupoId: "hp2", turnoPadrao: "intermedio", postoPadrao: "", ativo: true },
    { id: "c7", nome: "Pessoa I1", grupoId: "i1", turnoPadrao: "fechamento", postoPadrao: "", ativo: true },
  ];

  // 2027-01-04 (segunda-feira, fora da vigência de D2, D3, HP2 e I1)
  const dia = calcularDisponibilidadeDia("2027-01-04", {
    colaboradores,
    gruposConfig,
    feriados,
  });

  const idsSemConf = dia.semConfirmacao.map((x) => x.colaborador.id).sort();
  assert.deepEqual(idsSemConf, ["c2", "c3", "c6", "c7"]);
  assert.equal(dia.resumo.totalSemConfirmacao, 4);

  // Os 3 grupos completos (D1, D4, HP1) permanecem resolvidos normalmente
  assert.equal(dia.resumo.totalDisponiveis + dia.resumo.totalIndisponiveis, 3);
});

test("Natal 2026-12-25 marca Feriado (loja fechada) como indisponível", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa D1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
  ];

  const dia = calcularDisponibilidadeDia("2026-12-25", {
    colaboradores,
    gruposConfig,
    feriados,
  });

  assert.equal(dia.resumo.totalDisponiveis, 0);
  assert.equal(dia.resumo.totalIndisponiveis, 1);
  assert.equal(dia.indisponiveis[0].motivoAusencia, "Feriado (loja fechada)");
});

test("resumo semanal (segunda a domingo) sinaliza equipe reduzida conforme mínimo configurado", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa 1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c2", nome: "Pessoa 2", grupoId: "d4", turnoPadrao: "fechamento", postoPadrao: "", ativo: true },
  ];

  const semana = calcularResumoSemana("2026-12-30", {
    colaboradores,
    gruposConfig,
    feriados,
    minimoEquipeDia: 2,
  });

  assert.equal(semana.inicioSemanaISO, "2026-12-28");
  assert.equal(semana.fimSemanaISO, "2027-01-03");
  assert.equal(semana.dias.length, 7);

  // Quarta 2026-12-30: D1 folga [3, 7] -> apenas 1 disponível (< 2 => equipeReduzida)
  const quarta = semana.dias.find((d) => d.data === "2026-12-30");
  assert.equal(quarta.resumo.totalDisponiveis, 1);
  assert.equal(quarta.equipeReduzida, true);

  // Segunda 2026-12-28: D1 trabalha e D4 trabalha -> 2 disponíveis
  const segunda = semana.dias.find((d) => d.data === "2026-12-28");
  assert.equal(segunda.resumo.totalDisponiveis, 2);
  assert.equal(segunda.equipeReduzida, false);
});

test("gerarTextoWhatsApp formata por turno com horários de referência, ausências e sem travessões", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa Um", matricula: "2040", cargo: "encarregado", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Portaria", ativo: true },
    { id: "c2", nome: "Pessoa Dois", matricula: "", cargo: "auxiliar_1", grupoId: "d4", turnoPadrao: "fechamento", postoPadrao: "Salão", ativo: true },
    { id: "c3", nome: "Pessoa Três", matricula: "", cargo: "auxiliar_2", grupoId: "hp1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
    { id: "c4", nome: "Pessoa Quatro", matricula: "", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
  ];
  const excecoes = {
    c3: { "2026-12-27": { tipo: "ferias", obs: "", trocaId: null } },
    c4: { "2026-12-27": { tipo: "atestado", obs: "", trocaId: null } },
  };

  // 2026-12-27 é domingo (Semana 2: D1 folga [2,3] -> trabalha; D4 folga [1,7] -> folga)
  const diaDomingo = calcularDisponibilidadeDia("2026-12-27", {
    colaboradores,
    excecoes,
    gruposConfig,
    feriados,
  });

  const texto = gerarTextoWhatsApp(diaDomingo);
  assert.equal(texto.includes("—"), false, "Texto do WhatsApp não deve conter travessões");
  assert.match(texto, /Funcionamento da loja: 09:00 às 19:00 \(QRF 1h10\)/);
  assert.match(texto, /\*Abertura \(08:45 às 18:00 \| QRF 12:00 às 13:10\)\*/);
  assert.match(texto, /• \*Portaria:\* Pessoa Um/);
  assert.match(texto, /\*Ausentes \/ Folgas \(3\):\*/);
  assert.match(texto, /• \*DSR[^*]*:\* Pessoa Dois/);
  assert.match(texto, /• \*Férias:\* Pessoa Três/);
  assert.match(texto, /• \*Atestado:\* Pessoa Quatro/);

  // Dias de semana e sábados (intervalo 1h30)
  assert.equal(obterTextoHorarioTurno("abertura", false), "07:45 às 17:40");
  assert.equal(obterTextoHorarioTurno("intermedio", false), "09:00 às 19:00");
  assert.equal(obterTextoHorarioTurno("fechamento", false), "11:00 às 20:54");
  assert.equal(obterTextoIntervaloTurno("abertura", false), "11:30 às 13:00");
  assert.equal(obterTextoIntervaloTurno("intermedio", false), "13:00 às 14:30");
  assert.equal(obterTextoIntervaloTurno("fechamento", false), "15:00 às 16:30");

  // Domingos e feriados (intervalo 1h10)
  assert.equal(obterTextoHorarioTurno("abertura", true), "08:45 às 18:00");
  assert.equal(obterTextoIntervaloTurno("abertura", true), "12:00 às 13:10");
  assert.equal(obterTextoHorarioTurno("intermedio", true), "10:00 às 19:30");
  assert.equal(obterTextoIntervaloTurno("intermedio", true), "13:10 às 14:20");
  assert.match(obterTextoHorarioTurno("fechamento", true), /10:00 \/ 10:30 \/ 11:00/);
  assert.equal(obterOpcoesHorarioDomFer("fechamento").length, 3);
  assert.equal(HORARIOS_ESPECIAIS_DOMFER.dom_1000.rotuloCurto, "10:00 às 19:30");
  assert.equal(HORARIOS_ESPECIAIS_DOMFER.dom_1030.rotuloCurto, "10:30 às 20:30");
  assert.equal(HORARIOS_ESPECIAIS_DOMFER.dom_1100.rotuloCurto, "11:00 às 20:30");
});

test("colaboradores sem turno padrão definido são contabilizados em semTurno", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa Sem Turno", grupoId: "x", turnoPadrao: "", postoPadrao: "", ativo: true },
  ];
  // 2026-12-28 (segunda, semana 3 de X: folga [1,4] -> folga); 2026-12-29 (terça -> trabalha)
  const dia = calcularDisponibilidadeDia("2026-12-29", {
    colaboradores,
    gruposConfig,
    feriados,
  });
  assert.equal(dia.resumo.totalDisponiveis, 1);
  assert.equal(dia.resumo.porTurno.semTurno, 1);
  assert.equal(dia.disponiveis[0].turnoEfetivo, "");
});

test("agruparExcecoesPorPeriodo agrupa dias consecutivos e preserva trocas individuais", () => {
  const mapa = {
    "2027-01-05": { tipo: "ferias", obs: "1ª parcela", trocaId: null },
    "2027-01-06": { tipo: "ferias", obs: "1ª parcela", trocaId: null },
    "2027-01-07": { tipo: "ferias", obs: "1ª parcela", trocaId: null },
    "2027-01-10": { tipo: "trabalho_extra", obs: "", trocaId: "troca-abc" },
    "2027-01-11": { tipo: "folga_extra", obs: "", trocaId: "troca-abc" },
  };

  const ordenadas = listarExcecoesOrdenadas(mapa);
  const agrupadas = agruparExcecoesPorPeriodo(ordenadas);

  assert.equal(agrupadas.length, 3);
  assert.equal(agrupadas[0].dataInicio, "2027-01-05");
  assert.equal(agrupadas[0].dataFim, "2027-01-07");
  assert.equal(agrupadas[0].datas.length, 3);
  assert.equal(agrupadas[1].trocaId, "troca-abc");
  assert.equal(agrupadas[2].trocaId, "troca-abc");
});

test("prioridade de turno e posto respeita: ajuste do dia > definição do mês > padrão do colaborador", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    {
      id: "c1",
      nome: "Pessoa Rotativa",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "Salão",
      alocacaoMensal: {
        "2027-01": { turno: "fechamento", posto: "Portaria" },
      },
      ativo: true,
    },
  ];

  // Em 2026-12-28 (Dezembro): usa padrão (abertura / Salão)
  const dez = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
  });
  assert.equal(dez.disponiveis[0].turnoEfetivo, "abertura");
  assert.equal(dez.disponiveis[0].postoEfetivo, "Salão");
  assert.equal(dez.disponiveis[0].usaDefinicaoMensal, false);

  // Em 2027-01-05 (Janeiro, D1 trabalha): usa definição do mês (fechamento / Portaria)
  const jan = calcularDisponibilidadeDia("2027-01-05", {
    colaboradores,
    gruposConfig,
    feriados,
  });
  assert.equal(jan.disponiveis[0].turnoEfetivo, "fechamento");
  assert.equal(jan.disponiveis[0].postoEfetivo, "Portaria");
  assert.equal(jan.disponiveis[0].usaDefinicaoMensal, true);
  assert.equal(jan.disponiveis[0].alocadoManual, false);

  // Com ajuste pontual no dia 2027-01-05: vence sobre a definição mensal
  const janAjustado = calcularDisponibilidadeDia("2027-01-05", {
    colaboradores,
    escalaDiaria: {
      "2027-01-05": {
        alocacoes: { c1: { turno: "intermedio", posto: "CFTV", obs: "Cobertura" } },
        observacaoGeral: "",
      },
    },
    gruposConfig,
    feriados,
  });
  assert.equal(janAjustado.disponiveis[0].turnoEfetivo, "intermedio");
  assert.equal(janAjustado.disponiveis[0].postoEfetivo, "CFTV");
  assert.equal(janAjustado.disponiveis[0].alocadoManual, true);
});

test("ordena disponíveis na Escala do Dia por posto: CFTV, P1..P8, Móveis, Self Checkout e Gestão", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  // 2026-12-28 (segunda, semana 3): D1 trabalha
  const colaboradores = [
    { id: "c1", nome: "Pessoa A", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Self Checkout", ativo: true },
    { id: "c2", nome: "Pessoa B", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P8", ativo: true },
    { id: "c3", nome: "Pessoa C", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Móvel 3 Cinefoto", ativo: true },
    { id: "c4", nome: "Pessoa D", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Móvel 1 Não Construção", ativo: true },
    { id: "c5", nome: "Pessoa E", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Móvel 2 Construção", ativo: true },
    { id: "c6", nome: "Pessoa F", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Móvel Geral", ativo: true },
    { id: "c7", nome: "Pessoa G", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P1", ativo: true },
    { id: "c8", nome: "Pessoa H", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "CFTV", ativo: true },
    { id: "c9", nome: "Pessoa I", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P4", ativo: true },
    { id: "c10", nome: "Pessoa J", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "Gestão", ativo: true },
    { id: "c11", nome: "Pessoa K", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "", ativo: true },
  ];

  const dia = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
  });

  const postosOrdenados = dia.disponiveis.map((item) => item.postoEfetivo);
  assert.deepEqual(postosOrdenados, [
    "Gestão",
    "CFTV",
    "P1",
    "P4",
    "P8",
    "Móvel Geral",
    "Móvel 1 Não Construção",
    "Móvel 2 Construção",
    "Móvel 3 Cinefoto",
    "Self Checkout",
    "",
  ]);
  assert.ok(obterOrdemPosto("Gestão") < obterOrdemPosto("CFTV"));
  assert.ok(obterOrdemPosto("CFTV") < obterOrdemPosto("P1"));
  assert.ok(obterOrdemPosto("P1") < obterOrdemPosto("P8"));
  assert.ok(obterOrdemPosto("Móvel Geral") < obterOrdemPosto("Móvel 1 Não Construção"));
  assert.ok(obterOrdemPosto("Móvel 1 Não Construção") < obterOrdemPosto("Móvel 2 Construção"));
  assert.ok(obterOrdemPosto("Móvel 2 Construção") < obterOrdemPosto("Móvel 3 Cinefoto"));
  assert.ok(obterOrdemPosto("Móvel 3 Cinefoto") < obterOrdemPosto("Self Checkout"));

  // Postos essenciais:
  // - Seg a Sáb (ehDiaEspecial = false): Gestão, CFTV, P1, P4, P5, P6, P7, P8 e Self Checkout
  // - Domingos e Feriados (ehDiaEspecial = true): Gestão, CFTV, P1, P4, P5, P7 e Self Checkout (P6 e P8 opcionais)
  // - Intermédio: NENHUM posto obrigatório
  assert.deepEqual([...POSTOS_ESSENCIAIS_PP], [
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
  assert.deepEqual([...POSTOS_ESSENCIAIS_DOMFER_PP], [
    "Gestão",
    "CFTV",
    "P1",
    "P4",
    "P5",
    "P7",
    "Self Checkout",
  ]);
  assert.equal(ehPostoEssencial("Gestão", "abertura", false), true);
  assert.equal(ehPostoEssencial("Gestão", "fechamento", false), true);
  assert.equal(ehPostoEssencial("Gestão", "intermedio", false), false);
  for (const p of ["Gestão", "CFTV", "P1", "P4", "P5", "P6", "P7", "P8", "Self Checkout"]) {
    assert.equal(ehPostoEssencial(p, "abertura", false), true, `${p} deve ser essencial seg-sáb na Abertura`);
    assert.equal(ehPostoEssencial(p, "fechamento", false), true, `${p} deve ser essencial seg-sáb no Fechamento`);
    assert.equal(ehPostoEssencial(p, "intermedio", false), false, `${p} não deve ser obrigatório no Intermédio`);
  }
  assert.equal(ehPostoEssencial("P6", "abertura", true), false, "P6 é opcional aos domingos e feriados");
  assert.equal(ehPostoEssencial("P8", "fechamento", true), false, "P8 é opcional aos domingos e feriados");
  assert.equal(ehPostoEssencial("P1", "abertura", true), true, "P1 continua essencial aos domingos e feriados");
  assert.equal(ehPostoEssencial("Móvel Geral", "abertura", false), false);

  // Normalização de acentos em Gestão e CFTV na tela Dia
  assert.equal(ehPostoGestao("Gestão"), true);
  assert.equal(ehPostoGestao("gestao"), true);
  assert.equal(ehPostoGestao("P1"), false);
  assert.equal(ehPostoCftv("CFTV"), true);
});

test("filtrarColaboradoresEquipe filtra por perfil (Auxiliares/Gestão) e horário padrão", async () => {
  const { gruposConfig } = await carregarBase();
  const gruposPorId = new Map(gruposConfig.grupos.map((g) => [g.id, g]));
  const colaboradores = [
    { id: "a1", nome: "Pessoa N1", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", ativo: true },
    { id: "a2", nome: "Pessoa N2", cargo: "auxiliar_2", grupoId: "hp1", turnoPadrao: "fechamento", ativo: true },
    { id: "g1", nome: "Pessoa Enc", cargo: "encarregado", grupoId: "x", turnoPadrao: "abertura", ativo: true },
    { id: "g2", nome: "Pessoa Sup", cargo: "supervisor", grupoId: "y", turnoPadrao: "", ativo: true },
    { id: "g3", nome: "Pessoa Ger", cargo: "gerente", grupoId: "z", turnoPadrao: "intermedio", ativo: true },
  ];

  const soAux = filtrarColaboradoresEquipe(colaboradores, gruposPorId, { filtroPerfil: "auxiliares" });
  assert.deepEqual(soAux.map((c) => c.id), ["a1", "a2"]);

  const soGestao = filtrarColaboradoresEquipe(colaboradores, gruposPorId, { filtroPerfil: "gestao" });
  assert.deepEqual(soGestao.map((c) => c.id), ["g1", "g3", "g2"]);

  const soAbertura = filtrarColaboradoresEquipe(colaboradores, gruposPorId, { filtroTurno: "abertura" });
  assert.deepEqual(soAbertura.map((c) => c.id), ["g1", "a1"]);

  const semTurno = filtrarColaboradoresEquipe(colaboradores, gruposPorId, { filtroTurno: "sem_turno" });
  assert.deepEqual(semTurno.map((c) => c.id), ["g2"]);
});

test("separa contagem de Operação e Gestão nos disponíveis e atribui cores distintas a cargos e postos", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  // 2026-12-28 (segunda, semana 3): D1 trabalha, Y semana 3 folga [3,6] -> segunda trabalha
  const colaboradores = [
    { id: "o1", nome: "Operador 1", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P1", ativo: true },
    { id: "o2", nome: "Operador 2", cargo: "auxiliar_2", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "CFTV", ativo: true },
    { id: "g1", nome: "Gestor 1", cargo: "supervisor", grupoId: "y", turnoPadrao: "abertura", postoPadrao: "Gestão", ativo: true },
  ];

  const dia = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
  });

  assert.equal(dia.resumo.totalDisponiveis, 3);
  assert.equal(dia.resumo.totalOperacaoDisponiveis, 2);
  assert.equal(dia.resumo.totalGestaoDisponiveis, 1);
  assert.equal(dia.resumo.porTurnoOperacao.abertura, 2);
  assert.equal(dia.resumo.porTurnoGestao.abertura, 1);

  const soOper = filtrarDisponibilidadeDia(dia, { cargo: "operacao" });
  assert.equal(soOper.disponiveisFiltrados.length, 2);
  const soGest = filtrarDisponibilidadeDia(dia, { cargo: "gestao" });
  assert.equal(soGest.disponiveisFiltrados.length, 1);

  const texto = gerarTextoWhatsApp(dia);
  assert.match(texto, /• \*Gestão:\* Gestor 1/);
  assert.match(texto, /• \*CFTV:\* Operador 2/);
  assert.match(texto, /• \*P1:\* Operador 1/);

  // Cada cargo tem sua própria classe de cor
  const classesCargos = new Set([
    obterClasseCargo("auxiliar_1"),
    obterClasseCargo("auxiliar_2"),
    obterClasseCargo("encarregado"),
    obterClasseCargo("supervisor"),
    obterClasseCargo("gerente"),
  ]);
  assert.equal(classesCargos.size, 5);

  // Cada posto padrão tem sua própria classe de cor
  const classesPostos = new Set([
    obterClassePosto("CFTV"),
    obterClassePosto("P1"),
    obterClassePosto("P4"),
    obterClassePosto("P5"),
    obterClassePosto("P6"),
    obterClassePosto("P7"),
    obterClassePosto("P8"),
    obterClassePosto("Móvel Geral"),
    obterClassePosto("Móvel 2 Construção"),
    obterClassePosto("Móvel 1 Não Construção"),
    obterClassePosto("Móvel 3 Cinefoto"),
    obterClassePosto("Self Checkout"),
    obterClassePosto("Gestão"),
  ]);
  assert.equal(classesPostos.size, 13);

  // Rótulos atualizados (Intermédio, Nível 1 / Nível 2)
  assert.equal(ROTULOS_TURNO.intermedio, "Intermédio");
  assert.equal(obterRotuloCargo("auxiliar_1", { curto: true }), "Nível 1");
  assert.equal(obterRotuloCargo("auxiliar_2", { curto: true }), "Nível 2");

  // Cada grupo tem classe própria
  const classesGrupos = new Set([
    "d1",
    "d2",
    "d3",
    "d4",
    "hp1",
    "hp2",
    "i1",
    "x",
    "y",
    "z",
  ].map((g) => obterClasseGrupo(g)));
  assert.equal(classesGrupos.size, 10);

  // Grupos em DSR na segunda 2026-12-28 (semana 3: D3 [1,5], HP1 [1,6], X [1,4])
  const idsDsr = dia.gruposEmDsr.map((g) => g.id).sort();
  assert.deepEqual(idsDsr, ["d3", "hp1", "x"]);
});

test("v2.1: dia começa sem alocação automática (usa sugestões) e agrupa ausentes em Atestado, DSR, Férias e Outras", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa A", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P1", ativo: true },
    { id: "c2", nome: "Pessoa B", cargo: "auxiliar_1", grupoId: "d3", turnoPadrao: "abertura", postoPadrao: "P4", ativo: true },
    { id: "c3", nome: "Pessoa C", cargo: "auxiliar_2", grupoId: "d1", turnoPadrao: "fechamento", postoPadrao: "CFTV", ativo: true },
    { id: "c4", nome: "Pessoa D", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "fechamento", postoPadrao: "P5", ativo: true },
    { id: "c5", nome: "Pessoa E", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", postoPadrao: "P7", ativo: true },
  ];
  const excecoes = {
    c3: { "2026-12-28": { tipo: "ferias", obs: "", trocaId: null } },
    c4: { "2026-12-28": { tipo: "atestado", obs: "", trocaId: null } },
    c5: { "2026-12-28": { tipo: "folga_banco_horas", obs: "", trocaId: null } },
  };

  // Sem alocação salva no dia: c1 é disponível com sugestão P1/abertura, mas alocadoNoDia === false
  const diaLimpo = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    excecoes,
    gruposConfig,
    feriados,
  });
  assert.equal(diaLimpo.disponiveis.length, 1);
  assert.equal(diaLimpo.disponiveis[0].alocadoNoDia, false);
  assert.equal(diaLimpo.disponiveis[0].turnoSugerido, "abertura");
  assert.equal(diaLimpo.disponiveis[0].postoSugerido, "P1");

  // Agrupamento fixo de ausências: Atestado -> DSR -> Férias -> Outras
  const gruposAus = agruparAusentesDoDia(diaLimpo.indisponiveis);
  assert.deepEqual(
    gruposAus.map((g) => g.id),
    ["atestado", "dsr", "ferias", "outras"],
  );
  assert.equal(gruposAus[0].itens[0].colaborador.id, "c4");
  assert.equal(gruposAus[1].itens[0].colaborador.id, "c2");
  assert.equal(gruposAus[2].itens[0].colaborador.id, "c3");
  assert.equal(gruposAus[3].itens[0].colaborador.id, "c5");

  // Com alocação explícita salva no dia (mesmo sendo igual ao padrão): alocadoNoDia === true
  const diaAlocado = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    excecoes,
    escalaDiaria: {
      "2026-12-28": {
        alocacoes: { c1: { turno: "abertura", posto: "P1", obs: "" } },
        observacaoGeral: "",
      },
    },
    gruposConfig,
    feriados,
  });
  assert.equal(diaAlocado.disponiveis[0].alocadoNoDia, true);
  assert.equal(diaAlocado.disponiveis[0].turnoAlocadoDia, "abertura");
  assert.equal(diaAlocado.disponiveis[0].postoAlocadoDia, "P1");

  // Horário individual de domingo (ex.: Fechamento 10:00 às 19:30 int. 13:10 às 14:20) entra no WhatsApp
  const diaDom = calcularDisponibilidadeDia("2026-12-27", {
    colaboradores: [colaboradores[0]],
    escalaDiaria: {
      "2026-12-27": {
        alocacoes: { c1: { turno: "fechamento", posto: "P1", obs: "", horario: "dom_1000" } },
        observacaoGeral: "",
      },
    },
    gruposConfig,
    feriados,
  });
  assert.equal(diaDom.ehDiaEspecial, true);
  assert.equal(diaDom.disponiveis[0].horarioDia, "dom_1000");
  const wppDom = gerarTextoWhatsApp(diaDom);
  assert.match(wppDom, /\*Fechamento \(QRF 1h10\)\*/);
  assert.match(wppDom, /• \*P1:\* Pessoa A \(10:00 às 19:30 \| QRF 13:10 às 14:20\)/);

  // Abertura de domingo com padrão dom_0845 NÃO repete horário/QRF na linha
  const diaDomAberturaPadrao = calcularDisponibilidadeDia("2026-12-27", {
    colaboradores: [colaboradores[0]],
    escalaDiaria: {
      "2026-12-27": {
        alocacoes: { c1: { turno: "abertura", posto: "P1", obs: "", horario: "dom_0845" } },
        observacaoGeral: "",
      },
    },
    gruposConfig,
    feriados,
  });
  const wppDomAbert = gerarTextoWhatsApp(diaDomAberturaPadrao);
  assert.match(wppDomAbert, /• \*P1:\* Pessoa A$/m);

  // Reforço (2 pessoas no mesmo posto) + QRF atípico substituindo o padrão no WhatsApp
  const diaReforco = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores: [colaboradores[0], colaboradores[2]],
    escalaDiaria: {
      "2026-12-28": {
        alocacoes: {
          c1: { turno: "abertura", posto: "P1", obs: "", intervalo: "12:00 às 13:30" },
          c3: { turno: "abertura", posto: "P1", obs: "Reforço" },
        },
        observacaoGeral: "",
      },
    },
    gruposConfig,
    feriados,
  });
  const noP1 = diaReforco.disponiveis.filter((i) => i.alocadoNoDia && i.postoAlocadoDia === "P1");
  assert.equal(noP1.length, 2);
  assert.equal(noP1.find((i) => i.colaborador.id === "c1").intervaloDia, "12:00 às 13:30");
  const wppRef = gerarTextoWhatsApp(diaReforco);
  assert.match(wppRef, /• \*P1:\* Pessoa A \(QRF 12:00 às 13:30\)/);
  assert.match(wppRef, /• \*P1:\* Pessoa C \(Reforço\)/);

  // Helpers de hora e cálculo automático de retorno (+1h30 e +1h10)
  assert.equal(normalizarHoraHHMM("9:05"), "09:05");
  assert.equal(normalizarHoraHHMM("1230"), "12:30");
  assert.equal(normalizarHoraHHMM("25:00"), null);
  assert.equal(somarMinutosHHMM("12:00", 90), "13:30");
  assert.equal(somarMinutosHHMM("12:00", 70), "13:10");

  // Agrupamento cronológico do painel QRF do dia (padrão + atípico)
  const gruposQrf = agruparQrfDoDia(diaReforco.disponiveis, false);
  assert.deepEqual(
    gruposQrf.map((g) => g.horario),
    ["11:30 às 13:00", "12:00 às 13:30"],
  );
  assert.equal(gruposQrf[0].itens[0].qrf.atipico, false);
  assert.equal(gruposQrf[1].itens[0].qrf.atipico, true);

  // QRF de domingo respeita horário escolhido (dom_1000 -> 13:10 às 14:20)
  const qrfDom = resolverQrfColaboradorNoDia(diaDom.disponiveis[0], true);
  assert.equal(qrfDom.horario, "13:10 às 14:20");
  assert.equal(qrfDom.atipico, false);
});

test("v2.6: proficiência em postos e sugestões inteligentes cobrem faltas sem duplicar nem sugerir não aptos", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  // 2026-12-28 (segunda): D1 trabalha
  const colaboradores = [
    {
      id: "p1_mensal",
      nome: "Titular P1",
      cargo: "auxiliar_1",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "P1",
      proficienciaPostos: { P1: "domina", P4: "domina" },
      ativo: true,
    },
    {
      id: "p4_domina",
      nome: "Reserva P4",
      cargo: "auxiliar_2",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "",
      proficienciaPostos: { P4: "domina", CFTV: "treinamento" },
      ativo: true,
    },
    {
      id: "cftv_outro",
      nome: "Especialista CFTV",
      cargo: "auxiliar_2",
      grupoId: "d1",
      turnoPadrao: "fechamento",
      postoPadrao: "",
      habilitadoCftv: true,
      proficienciaPostos: {},
      ativo: true,
    },
    {
      id: "nao_sabe_p5",
      nome: "Iniciante P5",
      cargo: "auxiliar_1",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "P5",
      proficienciaPostos: { P5: "nao_apto" },
      ativo: true,
    },
  ];

  // Compatibilidade retroativa: habilitadoCftv === true conta como "domina" em CFTV
  assert.equal(obterProficienciaColaborador(colaboradores[2], "CFTV"), "domina");
  assert.equal(obterProficienciaColaborador(colaboradores[1], "CFTV"), "treinamento");
  assert.equal(obterProficienciaColaborador(colaboradores[3], "P5"), "nao_apto");

  const dia = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
  });

  const mapaSug = gerarSugestoesInteligentesTurno({
    postosVagos: ["CFTV", "P1", "P4", "P5"],
    turnoId: "abertura",
    disponiveisSemPosto: dia.disponiveis,
    ehDiaEspecial: false,
  });

  // P1 pega o titular mensal (Tier 1)
  assert.equal(mapaSug.get("p1")?.[0]?.item.colaborador.id, "p1_mensal");
  assert.equal(mapaSug.get("p1")?.[0]?.tier, 1);

  // P4 não tem titular mensal, mas pega quem DOMINA no mesmo turno (Tier 3) sem roubar p1_mensal
  assert.equal(mapaSug.get("p4")?.[0]?.item.colaborador.id, "p4_domina");
  assert.equal(mapaSug.get("p4")?.[0]?.tier, 3);

  // CFTV é essencial e não tem quem domine na abertura -> sugere especialista do fechamento (Tier 5),
  // nunca quem está em treinamento!
  assert.equal(mapaSug.get("cftv")?.[0]?.item.colaborador.id, "cftv_outro");
  assert.equal(mapaSug.get("cftv")?.[0]?.tier, 5);

  // P5: iniciante está marcado como nao_apto -> NUNCA é sugerido mesmo com postoPadrao P5!
  assert.equal(mapaSug.get("p5"), undefined);

  // Cenário de postos preferenciais (retaguarda P6/P7/P8):
  // Ambas dominam P1, P4, P6, P7 e P8, mas retaguardaPref tem preferência em P6/P7/P8.
  // Mesmo P1 vindo antes de P6 na ordem dos postos, a sugestão direciona retaguardaPref para P6
  // e coloca generica em P1!
  const colabsPref = [
    {
      id: "retaguarda",
      nome: "Pessoa Retaguarda",
      cargo: "auxiliar_2",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "",
      proficienciaPostos: { P1: "domina", P4: "domina", P6: "domina", P7: "domina", P8: "domina" },
      postosPreferenciais: ["P6", "P7", "P8"],
      ativo: true,
    },
    {
      id: "generica",
      nome: "Pessoa Geral",
      cargo: "auxiliar_1",
      grupoId: "d1",
      turnoPadrao: "abertura",
      postoPadrao: "",
      proficienciaPostos: { P1: "domina", P4: "domina", P6: "domina", P7: "domina", P8: "domina" },
      postosPreferenciais: [],
      ativo: true,
    },
  ];
  assert.equal(ehPostoPreferencialColaborador(colabsPref[0], "P7"), true);
  assert.equal(ehPostoPreferencialColaborador(colabsPref[0], "P1"), false);

  const diaPref = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores: colabsPref,
    gruposConfig,
    feriados,
  });
  const sugPref = gerarSugestoesInteligentesTurno({
    postosVagos: ["P1", "P4", "P6", "P7", "P8"],
    turnoId: "abertura",
    disponiveisSemPosto: diaPref.disponiveis,
    ehDiaEspecial: false,
  });

  // Ana Retaguarda vai para P6 (Preferencial, Tier 2), NÃO para P1!
  assert.equal(sugPref.get("p6")?.[0]?.item.colaborador.id, "retaguarda");
  assert.equal(sugPref.get("p6")?.[0]?.preferencial, true);
  assert.equal(sugPref.get("p1")?.[0]?.item.colaborador.id, "generica");
});

test("v2.9: Abertura 07:00 exige mínimo Nível 2 ou Gestão, aplica 07:00 às 16:54 com QRF 11:30 às 13:00 todos os dias", async () => {
  const { gruposConfig, feriados } = await carregarBase();

  assert.equal(ehElegivelAbertura0700({ cargo: "auxiliar_1" }), false);
  assert.equal(ehElegivelAbertura0700({ cargo: "" }), false);
  assert.equal(ehElegivelAbertura0700({ cargo: "auxiliar_2" }), true);
  assert.equal(ehElegivelAbertura0700({ cargo: "encarregado" }), true);
  assert.equal(ehElegivelAbertura0700({ cargo: "supervisor" }), true);
  assert.equal(ehElegivelAbertura0700({ cargo: "gerente" }), true);

  const colaboradores = [
    { id: "n2", nome: "Pessoa Nivel Dois", cargo: "auxiliar_2", grupoId: "d1", turnoPadrao: "abertura", ativo: true },
    { id: "sup", nome: "Pessoa Supervisora", cargo: "supervisor", grupoId: "y", turnoPadrao: "abertura", ativo: true },
  ];

  // Dia útil (segunda 2026-12-28): Nível 2 às 07:00
  const diaUtil = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
    escalaDiaria: {
      "2026-12-28": {
        alocacoes: {
          n2: { turno: "abertura", posto: "CFTV", horario: HORARIO_ABERTURA_0700_ID, obs: "" },
        },
        observacaoGeral: "",
      },
    },
  });
  const itemUtil = diaUtil.disponiveis.find((d) => d.colaborador.id === "n2");
  const qrfUtil = resolverQrfColaboradorNoDia(itemUtil, diaUtil.ehDiaEspecial);
  assert.equal(qrfUtil.horario, "11:30 às 13:00");
  const textoUtil = gerarTextoWhatsApp(diaUtil);
  assert.match(textoUtil, /• \*CFTV:\* Pessoa Nivel \(07:00 às 16:54\)$|• \*CFTV:\* Pessoa Nivel \(07:00 às 16:54\)\n/);
  assert.equal(textoUtil.includes("07:00 às 16:54 | QRF 11:30"), false);

  // Com QRF atípico na pessoa das 07:00, exibe o QRF atípico
  const diaUtilAtipico = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
    escalaDiaria: {
      "2026-12-28": {
        alocacoes: {
          n2: {
            turno: "abertura",
            posto: "CFTV",
            horario: HORARIO_ABERTURA_0700_ID,
            intervalo: "12:00 às 13:30",
            obs: "",
          },
        },
        observacaoGeral: "",
      },
    },
  });
  assert.match(
    gerarTextoWhatsApp(diaUtilAtipico),
    /• \*CFTV:\* Pessoa Nivel \(07:00 às 16:54 \| QRF 12:00 às 13:30\)/,
  );

  // Domingo (2026-12-27): Supervisor às 07:00 exibe 07:00 às 16:54 sem repetir QRF padrão
  const diaDomingo = calcularDisponibilidadeDia("2026-12-27", {
    colaboradores,
    gruposConfig,
    feriados,
    escalaDiaria: {
      "2026-12-27": {
        alocacoes: {
          sup: { turno: "abertura", posto: "Gestão", horario: HORARIO_ABERTURA_0700_ID, obs: "" },
        },
        observacaoGeral: "",
      },
    },
  });
  const itemDom = diaDomingo.disponiveis.find((d) => d.colaborador.id === "sup");
  const qrfDom = resolverQrfColaboradorNoDia(itemDom, diaDomingo.ehDiaEspecial);
  assert.equal(qrfDom.horario, "11:30 às 13:00");
  const gruposQrfDom = agruparQrfDoDia(diaDomingo.disponiveis, diaDomingo.ehDiaEspecial);
  assert.equal(gruposQrfDom[0].horario, "11:30 às 13:00");
  const textoDom = gerarTextoWhatsApp(diaDomingo);
  assert.match(textoDom, /• \*Gestão:\* Pessoa Supervisora \(07:00 às 16:54\)/);
  assert.equal(textoDom.includes("07:00 às 16:54 | QRF 11:30"), false);
});

test("v2.10: resumirProficienciaColaborador calcula lacunas de treinamento, preferenciais e status completo", () => {
  const postos = ["CFTV", "P1", "P4", "P5", "Self Checkout"];

  const colabComLacunas = {
    id: "c1",
    nome: "Auxiliar Em Evolucao",
    cargo: "auxiliar_1",
    proficienciaPostos: {
      P1: "domina",
      P4: "domina",
      P5: "treinamento",
      "Self Checkout": "nao_apto",
    },
    postosPreferenciais: ["P1"],
  };

  const resumo = resumirProficienciaColaborador(colabComLacunas, postos);
  assert.equal(resumo.totalPostos, 5);
  assert.equal(resumo.domina, 2);
  assert.equal(resumo.treinamento, 1);
  assert.equal(resumo.naoApto, 1);
  assert.equal(resumo.semAvaliacao, 1); // CFTV sem avaliação
  assert.equal(resumo.lacunas, 3);
  assert.equal(resumo.preferenciais, 1);
  assert.equal(resumo.completo, false);

  const colabCompleto = {
    id: "c2",
    nome: "Auxiliar Completo",
    cargo: "auxiliar_2",
    proficienciaPostos: {
      CFTV: "domina",
      P1: "domina",
      P4: "domina",
      P5: "domina",
      "Self Checkout": "domina",
    },
    postosPreferenciais: ["CFTV", "P4"],
  };
  const resumoComp = resumirProficienciaColaborador(colabCompleto, postos);
  assert.equal(resumoComp.completo, true);
  assert.equal(resumoComp.lacunas, 0);
  assert.equal(resumoComp.preferenciais, 2);
});

test("v2.11: Auditorias e Missões resolvem cobertura de posto essencial e aparecem no WhatsApp sem repetição", async () => {
  const { gruposConfig, feriados } = await carregarBase();
  const colaboradores = [
    { id: "c1", nome: "Pessoa Abertura", cargo: "auxiliar_2", grupoId: "d1", turnoPadrao: "abertura", ativo: true },
    { id: "c2", nome: "Pessoa Cobertura", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "fechamento", ativo: true },
    { id: "c3", nome: "Pessoa Movel", cargo: "auxiliar_1", grupoId: "d1", turnoPadrao: "abertura", ativo: true },
  ];

  const dia = calcularDisponibilidadeDia("2026-12-28", {
    colaboradores,
    gruposConfig,
    feriados,
    escalaDiaria: {
      "2026-12-28": {
        alocacoes: {
          c1: { turno: "abertura", posto: "P4", obs: "" },
          c2: { turno: "fechamento", posto: "Móvel Geral", obs: "" },
          c3: { turno: "abertura", posto: "P5", obs: "" },
        },
        missoes: [
          {
            id: "mis-1",
            nome: "Auditoria de Estoque",
            horario: "13:00 às 15:00",
            colaboradorIds: ["c1", "c3"],
            coberturas: { c1: "c2" },
            obs: "",
          },
        ],
        observacaoGeral: "",
      },
    },
  });

  assert.equal(dia.missoesDia.length, 1);
  assert.equal(dia.missoesDia[0].coberturasPendentes, 1); // c3 em P5 (essencial) sem cobertura
  assert.equal(dia.missoesDia[0].participantes[0].coberturaId, "c2");

  const texto = gerarTextoWhatsApp(dia);
  assert.match(texto, /\*Auditorias e Missões \(13:00 às 15:00\):\*/);
  assert.match(
    texto,
    /• \*Auditoria de Estoque:\* Pessoa Abertura, Pessoa Movel \(cobre P4: Pessoa Cobertura\)/,
  );
});

test("v2.12: gerarCsvMatrizProficiencia gera planilha Excel PT-BR com BOM, níveis, totais e proteção de fórmulas", () => {
  const postos = ["CFTV", "P1", "Self Checkout"];
  const gruposPorId = new Map([["d1", { id: "d1", nome: "D1" }]]);
  const colabs = [
    {
      id: "c1",
      nome: "PESSOA ALFA DA SILVA",
      cargo: "auxiliar_2",
      grupoId: "d1",
      turnoPadrao: "abertura",
      proficienciaPostos: { CFTV: "domina", P1: "domina", "Self Checkout": "treinamento" },
      postosPreferenciais: ["CFTV"],
    },
    {
      id: "c2",
      nome: "PESSOA BETA",
      cargo: "auxiliar_1",
      grupoId: "d1",
      turnoPadrao: "fechamento",
      proficienciaPostos: { P1: "domina", "Self Checkout": "nao_apto" },
      postosPreferenciais: [],
    },
  ];

  const csv = gerarCsvMatrizProficiencia(colabs, postos, gruposPorId);
  assert.equal(csv.startsWith("\uFEFF"), true, "CSV deve iniciar com BOM UTF-8 para Excel PT-BR");
  const linhas = csv.slice(1).split("\r\n");
  assert.equal(linhas.length, 4); // cabeçalho + 2 pessoas + total
  assert.equal(
    linhas[0],
    "Colaborador;Cargo;Grupo;Turno padrão;CFTV;P1;Self Checkout;Domina;Em treinamento;Não sabe;Sem avaliação;Preferenciais",
  );
  assert.equal(
    linhas[1],
    "Pessoa Alfa;Nível 2;D1;Abertura;Domina (Preferencial);Domina;Em treinamento;2;1;0;0;1",
  );
  assert.equal(
    linhas[2],
    "Pessoa Beta;Nível 1;D1;Fechamento;Sem avaliação;Domina;Não sabe;1;0;1;1;0",
  );
  assert.equal(linhas[3], "TOTAL (DOMINA);;;;1;2;0;3;1;1;1;1");
});
