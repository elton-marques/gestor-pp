/**
 * Cloudflare Worker do Escala Builder:
 * - Serve /api/* com autenticação obrigatória (usuário + senha PBKDF2-SHA256),
 *   cookies HttpOnly SameSite=Strict, anti-CSRF (Origin), rate-limit em D1,
 *   gestão de usuários pelo Admin e persistência sincronizada da escala no D1.
 * - Demais requisições delegam para Cloudflare Static Assets (env.ASSETS).
 */

import { validarDadosArmazenados } from "../public/js/storage.js";
import {
  DURACAO_SESSAO_SEGUNDOS,
  NOME_COOKIE_SESSAO,
  compararSegredosTempoConstante,
  criarCredencialSenha,
  extrairCookie,
  gerarBytesAleatoriosHex,
  gerarUsuarioId,
  hashSha256Hex,
  montarHeaderLimparCookie,
  montarHeaderSetCookie,
  normalizarUsername,
  validarNomeExibicao,
  validarSenha,
  validarUsername,
  verificarCredencialSenha,
} from "./auth.js";

const GRUPOS_VALIDOS_PP = Object.freeze([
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
]);

const MAX_BODY_BYTES = 512 * 1024; // 512 KB
const RATE_LIMIT_MAX_FALHAS = 5;
const RATE_LIMIT_JANELA_MS = 15 * 60 * 1000; // 15 min
const RATE_LIMIT_BLOQUEIO_MS = 15 * 60 * 1000; // 15 min
const CHAVE_ESCALA_PRINCIPAL = "principal";

function ehRequisicaoSegura(request) {
  const url = new URL(request.url);
  if (url.protocol === "https:") return true;
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return false;
  return true;
}

function respostaJson(corpo, status = 200, headersExtras = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
    ...headersExtras,
  });
  return new Response(JSON.stringify(corpo), { status, headers });
}

function verificarOrigemSameOrigin(request) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin) {
    return origin === url.origin;
  }
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      return new URL(referer).origin === url.origin;
    } catch {
      return false;
    }
  }
  return false;
}

async function lerJsonLimitado(request, maxBytes = MAX_BODY_BYTES) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw { status: 415, erro: "Content-Type deve ser application/json." };
  }
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw { status: 413, erro: "Corpo da requisição excede o limite permitido." };
  }

  const texto = await request.text();
  const bytes = new TextEncoder().encode(texto).byteLength;
  if (bytes > maxBytes) {
    throw { status: 413, erro: "Corpo da requisição excede o limite permitido." };
  }
  try {
    return texto ? JSON.parse(texto) : {};
  } catch {
    throw { status: 400, erro: "JSON inválido na requisição." };
  }
}

async function registrarAuditoria(db, usuario, acao, detalhe = "") {
  try {
    await db
      .prepare("INSERT INTO auditoria (usuario, acao, detalhe, criado_em) VALUES (?, ?, ?, ?)")
      .bind(String(usuario || "sistema"), String(acao), String(detalhe).slice(0, 180), new Date().toISOString())
      .run();
  } catch {
    // Falha de auditoria não interrompe operação principal
  }
}

async function limparSessoesExpiradas(db) {
  try {
    const agoraISO = new Date().toISOString();
    await db.prepare("DELETE FROM sessoes WHERE expira_em <= ?").bind(agoraISO).run();
    const limiteRate = Date.now() - RATE_LIMIT_JANELA_MS * 4;
    await db
      .prepare("DELETE FROM tentativas_login WHERE bloqueado_ate < ? AND janela_inicio < ?")
      .bind(Date.now(), limiteRate)
      .run();
  } catch {
    // Ignora falha de faxina assíncrona
  }
}

