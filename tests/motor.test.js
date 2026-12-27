import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  calcularEscala,
  resolverDia,
  selecionarEscalaVigente,
  validarFeriadosConfig,
  validarGruposConfig,
} from "../public/js/motor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "public", "data");

test("grupos.json contém exatamente os 10 grupos de Prevenção de Perdas (7 operação + 3 gestão) e respeita vigência parcial", async () => {
  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  assert.equal(validarGruposConfig(gruposConfig), true);

  const ids = gruposConfig.grupos.map((g) => g.id).sort();
  assert.deepEqual(ids, ["d1", "d2", "d3", "d4", "hp1", "hp2", "i1", "x", "y", "z"]);

  const completosOperacao = ["d1", "d4", "hp1"];
  const parciaisOperacao = ["d2", "d3", "hp2", "i1"];
  const gestao = ["x", "y", "z"];

  for (const id of completosOperacao) {
    const g = gruposConfig.grupos.find((x) => x.id === id);
    assert.equal(g.perfil, "operacao");
    assert.equal(g.escalas[0].semanas.length, 4, `${id} deve ter 4 semanas confirmadas`);
    assert.equal(g.escalas[0].vigenteAte, undefined, `${id} não deve ter vigenteAte`);
  }

  for (const id of parciaisOperacao) {
    const g = gruposConfig.grupos.find((x) => x.id === id);
    assert.equal(g.perfil, "operacao");
    assert.equal(g.escalas[0].semanas.length, 3, `${id} deve manter apenas as 3 semanas confirmadas`);
    assert.equal(g.escalas[0].vigenteAte, "2027-01-03", `${id} deve limitar vigência em 2027-01-03`);
  }

  for (const id of gestao) {
    const g = gruposConfig.grupos.find((x) => x.id === id);
    assert.equal(g.perfil, "gestao");
    assert.equal(g.escalas[0].semanas.length, 3, `${id} tem ciclo confirmado de 3 semanas`);
    assert.equal(g.escalas[0].vigenteAte, undefined, `${id} não deve ter vigenteAte`);
  }
});

test("feriados.json é válido e Natal 2026-12-25 é loja_fechada confirmada", async () => {
  const feriados = JSON.parse(await readFile(path.join(dataDir, "feriados.json"), "utf8"));
  assert.equal(validarFeriadosConfig(feriados), true);
  assert.equal(feriados["2026-12-25"].status, "loja_fechada");
  assert.equal(feriados["2026-12-25"].previsto, false);
});

test("resolverDia não projeta 4ª semana para grupos parciais após 2027-01-03", async () => {
  const gruposConfig = JSON.parse(await readFile(path.join(dataDir, "grupos.json"), "utf8"));
  const d2 = gruposConfig.grupos.find((g) => g.id === "d2");
  const d1 = gruposConfig.grupos.find((g) => g.id === "d1");

  // Último dia confirmado de D2 (domingo 2027-01-03 -> semana 3, dia 7 = folga [6, 7])
  assert.ok(selecionarEscalaVigente("2027-01-03", d2));
  const ultimoDiaD2 = resolverDia("2027-01-03", d2);
  assert.equal(ultimoDiaD2.situacao, "folga");

  // Dia seguinte (2027-01-04): D2 sem escala confirmada; D1 segue normalmente no ciclo de 4 semanas
  assert.equal(selecionarEscalaVigente("2027-01-04", d2), null);
  const foraVigenciaD2 = resolverDia("2027-01-04", d2);
  assert.equal(foraVigenciaD2.situacao, "sem_escala");
  assert.equal(foraVigenciaD2.origem, "sem_escala");

  const semana4D1 = resolverDia("2027-01-04", d1);
  assert.equal(semana4D1.semanaCiclo, 4);
  assert.equal(semana4D1.situacao, "folga"); // D1 semana 4 folga [1, 7] -> segunda = folga
  assert.equal(calcularEscala("2027-01-05", d1.escalas[0]).folga, false);
});
