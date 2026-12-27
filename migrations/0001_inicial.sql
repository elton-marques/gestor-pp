-- Migração inicial do Escala Builder (Cloudflare D1 / SQLite)
-- Zero dados sensíveis em texto aberto: senhas com PBKDF2-SHA256 + salt aleatório,
-- sessões armazenadas apenas como hash SHA-256 e rate-limit de login no banco.

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  nome_exibicao TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('admin', 'gestor')),
  senha_hash TEXT NOT NULL,
  senha_salt TEXT NOT NULL,
  senha_iteracoes INTEGER NOT NULL DEFAULT 100000,
  trocar_senha_obrigatorio INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  ultimo_acesso TEXT NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessoes_usuario_id ON sessoes(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sessoes_expira_em ON sessoes(expira_em);

CREATE TABLE IF NOT EXISTS estado_escala (
  chave TEXT PRIMARY KEY,
  versao INTEGER NOT NULL DEFAULT 0,
  dados_json TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  atualizado_por TEXT
);

CREATE TABLE IF NOT EXISTS tentativas_login (
  chave TEXT PRIMARY KEY,
  tentativas INTEGER NOT NULL DEFAULT 0,
  janela_inicio INTEGER NOT NULL,
  bloqueado_ate INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL,
  acao TEXT NOT NULL,
  detalhe TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auditoria_criado_em ON auditoria(criado_em);
