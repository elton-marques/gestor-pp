import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHAVE_STORAGE,
  POSTOS_PADRAO_PP,
  VERSAO_SCHEMA,
  adicionarColaborador,
  adicionarMissaoCatalogo,
  adicionarPosto,
  alternarAtivoColaborador,
  alternarPostoPreferencial,
  analisarBackupJSON,
  apagarDadosLocais,
  atualizarColaborador,
  carregarDadosLocais,
  criarDadosVazios,
  criarTrocaFolga,
  definirMinimoEquipeDia,
  editarTrocaFolga,
  excluirColaborador,
  exportarBackupJSON,
  importarBackupAtomico,
  importarListaColaboradores,
  limparAjustesDia,
  limparAlocacaoDia,
  removerAlocacaoMensal,
  removerExcecao,
  removerMissaoCatalogo,
  removerMissaoDia,
  removerPeriodoExcecoes,
  removerPosto,
  restaurarPostosPadrao,
  salvarAlocacaoDia,
  salvarAlocacaoMensal,
  salvarExcecaoPeriodo,
  salvarMissaoDia,
  salvarObservacaoDia,
  salvarProficienciaPosto,
} from "../public/js/storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "public", "data");

function criarStorageMemoria() {
  const mapa = new Map();
  return {
    getItem(k) {
      return mapa.has(k) ? mapa.get(k) : null;
    },
    setItem(k, v) {
      mapa.set(k, String(v));
    },
    removeItem(k) {
      mapa.delete(k);
    },
  };
}

test("storage usa prefixo escala-gestor-pp e CRUD de colaboradores preserva histórico ao desativar", async () => {
  assert.equal(CHAVE_STORAGE, "escala-gestor-pp:dados");
  assert.equal(VERSAO_SCHEMA, 1);

  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  const gruposIds = gruposConfig.grupos.map((g) => g.id);
  const storage = criarStorageMemoria();

  let dados = criarDadosVazios();
  const criado = adicionarColaborador(storage, dados, {
    nome: "Colaborador A",
    matricula: "10203",
    cargo: "auxiliar_2",
    grupoId: "d1",
    turnoPadrao: "abertura",
    postoPadrao: "Portaria",
    habilitadoCftv: true,
    gruposValidosIds: gruposIds,
  });
  dados = criado.dados;
  const colabId = criado.colaborador.id;

  assert.equal(dados.colaboradores.length, 1);
  assert.equal(dados.colaboradores[0].ativo, true);
  assert.equal(dados.colaboradores[0].matricula, "10203");
  assert.equal(dados.colaboradores[0].cargo, "auxiliar_2");
  assert.equal(dados.colaboradores[0].habilitadoCftv, true);

  dados = salvarExcecaoPeriodo(storage, dados, {
    colaboradorId: colabId,
    inicioISO: "2026-12-28",
    fimISO: "2026-12-29",
    tipo: "folga_banco_horas",
    obs: "Banco",
  });

  dados = atualizarColaborador(storage, dados, {
    colaboradorId: colabId,
    matricula: "99887",
    cargo: "encarregado",
    turnoPadrao: "fechamento",
    postoPadrao: "CFTV",
    gruposValidosIds: gruposIds,
  });
  assert.equal(dados.colaboradores[0].matricula, "99887");
  assert.equal(dados.colaboradores[0].cargo, "encarregado");
  assert.equal(dados.colaboradores[0].turnoPadrao, "fechamento");
  assert.equal(dados.colaboradores[0].postoPadrao, "CFTV");

  // Cargo inválido é rejeitado
  assert.throws(() =>
    adicionarColaborador(storage, dados, {
      nome: "Colaborador Inválido",
      cargo: "cargo_inexistente",
      grupoId: "d1",
      turnoPadrao: "abertura",
      gruposValidosIds: gruposIds,
    }),
  );

  // Compatibilidade retroativa: registro antigo sem matricula e cargo carrega normalmente
  const legado = JSON.parse(storage.getItem(CHAVE_STORAGE));
  delete legado.colaboradores[0].matricula;
  delete legado.colaboradores[0].cargo;
  storage.setItem(CHAVE_STORAGE, JSON.stringify(legado));
  const carregadoLegado = carregarDadosLocais(storage, gruposIds);
  assert.equal(carregadoLegado.ok, true);
  assert.equal(carregadoLegado.dados.colaboradores[0].matricula, "");
  assert.equal(carregadoLegado.dados.colaboradores[0].cargo, "");

  // Restaura dados completos para seguir o teste
  storage.setItem(CHAVE_STORAGE, JSON.stringify(dados));

  // Desativar não apaga exceções anteriores
  dados = alternarAtivoColaborador(storage, dados, {
    colaboradorId: colabId,
    ativo: false,
    gruposValidosIds: gruposIds,
  });
  assert.equal(dados.colaboradores[0].ativo, false);
  assert.equal(Object.keys(dados.excecoes[colabId]).length, 2);

  // Recarregando do storage mantém tudo íntegro
  const recarregado = carregarDadosLocais(storage, gruposIds);
  assert.equal(recarregado.ok, true);
  assert.equal(recarregado.bloqueado, false);
  assert.equal(recarregado.dados.colaboradores[0].ativo, false);
});

