import test from "node:test";
import assert from "node:assert/strict";

import {
  analisarImportacaoTexto,
  interpretarCargo,
  interpretarGrupo,
  interpretarTurno,
} from "../public/js/importador.js";
import {
  capitalizarNomeColaborador,
  encurtarNomeColaborador,
  obterRotuloCargo,
} from "../public/js/ui.js";

test("interpreta corretamente os 5 cargos de Prevenção de Perdas, grupos (incluindo X, Y, Z) e encurta nomes", () => {
  assert.equal(encurtarNomeColaborador("Pessoa Primeira Segunda Terceira"), "Pessoa Primeira");
  assert.equal(encurtarNomeColaborador("Pessoa da Silva Oliveira"), "Pessoa da Silva");
  assert.equal(encurtarNomeColaborador("Unico"), "Unico");
  assert.equal(capitalizarNomeColaborador("JOÃO DA SILVA OLIVEIRA"), "João da Silva Oliveira");
  assert.equal(capitalizarNomeColaborador("MARIA DOS SANTOS E SOUZA"), "Maria dos Santos e Souza");
  assert.equal(capitalizarNomeColaborador("ANA D'ÁVILA"), "Ana D'Ávila");
  assert.equal(capitalizarNomeColaborador("de souza"), "De Souza");
  assert.equal(encurtarNomeColaborador("JOÃO DA SILVA OLIVEIRA"), "João da Silva");
  assert.equal(encurtarNomeColaborador("MARIA DOS SANTOS"), "Maria dos Santos");
  assert.equal(encurtarNomeColaborador("PEDRO HENRIQUE COSTA"), "Pedro Henrique");

  assert.equal(obterRotuloCargo("auxiliar_1", { curto: true }), "Nível 1");
  assert.equal(obterRotuloCargo("auxiliar_2", { curto: true }), "Nível 2");
  assert.equal(obterRotuloCargo("auxiliar_1"), "Prevenção Nível 1");
  assert.equal(obterRotuloCargo("auxiliar_2"), "Prevenção Nível 2");
  assert.equal(interpretarCargo("Prevenção Nível 1"), "auxiliar_1");
  assert.equal(interpretarCargo("Prevenção Nível 2"), "auxiliar_2");
  assert.equal(interpretarCargo("Auxiliar de Prevenção de Perdas Nível 1"), "auxiliar_1");
  assert.equal(interpretarCargo("Auxiliar 2"), "auxiliar_2");
  assert.equal(interpretarCargo("Aux N2"), "auxiliar_2");
  assert.equal(interpretarCargo("Encarregado de Prevenção de Perdas"), "encarregado");
  assert.equal(interpretarCargo("Supervisor PP"), "supervisor");
  assert.equal(interpretarCargo("Gerente de Prevenção de Perdas"), "gerente");
  assert.equal(interpretarCargo(""), "");

  assert.equal(interpretarGrupo("Grupo D1"), "d1");
  assert.equal(interpretarGrupo("HP-2"), "hp2");
  assert.equal(interpretarGrupo("I1"), "i1");
  assert.equal(interpretarGrupo("Grupo X"), "x");
  assert.equal(interpretarGrupo("Y"), "y");
  assert.equal(interpretarGrupo("Z"), "z");
  assert.equal(interpretarGrupo("N1"), null);

  assert.equal(interpretarTurno("Abertura"), "abertura");
  assert.equal(interpretarTurno("Intermédio"), "intermedio");
  assert.equal(interpretarTurno("Intermediário"), "intermedio");
  assert.equal(interpretarTurno("Fechamento"), "fechamento");
  assert.equal(interpretarTurno("Tarde"), "fechamento");
});

test("analisarImportacaoTexto reconhece texto colado do Excel (TSV) com cabeçalho e detecta duplicados", () => {
  const textoExcel = [
    "Matrícula\tNome\tCargo\tGrupo\tTurno",
    "1001\tPessoa Alfa\tAuxiliar Nível 1\tD1\tAbertura",
    "1002\tPessoa Beta\tEncarregado\tHP1\tFechamento",
    "1003\tPessoa Gama\tSupervisor\t\tIntermédio",
  ].join("\n");

  const existentes = [
    { id: "c-alfa", nome: "Pessoa Alfa", matricula: "1001", cargo: "auxiliar_1", grupoId: "d1" },
  ];

  const analise = analisarImportacaoTexto(textoExcel, {
    colaboradoresExistentes: existentes,
  });

  assert.equal(analise.ok, true);
  assert.equal(analise.resumo.total, 3);
  assert.equal(analise.resumo.novos, 2);
  assert.equal(analise.resumo.existentes, 1);
  assert.equal(analise.resumo.semGrupoCount, 1);

  assert.equal(analise.itens[0].acao, "atualizar");
  assert.equal(analise.itens[0].existenteId, "c-alfa");
  assert.equal(analise.itens[1].grupoId, "hp1");
  assert.equal(analise.itens[1].cargo, "encarregado");
  assert.equal(analise.itens[2].grupoPendente, true);
  assert.equal(analise.itens[2].turnoPadrao, "intermedio");
});

test("analisarImportacaoTexto funciona sem cabeçalho (CSV ponto e vírgula começando por matrícula)", () => {
  const csv = [
    "2050;PESSOA DELTA DA SILVA;Auxiliar Nível 2;D4;Fechamento",
    "2051;PESSOA ÉPSILON;Gerente;I1;Abertura",
  ].join("\n");

  const analise = analisarImportacaoTexto(csv);
  assert.equal(analise.ok, true);
  assert.equal(analise.itens.length, 2);
  assert.equal(analise.itens[0].matricula, "2050");
  assert.equal(analise.itens[0].nome, "Pessoa Delta da Silva");
  assert.equal(analise.itens[0].cargo, "auxiliar_2");
  assert.equal(analise.itens[0].grupoId, "d4");
  assert.equal(analise.itens[1].nome, "Pessoa Épsilon");
  assert.equal(analise.itens[1].cargo, "gerente");
  assert.equal(analise.itens[1].grupoId, "i1");
});

test("analisarImportacaoTexto não importa Setor Prevenção de Perdas como posto e deixa turno não selecionado quando ausente", () => {
  const textoExcel = [
    "Matrícula\tNome\tCargo\tSetor\tGrupo",
    "3010\tPessoa Alfa Beta Gama\tPrevenção Nível 1\tPrevenção de Perdas\tD1",
    "3011\tGestor Delta Épsilon\tSupervisor\tPrevenção de Perdas\t",
  ].join("\n");

  const analise = analisarImportacaoTexto(textoExcel);
  assert.equal(analise.ok, true);
  assert.equal(analise.itens[0].postoPadrao, "");
  assert.equal(analise.itens[0].turnoPadrao, "");
  assert.equal(analise.itens[1].postoPadrao, "");
  assert.equal(analise.itens[1].grupoId, "x");
  assert.equal(analise.itens[1].turnoPadrao, "");
});