async function obterSessaoAtual(request, db) {
  const token = extrairCookie(request.headers.get("Cookie"), NOME_COOKIE_SESSAO);
  if (!token) return null;

  const tokenHash = await hashSha256Hex(token);
  const agoraISO = new Date().toISOString();

  const row = await db
    .prepare(
      `SELECT
         s.token_hash AS tokenHash,
         s.expira_em AS expiraEm,
         u.id AS id,
         u.username AS username,
         u.nome_exibicao AS nomeExibicao,
         u.papel AS papel,
         u.trocar_senha_obrigatorio AS trocarSenhaObrigatorio,
         u.ativo AS ativo
       FROM sessoes s
       INNER JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = ?`,
    )
    .bind(tokenHash)
    .first();

  if (!row) return null;
  if (row.expiraEm <= agoraISO || row.ativo !== 1) {
    await db.prepare("DELETE FROM sessoes WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }

  return {
    tokenHash: row.tokenHash,
    usuario: {
      id: row.id,
      username: row.username,
      nomeExibicao: row.nomeExibicao,
      papel: row.papel,
      trocarSenhaObrigatorio: Boolean(row.trocarSenhaObrigatorio),
    },
  };
}

async function criarSessaoNoBanco(db, usuarioId) {
  const token = gerarBytesAleatoriosHex(32);
  const tokenHash = await hashSha256Hex(token);
  const agora = new Date();
  const expira = new Date(agora.getTime() + DURACAO_SESSAO_SEGUNDOS * 1000);

  await db
    .prepare(
      "INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em, ultimo_acesso) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(tokenHash, usuarioId, agora.toISOString(), expira.toISOString(), agora.toISOString())
    .run();

  return { token, tokenHash };
}

async function obterChaveRateLimit(request, username) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "desconhecido";
  return hashSha256Hex(`${ip}|${normalizarUsername(username)}`);
}

async function verificarBloqueioLogin(db, chave) {
  const reg = await db
    .prepare("SELECT tentativas, janela_inicio, bloqueado_ate FROM tentativas_login WHERE chave = ?")
    .bind(chave)
    .first();
  if (!reg) return { bloqueado: false };
  const agora = Date.now();
  if (reg.bloqueado_ate && reg.bloqueado_ate > agora) {
    const minutosRestantes = Math.max(1, Math.ceil((reg.bloqueado_ate - agora) / 60000));
    return { bloqueado: true, minutosRestantes };
  }
  return { bloqueado: false };
}

async function registrarFalhaLogin(db, chave) {
  const agora = Date.now();
  const reg = await db
    .prepare("SELECT tentativas, janela_inicio FROM tentativas_login WHERE chave = ?")
    .bind(chave)
    .first();

  let tentativas = 1;
  let janelaInicio = agora;
  if (reg && agora - reg.janela_inicio <= RATE_LIMIT_JANELA_MS) {
    tentativas = Number(reg.tentativas || 0) + 1;
    janelaInicio = reg.janela_inicio;
  }

  const bloqueadoAte = tentativas >= RATE_LIMIT_MAX_FALHAS ? agora + RATE_LIMIT_BLOQUEIO_MS : 0;

  await db
    .prepare(
      `INSERT INTO tentativas_login (chave, tentativas, janela_inicio, bloqueado_ate)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(chave) DO UPDATE SET
         tentativas = excluded.tentativas,
         janela_inicio = excluded.janela_inicio,
         bloqueado_ate = excluded.bloqueado_ate`,
    )
    .bind(chave, tentativas, janelaInicio, bloqueadoAte)
    .run();
}

async function limparFalhasLogin(db, chave) {
  await db.prepare("DELETE FROM tentativas_login WHERE chave = ?").bind(chave).run();
}

/* =========================================================
   HANDLERS DE AUTENTICAÇÃO
   ========================================================= */

async function handleAuthMe(request, env, ctx) {
  const contagem = await env.DB.prepare("SELECT COUNT(*) AS total FROM usuarios").first();
  const totalUsuarios = Number(contagem?.total || 0);
  const precisaSetup = totalUsuarios === 0;

  if (precisaSetup) {
    return respostaJson({
      autenticado: false,
      precisaSetup: true,
      requerCodigoSetup: Boolean(env.SETUP_SECRET),
      usuario: null,
    });
  }

  const sessao = await obterSessaoAtual(request, env.DB);
  if (!sessao) {
    return respostaJson({
      autenticado: false,
      precisaSetup: false,
      usuario: null,
    });
  }

  ctx.waitUntil(
    env.DB.prepare("UPDATE sessoes SET ultimo_acesso = ? WHERE token_hash = ?")
      .bind(new Date().toISOString(), sessao.tokenHash)
      .run()
      .catch(() => {}),
  );

  return respostaJson({
    autenticado: true,
    precisaSetup: false,
    usuario: sessao.usuario,
  });
}

async function handleAuthSetup(request, env, ctx) {
  const contagem = await env.DB.prepare("SELECT COUNT(*) AS total FROM usuarios").first();
  if (Number(contagem?.total || 0) > 0) {
    return respostaJson(
      { erro: "A configuração inicial do administrador já foi concluída." },
      403,
    );
  }

  const body = await lerJsonLimitado(request, 16 * 1024);

  if (env.SETUP_SECRET) {
    const validoCodigo = await compararSegredosTempoConstante(
      body.codigoSetup || "",
      env.SETUP_SECRET,
    );
    if (!validoCodigo) {
      return respostaJson({ erro: "Código de ativação inicial inválido." }, 403);
    }
  }

  const resUser = validarUsername(body.username);
  if (!resUser.ok) return respostaJson({ erro: resUser.erro }, 400);

  const resNome = validarNomeExibicao(body.nomeExibicao);
  if (!resNome.ok) return respostaJson({ erro: resNome.erro }, 400);

  const resSenha = validarSenha(body.senha);
  if (!resSenha.ok) return respostaJson({ erro: resSenha.erro }, 400);

  const cred = await criarCredencialSenha(body.senha);
  const id = gerarUsuarioId();
  const agoraISO = new Date().toISOString();

  // Inserção condicional atômica: garante que apenas o 1º admin consiga se registrar
  const resultadoInsert = await env.DB.prepare(
    `INSERT INTO usuarios (
       id, username, nome_exibicao, papel, senha_hash, senha_salt, senha_iteracoes,
       trocar_senha_obrigatorio, ativo, criado_em, atualizado_em
     )
     SELECT ?, ?, ?, 'admin', ?, ?, ?, 0, 1, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM usuarios)`,
  )
    .bind(
      id,
      resUser.username,
      resNome.nome,
      cred.senhaHash,
      cred.senhaSalt,
      cred.senhaIteracoes,
      agoraISO,
      agoraISO,
    )
    .run();

  if (!resultadoInsert.meta || Number(resultadoInsert.meta.changes || 0) === 0) {
    return respostaJson(
      { erro: "A configuração inicial do administrador já foi concluída." },
      403,
    );
  }

  const { token } = await criarSessaoNoBanco(env.DB, id);
  ctx.waitUntil(registrarAuditoria(env.DB, resUser.username, "setup_admin", "Primeiro admin criado"));

  return respostaJson(
    {
      ok: true,
      usuario: {
        id,
        username: resUser.username,
        nomeExibicao: resNome.nome,
        papel: "admin",
        trocarSenhaObrigatorio: false,
      },
    },
    201,
    {
      "Set-Cookie": montarHeaderSetCookie(token, { seguro: ehRequisicaoSegura(request) }),
    },
  );
}

async function handleAuthLogin(request, env, ctx) {
  const body = await lerJsonLimitado(request, 16 * 1024);
  const usernameNorm = normalizarUsername(body.username);
  const senha = typeof body.senha === "string" ? body.senha : "";

  if (!usernameNorm || !senha) {
    return respostaJson({ erro: "Informe usuário e senha." }, 400);
  }

  const chaveRate = await obterChaveRateLimit(request, usernameNorm);
  const statusRate = await verificarBloqueioLogin(env.DB, chaveRate);
  if (statusRate.bloqueado) {
    return respostaJson(
      {
        erro: `Muitas tentativas inválidas. Aguarde ${statusRate.minutosRestantes} minuto(s) e tente novamente.`,
      },
      429,
    );
  }

  const user = await env.DB.prepare(
    `SELECT id, username, nome_exibicao, papel, senha_hash, senha_salt, senha_iteracoes,
            trocar_senha_obrigatorio, ativo
     FROM usuarios
     WHERE username = ?`,
  )
    .bind(usernameNorm)
    .first();

  if (!user || user.ativo !== 1) {
    await registrarFalhaLogin(env.DB, chaveRate);
    return respostaJson({ erro: "Usuário ou senha inválidos." }, 401);
  }

  const senhaValida = await verificarCredencialSenha(
    senha,
    user.senha_salt,
    user.senha_hash,
    Number(user.senha_iteracoes || 100000),
  );

  if (!senhaValida) {
    await registrarFalhaLogin(env.DB, chaveRate);
    return respostaJson({ erro: "Usuário ou senha inválidos." }, 401);
  }

  await limparFalhasLogin(env.DB, chaveRate);
  const { token } = await criarSessaoNoBanco(env.DB, user.id);

  ctx.waitUntil(registrarAuditoria(env.DB, user.username, "login", "Sessão iniciada"));
  ctx.waitUntil(limparSessoesExpiradas(env.DB));

  return respostaJson(
    {
      ok: true,
      usuario: {
        id: user.id,
        username: user.username,
        nomeExibicao: user.nome_exibicao,
        papel: user.papel,
        trocarSenhaObrigatorio: Boolean(user.trocar_senha_obrigatorio),
      },
    },
    200,
    {
      "Set-Cookie": montarHeaderSetCookie(token, { seguro: ehRequisicaoSegura(request) }),
    },
  );
}

async function handleAuthLogout(request, env, ctx) {
  const sessao = await obterSessaoAtual(request, env.DB);
  if (sessao) {
    await env.DB.prepare("DELETE FROM sessoes WHERE token_hash = ?")
      .bind(sessao.tokenHash)
      .run();
    ctx.waitUntil(registrarAuditoria(env.DB, sessao.usuario.username, "logout", "Sessão encerrada"));
  }
  return respostaJson({ ok: true }, 200, {
    "Set-Cookie": montarHeaderLimparCookie({ seguro: ehRequisicaoSegura(request) }),
  });
}

async function handleAuthTrocarSenha(request, env, ctx, sessao) {
  const body = await lerJsonLimitado(request, 16 * 1024);
  const senhaAtual = typeof body.senhaAtual === "string" ? body.senhaAtual : "";
  const novaSenha = typeof body.novaSenha === "string" ? body.novaSenha : "";

  if (!senhaAtual) {
    return respostaJson({ erro: "Informe sua senha atual." }, 400);
  }
  const resNova = validarSenha(novaSenha);
  if (!resNova.ok) {
    return respostaJson({ erro: resNova.erro }, 400);
  }
  if (senhaAtual === novaSenha) {
    return respostaJson({ erro: "A nova senha deve ser diferente da senha atual." }, 400);
  }

  const user = await env.DB.prepare(
    "SELECT senha_hash, senha_salt, senha_iteracoes FROM usuarios WHERE id = ? AND ativo = 1",
  )
    .bind(sessao.usuario.id)
    .first();

  if (!user) {
    return respostaJson({ erro: "Usuário não encontrado." }, 401);
  }

  const atualOk = await verificarCredencialSenha(
    senhaAtual,
    user.senha_salt,
    user.senha_hash,
    Number(user.senha_iteracoes || 100000),
  );
  if (!atualOk) {
    return respostaJson({ erro: "Senha atual incorreta." }, 401);
  }

  const cred = await criarCredencialSenha(novaSenha);
  const agoraISO = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE usuarios
     SET senha_hash = ?, senha_salt = ?, senha_iteracoes = ?,
         trocar_senha_obrigatorio = 0, atualizado_em = ?
     WHERE id = ?`,
  )
    .bind(cred.senhaHash, cred.senhaSalt, cred.senhaIteracoes, agoraISO, sessao.usuario.id)
    .run();

  // Revoga outras sessões do mesmo usuário (mantém apenas a sessão atual renovada)
  await env.DB.prepare("DELETE FROM sessoes WHERE usuario_id = ? AND token_hash != ?")
    .bind(sessao.usuario.id, sessao.tokenHash)
    .run();

  ctx.waitUntil(registrarAuditoria(env.DB, sessao.usuario.username, "trocar_senha", "Senha alterada"));

  return respostaJson({
    ok: true,
    usuario: {
      ...sessao.usuario,
      trocarSenhaObrigatorio: false,
    },
  });
}

/* =========================================================
   HANDLERS DE USUÁRIOS (EXCLUSIVO ADMIN)
   ========================================================= */

async function handleListarUsuarios(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, username, nome_exibicao, papel, trocar_senha_obrigatorio, ativo, criado_em, atualizado_em
     FROM usuarios
     ORDER BY CASE papel WHEN 'admin' THEN 0 ELSE 1 END, nome_exibicao COLLATE NOCASE ASC`,
  ).all();

  const usuarios = (results || []).map((u) => ({
    id: u.id,
    username: u.username,
    nomeExibicao: u.nome_exibicao,
    papel: u.papel,
    trocarSenhaObrigatorio: Boolean(u.trocar_senha_obrigatorio),
    ativo: u.ativo === 1,
    criadoEm: u.criado_em,
    atualizadoEm: u.atualizado_em,
  }));

  return respostaJson({ usuarios });
}

async function handleCriarUsuario(request, env, ctx, sessao) {
  const body = await lerJsonLimitado(request, 16 * 1024);

  const resUser = validarUsername(body.username);
  if (!resUser.ok) return respostaJson({ erro: resUser.erro }, 400);

  const resNome = validarNomeExibicao(body.nomeExibicao);
  if (!resNome.ok) return respostaJson({ erro: resNome.erro }, 400);

  const resSenha = validarSenha(body.senhaTemporaria);
  if (!resSenha.ok) return respostaJson({ erro: resSenha.erro }, 400);

  const papel = body.papel === "admin" ? "admin" : "gestor";

  const jaExiste = await env.DB.prepare("SELECT id FROM usuarios WHERE username = ?")
    .bind(resUser.username)
    .first();
  if (jaExiste) {
    return respostaJson({ erro: "Já existe um usuário cadastrado com este nome de acesso." }, 409);
  }

  const cred = await criarCredencialSenha(body.senhaTemporaria);
  const id = gerarUsuarioId();
  const agoraISO = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO usuarios (
       id, username, nome_exibicao, papel, senha_hash, senha_salt, senha_iteracoes,
       trocar_senha_obrigatorio, ativo, criado_em, atualizado_em
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
  )
    .bind(
      id,
      resUser.username,
      resNome.nome,
      papel,
      cred.senhaHash,
      cred.senhaSalt,
      cred.senhaIteracoes,
      agoraISO,
      agoraISO,
    )
    .run();

  ctx.waitUntil(
    registrarAuditoria(
      env.DB,
      sessao.usuario.username,
      "criar_usuario",
      `Criou ${resUser.username} (${papel})`,
    ),
  );

  return respostaJson(
    {
      ok: true,
      usuario: {
        id,
        username: resUser.username,
        nomeExibicao: resNome.nome,
        papel,
        trocarSenhaObrigatorio: true,
        ativo: true,
        criadoEm: agoraISO,
      },
    },
    201,
  );
}

async function handleAtualizarUsuario(request, env, ctx, sessao, alvoId) {
  const alvo = await env.DB.prepare(
    "SELECT id, username, nome_exibicao, papel, ativo FROM usuarios WHERE id = ?",
  )
    .bind(alvoId)
    .first();

  if (!alvo) {
    return respostaJson({ erro: "Usuário não encontrado." }, 404);
  }

  const body = await lerJsonLimitado(request, 16 * 1024);
  const agoraISO = new Date().toISOString();

  const novoNome = body.nomeExibicao !== undefined ? validarNomeExibicao(body.nomeExibicao) : null;
  if (novoNome && !novoNome.ok) return respostaJson({ erro: novoNome.erro }, 400);

  const novoPapel =
    body.papel !== undefined ? (body.papel === "admin" ? "admin" : "gestor") : alvo.papel;
  const novoAtivo = body.ativo !== undefined ? (body.ativo ? 1 : 0) : alvo.ativo;

  // Protege contra deixar o sistema sem nenhum admin ativo
  const perdendoAdmin =
    alvo.papel === "admin" && alvo.ativo === 1 && (novoPapel !== "admin" || novoAtivo !== 1);
  if (perdendoAdmin) {
    if (alvo.id === sessao.usuario.id) {
      return respostaJson(
        { erro: "Você não pode desativar ou remover o papel de administrador da própria conta." },
        400,
      );
    }
    const adminsAtivos = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM usuarios WHERE papel = 'admin' AND ativo = 1",
    ).first();
    if (Number(adminsAtivos?.total || 0) <= 1) {
      return respostaJson(
        { erro: "É obrigatório manter pelo menos um administrador ativo." },
        400,
      );
    }
  }

  let revogarSessoes = novoAtivo === 0;

  if (body.novaSenhaTemporaria !== undefined && String(body.novaSenhaTemporaria).length > 0) {
    const resSenha = validarSenha(body.novaSenhaTemporaria);
    if (!resSenha.ok) return respostaJson({ erro: resSenha.erro }, 400);

    const cred = await criarCredencialSenha(body.novaSenhaTemporaria);
    await env.DB.prepare(
      `UPDATE usuarios
       SET nome_exibicao = ?, papel = ?, ativo = ?,
           senha_hash = ?, senha_salt = ?, senha_iteracoes = ?,
           trocar_senha_obrigatorio = 1, atualizado_em = ?
       WHERE id = ?`,
    )
      .bind(
        novoNome ? novoNome.nome : alvo.nome_exibicao,
        novoPapel,
        novoAtivo,
        cred.senhaHash,
        cred.senhaSalt,
        cred.senhaIteracoes,
        agoraISO,
        alvo.id,
      )
      .run();
    revogarSessoes = true;
  } else {
    await env.DB.prepare(
      `UPDATE usuarios
       SET nome_exibicao = ?, papel = ?, ativo = ?, atualizado_em = ?
       WHERE id = ?`,
    )
      .bind(novoNome ? novoNome.nome : alvo.nome_exibicao, novoPapel, novoAtivo, agoraISO, alvo.id)
      .run();
  }

  if (revogarSessoes) {
    await env.DB.prepare("DELETE FROM sessoes WHERE usuario_id = ?").bind(alvo.id).run();
  }

  ctx.waitUntil(
    registrarAuditoria(
      env.DB,
      sessao.usuario.username,
      "atualizar_usuario",
      `Atualizou ${alvo.username} (ativo=${novoAtivo}, papel=${novoPapel})`,
    ),
  );

  return respostaJson({ ok: true });
}