test("troca de folga atômica por colaborador cria, edita e remove ambos os dias juntos", async () => {
  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  const feriados = JSON.parse(await readFile(path.join(dataDir, "feriados.json"), "utf8"));
  const d1 = gruposConfig.grupos.find((g) => g.id === "d1");
  const storage = criarStorageMemoria();

  const { dados: d0, colaborador } = adicionarColaborador(storage, criarDadosVazios(), {
    nome: "Colaborador B",
    grupoId: "d1",
    turnoPadrao: "abertura",
  });

  // D1 semana 3 (2026-12-28 a 2027-01-03): folgas [3, 7] -> 2026-12-30 (qua) folga, 2026-12-31 (qui) trabalha
  let dados = criarTrocaFolga(storage, d0, {
    colaboradorId: colaborador.id,
    grupo: d1,
    feriados,
    dataFolga: "2026-12-30",
    dataTrabalho: "2026-12-31",
    obs: "Ajuste semana",
  });

  const regFolga = dados.excecoes[colaborador.id]["2026-12-30"];
  const regTrab = dados.excecoes[colaborador.id]["2026-12-31"];
  assert.equal(regFolga.tipo, "trabalho_extra");
  assert.equal(regTrab.tipo, "folga_extra");
  assert.ok(regFolga.trocaId);
  assert.equal(regFolga.trocaId, regTrab.trocaId);

  // Editar troca atomicamente mantendo o trocaId
  const trocaId = regFolga.trocaId;
  dados = editarTrocaFolga(storage, dados, {
    colaboradorId: colaborador.id,
    grupo: d1,
    feriados,
    trocaId,
    novaDataFolga: "2027-01-03", // domingo folga
    novaDataTrabalho: "2027-01-02", // sábado trabalha
    obs: "Ajuste atualizado",
  });
  assert.equal(dados.excecoes[colaborador.id]["2026-12-30"], undefined);
  assert.equal(dados.excecoes[colaborador.id]["2027-01-03"].trocaId, trocaId);
  assert.equal(dados.excecoes[colaborador.id]["2027-01-02"].trocaId, trocaId);

  // Remover um lado remove o outro atomicamente
  dados = removerExcecao(storage, dados, {
    colaboradorId: colaborador.id,
    dataISO: "2027-01-03",
  });
  assert.equal(dados.excecoes[colaborador.id], undefined);
});

