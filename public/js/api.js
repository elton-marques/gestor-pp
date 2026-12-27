/**
 * Cliente HTTP same-origin (/api/*) para autenticação e sincronização com Cloudflare D1.
 * Zero chaves, zero tokens em localStorage: sessões usam cookie HttpOnly SameSite=Strict.
 */

async function requisitarApi(caminho, { metodo = "GET", corpo = null } = {}) {
  const opcoes = {
    method: metodo,
    credentials: "same-origin",
    cache: "no-store",
    headers: {},
  };

  if (corpo !== null) {
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }

  let resposta;
  try {
    resposta = await fetch(caminho, opcoes);
  } catch {
    return {
      ok: false,
      status: 0,
      offline: true,
      erro: "Sem conexão com o servidor no momento.",
      dados: null,
    };
  }

  let payload = null;
  try {
    payload = await resposta.json();
  } catch {
    payload = null;
  }

  if (!resposta.ok) {
    return {
      ok: false,
      status: resposta.status,
      offline: false,
      erro: (payload && payload.erro) || `Erro HTTP ${resposta.status}.`,
      dados: payload,
    };
  }

  return {
    ok: true,
    status: resposta.status,
    offline: false,
    erro: null,
    dados: payload,
  };
}

export function obterSessaoApi() {
  return requisitarApi("/api/auth/me");
}

export function criarAdminInicialApi({ username, nomeExibicao, senha, codigoSetup }) {
  return requisitarApi("/api/auth/setup", {
    metodo: "POST",
    corpo: { username, nomeExibicao, senha, codigoSetup },
  });
}

export function fazerLoginApi({ username, senha }) {
  return requisitarApi("/api/auth/login", {
    metodo: "POST",
    corpo: { username, senha },
  });
}

export function fazerLogoutApi() {
  return requisitarApi("/api/auth/logout", {
    metodo: "POST",
    corpo: {},
  });
}

export function trocarMinhaSenhaApi({ senhaAtual, novaSenha }) {
  return requisitarApi("/api/auth/trocar-senha", {
    metodo: "POST",
    corpo: { senhaAtual, novaSenha },
  });
}

export function carregarDadosNuvemApi() {
  return requisitarApi("/api/dados");
}

export function salvarDadosNuvemApi({ dados, versaoBase, forcarSobrescrita = false }) {
  return requisitarApi("/api/dados", {
    metodo: "PUT",
    corpo: { dados, versaoBase, forcarSobrescrita },
  });
}

export function apagarDadosNuvemApi() {
  return requisitarApi("/api/dados", {
    metodo: "DELETE",
    corpo: {},
  });
}

export function listarUsuariosApi() {
  return requisitarApi("/api/usuarios");
}

export function criarUsuarioApi({ username, nomeExibicao, papel, senhaTemporaria }) {
  return requisitarApi("/api/usuarios", {
    metodo: "POST",
    corpo: { username, nomeExibicao, papel, senhaTemporaria },
  });
}

export function atualizarUsuarioApi(id, payload) {
  return requisitarApi(`/api/usuarios/${encodeURIComponent(id)}`, {
    metodo: "PATCH",
    corpo: payload,
  });
}

export function excluirUsuarioApi(id) {
  return requisitarApi(`/api/usuarios/${encodeURIComponent(id)}`, {
    metodo: "DELETE",
    corpo: {},
  });
}