async function handleExcluirUsuario(env, ctx, sessao, alvoId) {
  if (alvoId === sessao.usuario.id) {
    return respostaJson({ erro: "Você não pode excluir a própria conta." }, 400);
  }

  const alvo = await env.DB.prepare("SELECT id, username, papel, ativo FROM usuarios WHERE id = ?")
    .bind(alvoId)
    .first();
  if (!alvo) {
    return respostaJson({ erro: "Usuário não encontrado." }, 404);
  }

  if (alvo.papel === "admin" && alvo.ativo === 1) {
    const adminsAtivos = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM usuarios WHERE papel = 'admin' AND ativo = 1",
    ).first();
    if (Number(adminsAtivos?.total || 0) <= 1) {
      return respostaJson(
        { erro: "Não é possível excluir o único administrador ativo." },
        400,
      );
    }
  }

  await env.DB.prepare("DELETE FROM sessoes WHERE usuario_id = ?").bind(alvo.id).run();
  await env.DB.prepare("DELETE FROM usuarios WHERE id = ?").bind(alvo.id).run();

  ctx.waitUntil(
    registrarAuditoria(env.DB, sessao.usuario.username, "excluir_usuario", `Excluiu ${alvo.username}`),
  );

  return respostaJson({ ok: true });
}

/* =========================================================
   HANDLERS DE DADOS DA ESCALA (SINCRONIZADOS NO D1)
   ========================================================= */