test("alocação diária, postos, mínimo semanal e remoção de período funcionam corretamente", () => {
  const storage = criarStorageMemoria();
  let { dados, colaborador } = adicionarColaborador(storage, criarDadosVazios(), {
    nome: "Colaborador C",
    grupoId: "d4",
    turnoPadrao: "abertura",
    postoPadrao: "Portaria",
  });

  assert.equal(dados.configuracoes.postos.length, 13);
  assert.equal(dados.configuracoes.postos.includes("Gestão"), true);
  assert.deepEqual(dados.configuracoes.postos, [...POSTOS_PADRAO_PP]);

  dados = adicionarPosto(storage, dados, { nomePosto: "Recebimento" });
  assert.equal(dados.configuracoes.postos.includes("Recebimento"), true);

  dados = removerPosto(storage, dados, { nomePosto: "CFTV" });
  assert.equal(dados.configuracoes.postos.includes("CFTV"), false);

  dados = restaurarPostosPadrao(storage, dados);
  assert.equal(dados.configuracoes.postos.length, 13);
  assert.equal(dados.configuracoes.postos.includes("CFTV"), true);
  assert.equal(dados.configuracoes.postos.includes("Gestão"), true);

  dados = definirMinimoEquipeDia(storage, dados, { minimo: 4 });
  assert.equal(dados.configuracoes.minimoEquipeDia, 4);

  dados = salvarAlocacaoDia(storage, dados, {
    dataISO: "2026-12-28",
    colaboradorId: colaborador.id,
    turno: "fechamento",
    posto: "Salão",
    obs: "Cobertura",
  });
  assert.equal(dados.escalaDiaria["2026-12-28"].alocacoes[colaborador.id].turno, "fechamento");

  dados = salvarObservacaoDia(storage, dados, {
    dataISO: "2026-12-28",
    observacaoGeral: "Movimento intenso à tarde",
  });
  assert.equal(dados.escalaDiaria["2026-12-28"].observacaoGeral, "Movimento intenso à tarde");

  // Alocação explícita igual ao padrão permanece salva como confirmação do dia
  dados = salvarAlocacaoDia(storage, dados, {
    dataISO: "2026-12-28",
    colaboradorId: colaborador.id,
    turno: "abertura",
    posto: "Portaria",
    obs: "",
  });
  assert.deepEqual(dados.escalaDiaria["2026-12-28"].alocacoes[colaborador.id], {
    turno: "abertura",
    posto: "Portaria",
    obs: "",
  });

  // Alocação explícita com horário especial de domingo/feriado e intervalo atípico
  dados = salvarAlocacaoDia(storage, dados, {
    dataISO: "2026-12-27",
    colaboradorId: colaborador.id,
    turno: "fechamento",
    posto: "P1",
    obs: "",
    horario: "dom_1030",
    intervalo: "13:30 às 14:40",
  });
  assert.equal(dados.escalaDiaria["2026-12-27"].alocacoes[colaborador.id].horario, "dom_1030");
  assert.equal(
    dados.escalaDiaria["2026-12-27"].alocacoes[colaborador.id].intervalo,
    "13:30 às 14:40",
  );

  // Remover alocação limpa explicitamente do dia
  dados = limparAlocacaoDia(storage, dados, {
    dataISO: "2026-12-28",
    colaboradorId: colaborador.id,
  });
  assert.equal(dados.escalaDiaria["2026-12-28"].alocacoes[colaborador.id], undefined);

  dados = limparAjustesDia(storage, dados, { dataISO: "2026-12-28" });
  assert.equal(dados.escalaDiaria["2026-12-28"], undefined);

  // Período de férias + remoção em lote
  dados = salvarExcecaoPeriodo(storage, dados, {
    colaboradorId: colaborador.id,
    inicioISO: "2027-01-05",
    fimISO: "2027-01-07",
    tipo: "ferias",
  });
  assert.equal(Object.keys(dados.excecoes[colaborador.id]).length, 3);
  dados = removerPeriodoExcecoes(storage, dados, {
    colaboradorId: colaborador.id,
    datas: ["2027-01-05", "2027-01-06", "2027-01-07"],
  });
  assert.equal(dados.excecoes[colaborador.id], undefined);
});

