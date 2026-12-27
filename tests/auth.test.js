import test from "node:test";
import assert from "node:assert/strict";

import {
  compararSegredosTempoConstante,
  criarCredencialSenha,
  extrairCookie,
  montarHeaderSetCookie,
  validarSenha,
  validarUsername,
  verificarCredencialSenha,
} from "../src/auth.js";
import { processarRequisicaoApi } from "../src/worker.js";
import { criarDadosVazios } from "../public/js/storage.js";

/**
 * Simulador leve de Cloudflare D1 em memória para testar todas as rotas
 * de autenticação, autorização, rate-limit e concorrência otimista do Worker.
 */
function criarD1Memoria() {
  const usuarios = new Map(); // id -> row
  const sessoes = new Map(); // token_hash -> row
  const escala = new Map(); // chave -> row
  const tentativas = new Map(); // chave -> row
  const auditoria = [];

  function preparar(sql) {
    const q = sql.replace(/\s+/g, " ").trim();
    return {
      _args: [],
      bind(...args) {
        this._args = args;
        return this;
      },
      async first() {
        const a = this._args;
        if (q.startsWith("SELECT COUNT(*) AS total FROM usuarios WHERE papel = 'admin' AND ativo = 1")) {
          let total = 0;
          for (const u of usuarios.values()) {
            if (u.papel === "admin" && u.ativo === 1) total += 1;
          }
          return { total };
        }
        if (q.startsWith("SELECT COUNT(*) AS total FROM usuarios")) {
          return { total: usuarios.size };
        }
        if (q.includes("FROM sessoes s INNER JOIN usuarios u")) {
          const s = sessoes.get(a[0]);
          if (!s) return null;
          const u = usuarios.get(s.usuario_id);
          if (!u) return null;
          return {
            tokenHash: s.token_hash,
            expiraEm: s.expira_em,
            id: u.id,
            username: u.username,
            nomeExibicao: u.nome_exibicao,
            papel: u.papel,
            trocarSenhaObrigatorio: u.trocar_senha_obrigatorio,
            ativo: u.ativo,
          };
        }
        if (q.startsWith("SELECT tentativas, janela_inicio, bloqueado_ate FROM tentativas_login")) {
          return tentativas.get(a[0]) || null;
        }
        if (q.startsWith("SELECT tentativas, janela_inicio FROM tentativas_login")) {
          return tentativas.get(a[0]) || null;
        }
        if (q.includes("FROM usuarios WHERE username = ?")) {
          for (const u of usuarios.values()) {
            if (u.username === a[0]) return { ...u };
          }
          return null;
        }
        if (q.includes("FROM usuarios WHERE id = ? AND ativo = 1")) {
          const u = usuarios.get(a[0]);
          return u && u.ativo === 1 ? { ...u } : null;
        }
        if (q.includes("FROM usuarios WHERE id = ?")) {
          const u = usuarios.get(a[0]);
          return u ? { ...u } : null;
        }
        if (q.includes("FROM estado_escala WHERE chave = ?")) {
          return escala.get(a[0]) || null;
        }
        throw new Error(`Query first() não simulada: ${q}`);
      },
      async all() {
        if (q.includes("FROM usuarios ORDER BY")) {
          const results = Array.from(usuarios.values()).sort((x, y) => {
            if (x.papel !== y.papel) return x.papel === "admin" ? -1 : 1;
            return x.nome_exibicao.localeCompare(y.nome_exibicao, "pt-BR");
          });
          return { results };
        }
        throw new Error(`Query all() não simulada: ${q}`);
      },
      async run() {
        const a = this._args;
        if (q.startsWith("INSERT INTO auditoria")) {
          auditoria.push({ usuario: a[0], acao: a[1], detalhe: a[2], criado_em: a[3] });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("INSERT INTO usuarios") && q.includes("WHERE NOT EXISTS")) {
          if (usuarios.size > 0) return { meta: { changes: 0 } };
          usuarios.set(a[0], {
            id: a[0],
            username: a[1],
            nome_exibicao: a[2],
            papel: "admin",
            senha_hash: a[3],
            senha_salt: a[4],
            senha_iteracoes: a[5],
            trocar_senha_obrigatorio: 0,
            ativo: 1,
            criado_em: a[6],
            atualizado_em: a[7],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("INSERT INTO usuarios")) {
          usuarios.set(a[0], {
            id: a[0],
            username: a[1],
            nome_exibicao: a[2],
            papel: a[3],
            senha_hash: a[4],
            senha_salt: a[5],
            senha_iteracoes: a[6],
            trocar_senha_obrigatorio: 1,
            ativo: 1,
            criado_em: a[7],
            atualizado_em: a[8],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("INSERT INTO sessoes")) {
          sessoes.set(a[0], {
            token_hash: a[0],
            usuario_id: a[1],
            criado_em: a[2],
            expira_em: a[3],
            ultimo_acesso: a[4],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("UPDATE sessoes SET ultimo_acesso")) {
          const s = sessoes.get(a[1]);
          if (s) s.ultimo_acesso = a[0];
          return { meta: { changes: s ? 1 : 0 } };
        }
        if (q.startsWith("DELETE FROM sessoes WHERE token_hash = ?")) {
          const ok = sessoes.delete(a[0]);
          return { meta: { changes: ok ? 1 : 0 } };
        }
        if (q.startsWith("DELETE FROM sessoes WHERE usuario_id = ? AND token_hash != ?")) {
          let c = 0;
          for (const [k, s] of Array.from(sessoes.entries())) {
            if (s.usuario_id === a[0] && k !== a[1]) {
              sessoes.delete(k);
              c += 1;
            }
          }
          return { meta: { changes: c } };
        }
        if (q.startsWith("DELETE FROM sessoes WHERE usuario_id = ?")) {
          let c = 0;
          for (const [k, s] of Array.from(sessoes.entries())) {
            if (s.usuario_id === a[0]) {
              sessoes.delete(k);
              c += 1;
            }
          }
          return { meta: { changes: c } };
        }
        if (q.startsWith("DELETE FROM sessoes WHERE expira_em <= ?")) {
          return { meta: { changes: 0 } };
        }
        if (q.startsWith("INSERT INTO tentativas_login")) {
          tentativas.set(a[0], {
            chave: a[0],
            tentativas: a[1],
            janela_inicio: a[2],
            bloqueado_ate: a[3],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("DELETE FROM tentativas_login WHERE chave = ?")) {
          tentativas.delete(a[0]);
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("DELETE FROM tentativas_login WHERE bloqueado_ate")) {
          return { meta: { changes: 0 } };
        }
        if (q.startsWith("UPDATE usuarios SET senha_hash = ?")) {
          const u = usuarios.get(a[4]);
          if (u) {
            u.senha_hash = a[0];
            u.senha_salt = a[1];
            u.senha_iteracoes = a[2];
            u.trocar_senha_obrigatorio = 0;
            u.atualizado_em = a[3];
          }
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (q.startsWith("UPDATE usuarios SET nome_exibicao = ?, papel = ?, ativo = ?, senha_hash = ?")) {
          const u = usuarios.get(a[7]);
          if (u) {
            u.nome_exibicao = a[0];
            u.papel = a[1];
            u.ativo = a[2];
            u.senha_hash = a[3];
            u.senha_salt = a[4];
            u.senha_iteracoes = a[5];
            u.trocar_senha_obrigatorio = 1;
            u.atualizado_em = a[6];
          }
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (q.startsWith("UPDATE usuarios SET nome_exibicao = ?, papel = ?, ativo = ?, atualizado_em = ?")) {
          const u = usuarios.get(a[4]);
          if (u) {
            u.nome_exibicao = a[0];
            u.papel = a[1];
            u.ativo = a[2];
            u.atualizado_em = a[3];
          }
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (q.startsWith("DELETE FROM usuarios WHERE id = ?")) {
          const ok = usuarios.delete(a[0]);
          return { meta: { changes: ok ? 1 : 0 } };
        }
        if (q.startsWith("INSERT INTO estado_escala")) {
          escala.set(a[0], {
            chave: a[0],
            versao: a[1],
            dados_json: a[2],
            atualizado_em: a[3],
            atualizado_por: a[4],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("UPDATE estado_escala")) {
          const atual = escala.get(a[4]);
          if (!atual || atual.versao !== a[5]) return { meta: { changes: 0 } };
          escala.set(a[4], {
            chave: a[4],
            versao: a[0],
            dados_json: a[1],
            atualizado_em: a[2],
            atualizado_por: a[3],
          });
          return { meta: { changes: 1 } };
        }
        if (q.startsWith("DELETE FROM estado_escala")) {
          escala.delete(a[0]);
          return { meta: { changes: 1 } };
        }
        throw new Error(`Query run() não simulada: ${q}`);
      },
    };
  }

  return {
    prepare: preparar,
    _auditoria: auditoria,
  };
}

function criarReq(caminho, { metodo = "GET", corpo = null, cookie = "", origin = "https://builder.eltonmarques.com" } = {}) {
  const headers = new Headers();
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  if (corpo !== null) headers.set("Content-Type", "application/json");
  headers.set("CF-Connecting-IP", "203.0.113.10");

  return new Request(`https://builder.eltonmarques.com${caminho}`, {
    method: metodo,
    headers,
    body: corpo !== null ? JSON.stringify(corpo) : undefined,
  });
}

function extrairSetCookiePar(resposta) {
  const sc = resposta.headers.get("Set-Cookie") || "";
  return sc.split(";")[0] || "";
}

test("PBKDF2-SHA256, timing-safe e validações de usuário/senha funcionam corretamente", async () => {
  const cred = await criarCredencialSenha("SenhaForte123!");
  assert.equal(cred.senhaSalt.length, 32);
  assert.equal(cred.senhaHash.length, 64);

  assert.equal(await verificarCredencialSenha("SenhaForte123!", cred.senhaSalt, cred.senhaHash), true);
  assert.equal(await verificarCredencialSenha("SenhaErrada999", cred.senhaSalt, cred.senhaHash), false);
  assert.equal(await compararSegredosTempoConstante("abc", "abc"), true);
  assert.equal(await compararSegredosTempoConstante("abc", "abd"), false);

  assert.equal(validarUsername("gestor.pp_01").ok, true);
  assert.equal(validarUsername("ab").ok, false);
  assert.equal(validarUsername("com espaco").ok, false);
  assert.equal(validarSenha("1234567").ok, false);
  assert.equal(validarSenha("12345678").ok, true);

  const hdr = montarHeaderSetCookie("tok123", { seguro: true, maxAge: 3600 });
  assert.match(hdr, /HttpOnly/);
  assert.match(hdr, /Secure/);
  assert.match(hdr, /SameSite=Strict/);
  assert.equal(extrairCookie("outro=1; escala_pp_sessao=tok123"), "tok123");
});

test("fluxo completo: setup atômico, anti-CSRF, rate-limit, RBAC de gestor, troca obrigatória e sync otimista", async () => {
  const db = criarD1Memoria();
  const env = { DB: db };
  const ctx = { waitUntil: () => {} };

  // 1. Antes do setup: precisaSetup = true e /api/dados exige login (401)
  const meInicial = await processarRequisicaoApi(criarReq("/api/auth/me"), env, ctx);
  assert.equal(meInicial.status, 200);
  assert.equal((await meInicial.json()).precisaSetup, true);

  const dadosSemLogin = await processarRequisicaoApi(criarReq("/api/dados"), env, ctx);
  assert.equal(dadosSemLogin.status, 401);

  // 2. Anti-CSRF bloqueia mutação de origem externa
  const csrfBloq = await processarRequisicaoApi(
    criarReq("/api/auth/setup", {
      metodo: "POST",
      origin: "https://evil.example",
      corpo: { username: "admin1", nomeExibicao: "Admin Teste", senha: "SenhaAdmin123" },
    }),
    env,
    ctx,
  );
  assert.equal(csrfBloq.status, 403);

  // 3. Setup cria o 1º admin e retorna cookie HttpOnly Secure SameSite=Strict
  const setupRes = await processarRequisicaoApi(
    criarReq("/api/auth/setup", {
      metodo: "POST",
      corpo: { username: "admin1", nomeExibicao: "Admin Teste", senha: "SenhaAdmin123" },
    }),
    env,
    ctx,
  );
  assert.equal(setupRes.status, 201);
  const setCookieAdmin = setupRes.headers.get("Set-Cookie");
  assert.match(setCookieAdmin, /HttpOnly/);
  assert.match(setCookieAdmin, /SameSite=Strict/);
  assert.match(setCookieAdmin, /Secure/);
  const cookieAdmin = extrairSetCookiePar(setupRes);

  // 4. Segunda tentativa de setup é permanentemente bloqueada (403)
  const setup2 = await processarRequisicaoApi(
    criarReq("/api/auth/setup", {
      metodo: "POST",
      corpo: { username: "invasor", nomeExibicao: "Invasor", senha: "SenhaInvasor123" },
    }),
    env,
    ctx,
  );
  assert.equal(setup2.status, 403);

  // 5. Admin salva dados na nuvem e concorrência otimista detecta versaoBase obsoleta (409)
  const dados1 = criarDadosVazios();
  dados1.colaboradores.push({
    id: "colab-1",
    nome: "Pessoa Operacao",
    matricula: "1001",
    cargo: "auxiliar_1",
    grupoId: "d1",
    turnoPadrao: "abertura",
    postoPadrao: "P1",
    habilitadoCftv: false,
    alocacaoMensal: {},
    ativo: true,
  });

  const save1 = await processarRequisicaoApi(
    criarReq("/api/dados", {
      metodo: "PUT",
      cookie: cookieAdmin,
      corpo: { versaoBase: 0, dados: dados1 },
    }),
    env,
    ctx,
  );
  assert.equal(save1.status, 200);
  assert.equal((await save1.json()).versao, 1);

  const saveConflito = await processarRequisicaoApi(
    criarReq("/api/dados", {
      metodo: "PUT",
      cookie: cookieAdmin,
      corpo: { versaoBase: 0, dados: dados1 },
    }),
    env,
    ctx,
  );
  assert.equal(saveConflito.status, 409);

  // 6. Admin cria conta de gestor com senha provisória
  const criarGest = await processarRequisicaoApi(
    criarReq("/api/usuarios", {
      metodo: "POST",
      cookie: cookieAdmin,
      corpo: {
        username: "gestor1",
        nomeExibicao: "Gestor Teste",
        papel: "gestor",
        senhaTemporaria: "TempSenha123",
      },
    }),
    env,
    ctx,
  );
  assert.equal(criarGest.status, 201);
  const gestorId = (await criarGest.json()).usuario.id;

  // 7. Gestor faz login -> bloqueado em /api/dados até trocar a senha provisória
  const loginGest = await processarRequisicaoApi(
    criarReq("/api/auth/login", {
      metodo: "POST",
      corpo: { username: "gestor1", senha: "TempSenha123" },
    }),
    env,
    ctx,
  );
  assert.equal(loginGest.status, 200);
  const bodyLoginGest = await loginGest.json();
  assert.equal(bodyLoginGest.usuario.trocarSenhaObrigatorio, true);
  const cookieGestor = extrairSetCookiePar(loginGest);

  const dadosAntesTroca = await processarRequisicaoApi(
    criarReq("/api/dados", { cookie: cookieGestor }),
    env,
    ctx,
  );
  assert.equal(dadosAntesTroca.status, 403);

  // 8. Gestor troca senha -> agora acessa /api/dados, mas continua proibido de acessar /api/usuarios e DELETE /api/dados
  const trocaRes = await processarRequisicaoApi(
    criarReq("/api/auth/trocar-senha", {
      metodo: "POST",
      cookie: cookieGestor,
      corpo: { senhaAtual: "TempSenha123", novaSenha: "NovaSenhaPessoal99" },
    }),
    env,
    ctx,
  );
  assert.equal(trocaRes.status, 200);

  const dadosGest = await processarRequisicaoApi(
    criarReq("/api/dados", { cookie: cookieGestor }),
    env,
    ctx,
  );
  assert.equal(dadosGest.status, 200);
  assert.equal((await dadosGest.json()).versao, 1);

  const usrComoGest = await processarRequisicaoApi(
    criarReq("/api/usuarios", { cookie: cookieGestor }),
    env,
    ctx,
  );
  assert.equal(usrComoGest.status, 403);

  const delDadosComoGest = await processarRequisicaoApi(
    criarReq("/api/dados", { metodo: "DELETE", cookie: cookieGestor, corpo: {} }),
    env,
    ctx,
  );
  assert.equal(delDadosComoGest.status, 403);

  // 9. Admin desativa gestor -> sessão do gestor cai imediatamente (401)
  const desativarRes = await processarRequisicaoApi(
    criarReq(`/api/usuarios/${gestorId}`, {
      metodo: "PATCH",
      cookie: cookieAdmin,
      corpo: { ativo: false },
    }),
    env,
    ctx,
  );
  assert.equal(desativarRes.status, 200);

  const gestRevogado = await processarRequisicaoApi(
    criarReq("/api/dados", { cookie: cookieGestor }),
    env,
    ctx,
  );
  assert.equal(gestRevogado.status, 401);

  // 10. Rate limit bloqueia após 5 falhas consecutivas de login (429)
  for (let i = 0; i < 5; i += 1) {
    const falha = await processarRequisicaoApi(
      criarReq("/api/auth/login", {
        metodo: "POST",
        corpo: { username: "admin1", senha: "SenhaErrada000" },
      }),
      env,
      ctx,
    );
    assert.equal(falha.status, 401);
  }
  const bloqueado = await processarRequisicaoApi(
    criarReq("/api/auth/login", {
      metodo: "POST",
      corpo: { username: "admin1", senha: "SenhaAdmin123" },
    }),
    env,
    ctx,
  );
  assert.equal(bloqueado.status, 429);
});