async function handleObterDados(env) {
  const row = await env.DB.prepare(
    "SELECT versao, dados_json, atualizado_em, atualizado_por FROM estado_escala WHERE chave = ?",
  )
    .bind(CHAVE_ESCALA_PRINCIPAL)
    .first();

  if (!row) {
    return respostaJson({
      versao: 0,
      atualizadoEm: null,
      atualizadoPor: null,
      dados: null,
    });
  }

  let dados = null;
  try {
    dados = JSON.parse(row.dados_json);
  } catch {
    return respostaJson({ erro: "Dados salvos na nuvem estão corrompidos." }, 500);
  }

  return respostaJson({
    versao: Number(row.versao || 0),
    atualizadoEm: row.atualizado_em,
    atualizadoPor: row.atualizado_por || null,
    dados,
  });
}

async function handleSalvarDados(request, env, ctx, sessao) {
  const body = await lerJsonLimitado(request, MAX_BODY_BYTES);
  const dados = body.dados;
  const versaoBase = Number(body.versaoBase ?? 0);
  const forcarSobrescrita = Boolean(body.forcarSobrescrita);

  if (!Number.isInteger(versaoBase) || versaoBase < 0) {
    return respostaJson({ erro: "versaoBase inválida." }, 400);
  }

  try {
    validarDadosArmazenados(dados, GRUPOS_VALIDOS_PP);
  } catch (erro) {
    return respostaJson(
      { erro: erro instanceof Error ? erro.message : "Dados da escala inválidos." },
      400,
    );
  }

  const serializado = JSON.stringify(dados);
  const agoraISO = new Date().toISOString();

  const existente = await env.DB.prepare(
    "SELECT versao, dados_json, atualizado_em, atualizado_por FROM estado_escala WHERE chave = ?",
  )
    .bind(CHAVE_ESCALA_PRINCIPAL)
    .first();

  if (!existente) {
    const novaVersao = 1;
    await env.DB.prepare(
      `INSERT INTO estado_escala (chave, versao, dados_json, atualizado_em, atualizado_por)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(CHAVE_ESCALA_PRINCIPAL, novaVersao, serializado, agoraISO, sessao.usuario.username)
      .run();

    ctx.waitUntil(
      registrarAuditoria(
        env.DB,
        sessao.usuario.username,
        "salvar_escala",
        `Versão ${novaVersao} (${dados.colaboradores.length} colaboradores)`,
      ),
    );

    return respostaJson({
      ok: true,
      versao: novaVersao,
      atualizadoEm: agoraISO,
      atualizadoPor: sessao.usuario.username,
    });
  }

  const versaoAtual = Number(existente.versao || 0);
  if (!forcarSobrescrita && versaoBase !== versaoAtual) {
    let dadosAtuais = null;
    try {
      dadosAtuais = JSON.parse(existente.dados_json);
    } catch {
      dadosAtuais = null;
    }
    return respostaJson(
      {
        erro: `Outro gestor (${existente.atualizado_por || "equipe"}) salvou alterações antes. Atualizamos seus dados para a versão mais recente.`,
        conflito: true,
        versao: versaoAtual,
        atualizadoEm: existente.atualizado_em,
        atualizadoPor: existente.atualizado_por || null,
        dados: dadosAtuais,
      },
      409,
    );
  }

  const novaVersao = versaoAtual + 1;
  const resUpd = await env.DB.prepare(
    `UPDATE estado_escala
     SET versao = ?, dados_json = ?, atualizado_em = ?, atualizado_por = ?
     WHERE chave = ? AND versao = ?`,
  )
    .bind(
      novaVersao,
      serializado,
      agoraISO,
      sessao.usuario.username,
      CHAVE_ESCALA_PRINCIPAL,
      versaoAtual,
    )
    .run();

  if (!resUpd.meta || Number(resUpd.meta.changes || 0) === 0) {
    return respostaJson(
      {
        erro: "Concorrência detectada ao salvar. Recarregue a versão mais recente e tente novamente.",
        conflito: true,
      },
      409,
    );
  }

  ctx.waitUntil(
    registrarAuditoria(
      env.DB,
      sessao.usuario.username,
      "salvar_escala",
      `Versão ${novaVersao} (${dados.colaboradores.length} colaboradores)`,
    ),
  );

  return respostaJson({
    ok: true,
    versao: novaVersao,
    atualizadoEm: agoraISO,
    atualizadoPor: sessao.usuario.username,
  });
}

async function handleApagarDados(env, ctx, sessao) {
  await env.DB.prepare("DELETE FROM estado_escala WHERE chave = ?")
    .bind(CHAVE_ESCALA_PRINCIPAL)
    .run();
  ctx.waitUntil(
    registrarAuditoria(env.DB, sessao.usuario.username, "apagar_dados", "Dados da nuvem apagados"),
  );
  return respostaJson({ ok: true, versao: 0 });
}

/* =========================================================
   ROTEADOR PRINCIPAL DO WORKER
   ========================================================= */

export async function processarRequisicaoApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const metodo = request.method.toUpperCase();

  if (!env || !env.DB) {
    return respostaJson({ erro: "Banco de dados não configurado neste ambiente." }, 503);
  }

  // Proteção anti-CSRF em todas as mutações
  if (["POST", "PUT", "PATCH", "DELETE"].includes(metodo)) {
    if (!verificarOrigemSameOrigin(request)) {
      return respostaJson({ erro: "Origem da requisição não autorizada." }, 403);
    }
  }

  // Rotas públicas de autenticação
  if (path === "/api/auth/me" && metodo === "GET") {
    return handleAuthMe(request, env, ctx);
  }
  if (path === "/api/auth/setup" && metodo === "POST") {
    return handleAuthSetup(request, env, ctx);
  }
  if (path === "/api/auth/login" && metodo === "POST") {
    return handleAuthLogin(request, env, ctx);
  }
  if (path === "/api/auth/logout" && metodo === "POST") {
    return handleAuthLogout(request, env, ctx);
  }

  // Daqui em diante: exige sessão válida e usuário ativo
  const sessao = await obterSessaoAtual(request, env.DB);
  if (!sessao) {
    return respostaJson({ erro: "Sessão expirada ou não autenticada. Faça login novamente." }, 401);
  }

  if (path === "/api/auth/trocar-senha" && metodo === "POST") {
    return handleAuthTrocarSenha(request, env, ctx, sessao);
  }

  if (sessao.usuario.trocarSenhaObrigatorio) {
    return respostaJson(
      {
        erro: "É necessário definir uma nova senha pessoal antes de acessar o sistema.",
        trocarSenhaObrigatorio: true,
      },
      403,
    );
  }

  // Rotas de dados da escala
  if (path === "/api/dados" && metodo === "GET") {
    return handleObterDados(env);
  }
  if (path === "/api/dados" && metodo === "PUT") {
    return handleSalvarDados(request, env, ctx, sessao);
  }
  if (path === "/api/dados" && metodo === "DELETE") {
    if (sessao.usuario.papel !== "admin") {
      return respostaJson(
        { erro: "Apenas administradores podem apagar todos os dados da nuvem." },
        403,
      );
    }
    return handleApagarDados(env, ctx, sessao);
  }

  // Rotas de gestão de usuários (exclusivo Admin)
  if (path === "/api/usuarios" || path.startsWith("/api/usuarios/")) {
    if (sessao.usuario.papel !== "admin") {
      return respostaJson({ erro: "Acesso restrito a administradores." }, 403);
    }
    if (path === "/api/usuarios" && metodo === "GET") {
      return handleListarUsuarios(env);
    }
    if (path === "/api/usuarios" && metodo === "POST") {
      return handleCriarUsuario(request, env, ctx, sessao);
    }
    const matchId = /^\/api\/usuarios\/([a-z0-9_-]+)$/i.exec(path);
    if (matchId) {
      const alvoId = matchId[1];
      if (metodo === "PATCH") {
        return handleAtualizarUsuario(request, env, ctx, sessao, alvoId);
      }
      if (metodo === "DELETE") {
        return handleExcluirUsuario(env, ctx, sessao, alvoId);
      }
    }
  }

  return respostaJson({ erro: "Endpoint não encontrado." }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await processarRequisicaoApi(request, env, ctx);
      } catch (erro) {
        if (erro && typeof erro === "object" && typeof erro.status === "number") {
          return respostaJson({ erro: erro.erro || "Requisição inválida." }, erro.status);
        }
        console.error(
          JSON.stringify({
            message: "api_unhandled_error",
            path: url.pathname,
            error: erro instanceof Error ? erro.message : "Erro interno",
          }),
        );
        return respostaJson({ erro: "Erro interno no servidor." }, 500);
      }
    }

    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