test("backup JSON atômico fornece prévia, rejeita arquivo inválido e desbloqueia storage corrompido", async () => {
  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  const gruposIds = gruposConfig.grupos.map((g) => g.id);
  const storage = criarStorageMemoria();

  let { dados, colaborador } = adicionarColaborador(storage, criarDadosVazios(), {
    nome: "Colaborador D",
    grupoId: "hp1",
    turnoPadrao: "intermedio",
  });
  dados = adicionarPosto(storage, dados, { nomePosto: "Recebimento" });
  dados = salvarExcecaoPeriodo(storage, dados, {
    colaboradorId: colaborador.id,
    inicioISO: "2026-12-30",
    fimISO: "2026-12-30",
    tipo: "folga_extra",
  });

  const jsonValido = exportarBackupJSON(dados);
  const previa = analisarBackupJSON(jsonValido, gruposIds);
  assert.equal(previa.ok, true);
  assert.equal(previa.previa.colaboradoresAtivos, 1);
  assert.equal(previa.previa.totalExcecoes, 1);
  assert.equal(previa.previa.totalPostos, POSTOS_PADRAO_PP.length + 1);

  // Rejeita grupo fora de PP (ex.: n1 do Escala FC)
  const invalidoGrupo = JSON.parse(jsonValido);
  invalidoGrupo.colaboradores[0].grupoId = "n1";
  const analiseInvalida = analisarBackupJSON(JSON.stringify(invalidoGrupo), gruposIds);
  assert.equal(analiseInvalida.ok, false);

  // Corrompe storage e garante que carregarDadosLocais bloqueia sem sobrescrever
  storage.setItem(CHAVE_STORAGE, "{corrompido");
  const bloqueado = carregarDadosLocais(storage, gruposIds);
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.bloqueado, true);
  assert.equal(storage.getItem(CHAVE_STORAGE), "{corrompido");

  // Importação atômica restaura normalmente
  const restaurado = importarBackupAtomico(storage, jsonValido, gruposIds);
  assert.equal(restaurado.colaboradores.length, 1);
  assert.equal(restaurado.configuracoes.postos.includes("Recebimento"), true);

  // Apagar limpa tudo
  const limpo = apagarDadosLocais(storage);
  assert.equal(limpo.colaboradores.length, 0);
  assert.equal(storage.getItem(CHAVE_STORAGE), null);
});

