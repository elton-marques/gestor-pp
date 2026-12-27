/**
 * Primitivas criptográficas e validações de autenticação do Escala Builder.
 * Usa exclusivamente Web Crypto API nativa (Cloudflare Workers + Node.js 24).
 * Zero dependências externas, zero segredos hardcoded.
 */

export const NOME_COOKIE_SESSAO = "escala_pp_sessao";
export const PBKDF2_ITERACOES = 100000;
export const DURACAO_SESSAO_SEGUNDOS = 14 * 24 * 60 * 60; // 14 dias
export const MIN_SENHA_LENGTH = 8;
export const MAX_SENHA_LENGTH = 128;

const REGEX_USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const encoder = new TextEncoder();

export function bytesParaHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexParaBytes(hex) {
  if (typeof hex !== "string" || hex.length === 0 || hex.length % 2 !== 0) {
    return new Uint8Array(0);
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    const val = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(val)) return new Uint8Array(0);
    bytes[i] = val;
  }
  return bytes;
}

export function gerarBytesAleatoriosHex(tamanhoBytes = 32) {
  const buf = new Uint8Array(tamanhoBytes);
  crypto.getRandomValues(buf);
  return bytesParaHex(buf);
}

export function gerarUsuarioId() {
  return `usr-${crypto.randomUUID()}`;
}

export async function hashSha256Hex(texto) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(texto)));
  return bytesParaHex(new Uint8Array(digest));
}

/**
 * Comparação em tempo constante sobre digests SHA-256 (32 bytes fixos),
 * usando crypto.subtle.timingSafeEqual quando disponível (Workers) ou XOR constante (Node).
 */
export async function compararSegredosTempoConstante(valorA, valorB) {
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(valorA))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(valorB))),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(digestA, digestB);
  }
  const a = new Uint8Array(digestA);
  const b = new Uint8Array(digestB);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function derivarHashSenhaHex(senha, saltHex, iteracoes = PBKDF2_ITERACOES) {
  const saltBytes = hexParaBytes(saltHex);
  if (saltBytes.length < 8) {
    throw new Error("Salt inválido para derivação de senha.");
  }
  const chaveBase = await crypto.subtle.importKey(
    "raw",
    encoder.encode(String(senha)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations: iteracoes,
    },
    chaveBase,
    256,
  );
  return bytesParaHex(new Uint8Array(bits));
}

export async function criarCredencialSenha(senha) {
  const saltHex = gerarBytesAleatoriosHex(16);
  const hashHex = await derivarHashSenhaHex(senha, saltHex, PBKDF2_ITERACOES);
  return {
    senhaHash: hashHex,
    senhaSalt: saltHex,
    senhaIteracoes: PBKDF2_ITERACOES,
  };
}

export async function verificarCredencialSenha(senha, saltHex, hashEsperadoHex, iteracoes = PBKDF2_ITERACOES) {
  if (!senha || !saltHex || !hashEsperadoHex) return false;
  try {
    const derivado = await derivarHashSenhaHex(senha, saltHex, iteracoes);
    return await compararSegredosTempoConstante(derivado, hashEsperadoHex);
  } catch {
    return false;
  }
}

export function normalizarUsername(bruto) {
  return String(bruto || "")
    .trim()
    .toLowerCase();
}

export function validarUsername(username) {
  const norm = normalizarUsername(username);
  if (!REGEX_USERNAME.test(norm)) {
    return {
      ok: false,
      erro: "Usuário deve ter de 3 a 32 caracteres (letras minúsculas, números, ponto, traço ou sublinhado).",
    };
  }
  return { ok: true, username: norm };
}

export function validarNomeExibicao(nome) {
  const limpo = String(nome || "").trim();
  if (limpo.length < 2 || limpo.length > 60) {
    return { ok: false, erro: "Nome de exibição deve ter entre 2 e 60 caracteres." };
  }
  return { ok: true, nome: limpo };
}

export function validarSenha(senha) {
  if (typeof senha !== "string") {
    return { ok: false, erro: "Informe uma senha válida." };
  }
  if (senha.length < MIN_SENHA_LENGTH) {
    return {
      ok: false,
      erro: `A senha deve ter pelo menos ${MIN_SENHA_LENGTH} caracteres.`,
    };
  }
  if (senha.length > MAX_SENHA_LENGTH) {
    return {
      ok: false,
      erro: `A senha deve ter no máximo ${MAX_SENHA_LENGTH} caracteres.`,
    };
  }
  if (senha.trim().length < MIN_SENHA_LENGTH) {
    return {
      ok: false,
      erro: "A senha não pode consistir apenas de espaços.",
    };
  }
  return { ok: true };
}

export function extrairCookie(headerCookie, nome = NOME_COOKIE_SESSAO) {
  if (!headerCookie || typeof headerCookie !== "string") return null;
  const partes = headerCookie.split(";");
  for (const parte of partes) {
    const idx = parte.indexOf("=");
    if (idx === -1) continue;
    const chave = parte.slice(0, idx).trim();
    if (chave === nome) {
      return parte.slice(idx + 1).trim() || null;
    }
  }
  return null;
}

export function montarHeaderSetCookie(token, { seguro = true, maxAge = DURACAO_SESSAO_SEGUNDOS } = {}) {
  const atributos = [
    `${NOME_COOKIE_SESSAO}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
  ];
  if (seguro) {
    atributos.push("Secure");
  }
  return atributos.join("; ");
}

export function montarHeaderLimparCookie({ seguro = true } = {}) {
  return montarHeaderSetCookie("", { seguro, maxAge: 0 });
}
