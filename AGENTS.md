# AGENTS.md - Gestor PP

Instruções para agentes de código que trabalharem neste repositório.

## Visão geral e stack
- **Projeto:** Gestor PP, PWA independente, não oficial e offline-first para gestão de escala diária, proficiência e disponibilidade da equipe de Prevenção de Perdas.
- **Stack:** HTML, CSS e ES Modules nativos em `public/`, zero dependências externas e sem etapa de build.
- **Testes:** `npm test` (`node --test`). Todos os testes devem passar antes de commitar ou publicar.
- **Produção:** `https://gestorpp.eltonmarques.com` (com compatibilidade em `https://builder.eltonmarques.com`, via Cloudflare Workers Static Assets e D1 em `wrangler.jsonc`).

## Regras técnicas obrigatórias
- **CSP estrita:** nunca use `<script>` inline, atributos `style=""` inline nem `innerHTML` com dados dinâmicos. Construa DOM com `document.createElement` e `textContent`. Scripts críticos de inicialização ficam em arquivos externos (ex.: `public/js/tema-init.js`).
- **Privacidade e LGPD:**
  - **Nunca** inclua nomes reais de colaboradores em código, arquivos JSON versionados, testes ou commits.
  - Todo cadastro da equipe, exceções, postos e escalas diárias deve permanecer exclusivamente no `localStorage` local com prefixo `escala-gestor-pp:*`, com exportação/importação atômica de backup JSON.
  - Não incentive o registro de CID ou diagnósticos médicos em campos de observação.
- **Textos da interface:** escreva em português do Brasil natural, **sem travessões (`—`)**. Use `"Trabalha"` para dias normais de trabalho e deixe claro no app que se trata de uma ferramenta independente e não oficial.
- **Integridade das escalas:** nunca invente ou projete semanas que não foram confirmadas oficialmente. Os 4 grupos parciais de Prevenção de Perdas (`D2`, `D3`, `HP2`, `I1`) permanecem limitados por `vigenteAte: "2027-01-03"` em `public/data/grupos.json`, e colaboradores fora da vigência aparecem na seção separada **"Escala não confirmada para esta data"**.

## Service Worker (`public/sw.js`) e precache
- **REGRA CRÍTICA (Cloudflare `HTTP 307`):** mantenha `"./"` em `PRECACHE_ASSETS` e **nunca** adicione `"./index.html"`. A Cloudflare redireciona `/index.html` para `/` com `307`, e navegadores bloqueiam respostas redirecionadas em requisições de navegação (`ERR_FAILED`). O teste em `tests/pwa.test.js` valida essa regra.
- Ao adicionar, remover ou renomear arquivos em `public/`, mantenha `PRECACHE_ASSETS` sincronizado.
- Não chame `self.skipWaiting()` diretamente no evento `install` (a atualização é controlada pelo usuário via mensagem `ATIVAR_ATUALIZACAO`).
- Ao responder navegações (`request.mode === "navigate"`), preserve `normalizarRespostaNavegacao()` para nunca retornar resposta com `redirected === true`.

## Changelog e versionamento
1. **Ajustes pequenos, correções e refinamentos visuais:**
   - **Não** altere `VERSAO_APP`, `HISTORICO_VERSOES` nem `package.json`.
   - Registre o item em `## [Em preparação]` no `CHANGELOG.md`.
   - Incremente apenas o sufixo `-rN` de `CACHE_NAME` em `public/sw.js` (ex.: `gestor-pp-v2.8.0-r1` -> `gestor-pp-v2.8.0-r2`).
2. **Nova versão oficial:**
   - Atualize a versão de forma sincronizada em:
     - `package.json` (`version`)
     - `public/js/app.js` (`VERSAO_APP`)
     - `public/js/views/config.js` (nova entrada no topo de `HISTORICO_VERSOES` com `versao`, `data` em `DD/MM/AAAA` e `itens`)
   - Mova os itens de `## [Em preparação]` para uma nova seção `## [X.Y.Z] - AAAA-MM-DD` no `CHANGELOG.md`.
   - Atualize `CACHE_NAME` em `public/sw.js` para `gestor-pp-vX.Y.Z-r1`.

## Ambiente local
- Em Windows PowerShell 5.1, encadeie comandos com `;` (não `&&`) e verifique `$LASTEXITCODE`.