test("exclusão permanente limpa colaborador, exceções e ajustes; turno/posto mensal e importação em lote funcionam", () => {
  const storage = criarStorageMemoria();
  let { dados, colaborador } = adicionarColaborador(storage, criarDadosVazios(), {
    nome: "Pessoa Mensal",
    matricula: "3001",
    cargo: "auxiliar_1",
    grupoId: "d1",
    turnoPadrao: "abertura",
  });

  // Define turno e posto mensal para 2027-01
  dados = salvarAlocacaoMensal(storage, dados, {
    colaboradorId: colaborador.id,
    mesISO: "2027-01",
    turno: "fechamento",
    posto: "Portaria",
  });
  assert.deepEqual(dados.colaboradores[0].alocacaoMensal["2027-01"], {
    turno: "fechamento",
    posto: "Portaria",
  });

  dados = removerAlocacaoMensal(storage, dados, {
    colaboradorId: colaborador.id,
    mesISO: "2027-01",
  });
  assert.equal(dados.colaboradores[0].alocacaoMensal["2027-01"], undefined);

  // Importação em lote mesclando existente e adicionando novo
  const imp = importarListaColaboradores(storage, dados, {
    modo: "mesclar",
    itens: [
      {
        nome: "Pessoa Mensal",
        matricula: "3001",
        cargo: "auxiliar_2",
        grupoId: "d4",
        grupoPendente: false,
        turnoPadrao: "intermedio",
        postoPadrao: "",
        existenteId: colaborador.id,
      },
      {
        nome: "Pessoa Nova",
        matricula: "3002",
        cargo: "encarregado",
        grupoId: "hp1",
        grupoPendente: false,
        turnoPadrao: "abertura",
        postoPadrao: "",
        existenteId: null,
      },
    ],
  });
  dados = imp.dados;
  assert.equal(imp.resumo.adicionados, 1);
  assert.equal(imp.resumo.atualizados, 1);
  assert.equal(dados.colaboradores.length, 2);
  assert.equal(dados.colaboradores[0].cargo, "auxiliar_2");

  // Cria exceção e alocação diária e exclui permanentemente
  dados = salvarExcecaoPeriodo(storage, dados, {
    colaboradorId: colaborador.id,
    inicioISO: "2026-12-28",
    fimISO: "2026-12-28",
    tipo: "folga_extra",
  });
  dados = salvarAlocacaoDia(storage, dados, {
    dataISO: "2026-12-29",
    colaboradorId: colaborador.id,
    turno: "fechamento",
  });
  dados = excluirColaborador(storage, dados, { colaboradorId: colaborador.id });
  assert.equal(dados.colaboradores.length, 1);
  assert.equal(dados.excecoes[colaborador.id], undefined);
  assert.equal(dados.escalaDiaria["2026-12-29"], undefined);

  // Nome do setor "Prevenção de Perdas" nunca persiste como posto, e turno padrão pode ser ""
  const semTurno = adicionarColaborador(storage, dados, {
    nome: "Gestor Teste",
    cargo: "supervisor",
    grupoId: "y",
    turnoPadrao: "",
    postoPadrao: "Prevenção de Perdas",
  });
  assert.equal(semTurno.dados.colaboradores.at(-1).turnoPadrao, "");
  assert.equal(semTurno.dados.colaboradores.at(-1).postoPadrao, "");

  // Proficiência por posto sincroniza automaticamente CFTV <-> habilitadoCftv
  const idGest = semTurno.colaborador.id;
  dados = salvarProficienciaPosto(storage, semTurno.dados, {
    colaboradorId: idGest,
    posto: "CFTV",
    nivel: "domina",
  });
  const colabCftv = dados.colaboradores.find((c) => c.id === idGest);
  assert.equal(colabCftv.proficienciaPostos.CFTV, "domina");
  assert.equal(colabCftv.habilitadoCftv, true);

  dados = salvarProficienciaPosto(storage, dados, {
    colaboradorId: idGest,
    posto: "CFTV",
    nivel: "treinamento",
  });
  const colabTreino = dados.colaboradores.find((c) => c.id === idGest);
  assert.equal(colabTreino.proficienciaPostos.CFTV, "treinamento");
  assert.equal(colabTreino.habilitadoCftv, false);

  dados = salvarProficienciaPosto(storage, dados, {
    colaboradorId: idGest,
    posto: "CFTV",
    nivel: "",
  });
  const colabLimpo = dados.colaboradores.find((c) => c.id === idGest);
  assert.equal(colabLimpo.proficienciaPostos.CFTV, undefined);

  // Novos colaboradores adicionados iniciam sem proficiência (novatos),
  // enquanto registros existentes anteriores sem flag proficienciaInicializada
  // recebem Domina em todos os postos operacionais exceto CFTV e Self Checkout
  const novoContratado = adicionarColaborador(storage, dados, {
    nome: "Novo Auxiliar",
    cargo: "auxiliar_1",
    grupoId: "d1",
    turnoPadrao: "",
  });
  assert.equal(novoContratado.colaborador.proficienciaInicializada, true);
  assert.deepEqual(novoContratado.colaborador.proficienciaPostos, {});

  const salvoBruto = JSON.parse(storage.getItem(CHAVE_STORAGE));
  const idxAux = salvoBruto.colaboradores.findIndex((c) => c.id === novoContratado.colaborador.id);
  delete salvoBruto.colaboradores[idxAux].proficienciaInicializada;
  salvoBruto.colaboradores[idxAux].proficienciaPostos = { P4: "treinamento" };
  storage.setItem(CHAVE_STORAGE, JSON.stringify(salvoBruto));

  const migrado = carregarDadosLocais(storage);
  assert.equal(migrado.ok, true);
  const colabMig = migrado.dados.colaboradores.find((c) => c.id === novoContratado.colaborador.id);
  assert.equal(colabMig.proficienciaInicializada, true);
  assert.equal(colabMig.proficienciaPostos.P1, "domina");
  assert.equal(colabMig.proficienciaPostos.P4, "treinamento"); // preservação de exceção já marcada
  assert.equal(colabMig.proficienciaPostos.P8, "domina");
  assert.equal(colabMig.proficienciaPostos["Móvel Geral"], "domina");
  assert.equal(colabMig.proficienciaPostos.CFTV, undefined);
  assert.equal(colabMig.proficienciaPostos["Self Checkout"], undefined);
  assert.equal(colabMig.proficienciaPostos["Gestão"], undefined);

  // Marcar posto como preferencial garante "domina" e rebaixar remove de preferenciais
  let dadosPref = alternarPostoPreferencial(storage, migrado.dados, {
    colaboradorId: novoContratado.colaborador.id,
    posto: "Self Checkout",
  });
  let cPref = dadosPref.colaboradores.find((c) => c.id === novoContratado.colaborador.id);
  assert.deepEqual(cPref.postosPreferenciais, ["Self Checkout"]);
  assert.equal(cPref.proficienciaPostos["Self Checkout"], "domina");

  dadosPref = salvarProficienciaPosto(storage, dadosPref, {
    colaboradorId: novoContratado.colaborador.id,
    posto: "Self Checkout",
    nivel: "treinamento",
  });
  cPref = dadosPref.colaboradores.find((c) => c.id === novoContratado.colaborador.id);
  assert.deepEqual(cPref.postosPreferenciais, []);

  // Abertura 07:00: rejeita Prevenção Nível 1 e rejeita turno diferente de Abertura; aceita Nível 2 / Gestão
  assert.throws(
    () =>
      salvarAlocacaoDia(storage, dadosPref, {
        dataISO: "2026-12-28",
        colaboradorId: novoContratado.colaborador.id,
        turno: "abertura",
        posto: "P1",
        horario: "abertura_0700",
      }),
    /Nível 2/,
  );

  assert.throws(
    () =>
      salvarAlocacaoDia(storage, dadosPref, {
        dataISO: "2026-12-28",
        colaboradorId: idGest,
        turno: "fechamento",
        posto: "Gestão",
        horario: "abertura_0700",
      }),
    /Abertura/,
  );

  const dados0700 = salvarAlocacaoDia(storage, dadosPref, {
    dataISO: "2026-12-28",
    colaboradorId: idGest,
    turno: "abertura",
    posto: "Gestão",
    horario: "abertura_0700",
  });
  assert.equal(dados0700.escalaDiaria["2026-12-28"].alocacoes[idGest].horario, "abertura_0700");

  // v2.11: Catálogo e missões do dia com cobertura de posto e limpeza ao remover
  let dadosMis = adicionarMissaoCatalogo(storage, dados0700, { nomeMissao: "Auditoria de Estoque" });
  assert.deepEqual(dadosMis.configuracoes.missoes, ["Auditoria de Estoque"]);
  assert.throws(
    () => adicionarMissaoCatalogo(storage, dadosMis, { nomeMissao: "auditoria de estoque" }),
    /já está cadastrada/,
  );

  dadosMis = salvarMissaoDia(storage, dadosMis, {
    dataISO: "2026-12-28",
    nome: "Conferência de Caixa",
    colaboradorIds: [novoContratado.colaborador.id],
    coberturas: { [novoContratado.colaborador.id]: idGest },
    obs: "Prioridade setor frente",
  });
  // Salva automaticamente no catálogo quando é nova missão
  assert.equal(dadosMis.configuracoes.missoes.includes("Conferência de Caixa"), true);
  assert.equal(dadosMis.escalaDiaria["2026-12-28"].missoes.length, 1);
  const misSalva = dadosMis.escalaDiaria["2026-12-28"].missoes[0];
  assert.equal(misSalva.horario, "13:00 às 15:00");
  assert.equal(misSalva.coberturas[novoContratado.colaborador.id], idGest);

  // Backup JSON preserva missões do catálogo e do dia
  const backupStr = exportarBackupJSON(dadosMis);
  const analiseBkp = analisarBackupJSON(backupStr);
  assert.equal(analiseBkp.ok, true);
  assert.equal(analiseBkp.dados.configuracoes.missoes.length, 2);
  assert.equal(analiseBkp.dados.escalaDiaria["2026-12-28"].missoes.length, 1);

  dadosMis = removerMissaoDia(storage, dadosMis, {
    dataISO: "2026-12-28",
    missaoId: misSalva.id,
  });
  assert.equal(dadosMis.escalaDiaria["2026-12-28"].missoes, undefined);

  dadosMis = removerMissaoCatalogo(storage, dadosMis, { nomeMissao: "Auditoria de Estoque" });
  assert.deepEqual(dadosMis.configuracoes.missoes, ["Conferência de Caixa"]);
});
