import test from "node:test";
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "public");

function lerDimensoesPNG(buffer) {
  const assinatura = buffer.subarray(0, 8);
  const esperada = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(assinatura.equals(esperada), true, "Assinatura PNG inválida");
  return {
    largura: buffer.readUInt32BE(16),
    altura: buffer.readUInt32BE(20),
  };
}

async function listarArquivosTexto(dir) {
  const entradas = await readdir(dir, { withFileTypes: true });
  const lista = [];
  for (const e of entradas) {
    const caminho = path.join(dir, e.name);
    if (e.isDirectory()) {
      lista.push(...(await listarArquivosTexto(caminho)));
    } else if (/\.(html|js|css|json|webmanifest)$/.test(e.name)) {
      lista.push(caminho);
    }
  }
  return lista;
}

test("manifest.webmanifest e ícones PNG existem com dimensões exatas", async () => {
  const manifesto = JSON.parse(
    await readFile(path.join(publicDir, "manifest.webmanifest"), "utf8"),
  );

  assert.equal(manifesto.name, "Gestor PP");
  assert.equal(manifesto.display, "standalone");
  assert.ok(manifesto.theme_color);
  assert.ok(manifesto.background_color);
  assert.ok(Array.isArray(manifesto.icons) && manifesto.icons.length >= 3);

  for (const icone of manifesto.icons) {
    const caminho = path.join(publicDir, icone.src.replace(/^\.\//, ""));
    const buf = await readFile(caminho);
    const { largura, altura } = lerDimensoesPNG(buf);
    const [wEsperado, hEsperado] = icone.sizes.split("x").map(Number);
    assert.equal(largura, wEsperado, `Largura incorreta em ${icone.src}`);
    assert.equal(altura, hEsperado, `Altura incorreta em ${icone.src}`);
  }

  const appleBuf = await readFile(path.join(publicDir, "icons", "apple-touch-icon-180.png"));
  assert.deepEqual(lerDimensoesPNG(appleBuf), { largura: 180, altura: 180 });

  const icon64Buf = await readFile(path.join(publicDir, "icons", "icon-64.png"));
  assert.deepEqual(lerDimensoesPNG(icon64Buf), { largura: 64, altura: 64 });
});

test("Service Worker mantém precache sincronizado, sem ./index.html e com atualização controlada", async () => {
  const swCodigo = await readFile(path.join(publicDir, "sw.js"), "utf8");

  assert.match(swCodigo, /const CACHE_NAME = "gestor-pp-v[\d.]+(?:-[\w.-]+)?";/);
  assert.match(swCodigo, /ATIVAR_ATUALIZACAO/);
  assert.match(swCodigo, /normalizarRespostaNavegacao/);
  assert.match(swCodigo, /caches\.delete/);
  assert.match(swCodigo, /url\.pathname\.startsWith\("\/api\/"\)/);

  const matchLista = /const PRECACHE_ASSETS = \[([\s\S]*?)\];/.exec(swCodigo);
  assert.ok(matchLista, "PRECACHE_ASSETS deve estar definido em sw.js");

  const itens = Array.from(matchLista[1].matchAll(/"([^"]+)"/g), (m) => m[1]);
  assert.ok(itens.includes("./"), 'PRECACHE_ASSETS deve incluir "./"');
  assert.equal(
    itens.includes("./index.html"),
    false,
    'Nunca incluir "./index.html" no precache (Cloudflare HTTP 307)',
  );

  for (const item of itens) {
    const relativo = item === "./" ? "index.html" : item.replace(/^\.\//, "");
    await access(path.join(publicDir, relativo));
  }

  const blocoInstall = /addEventListener\("install"[\s\S]*?\}\);/.exec(swCodigo);
  assert.ok(blocoInstall);
  assert.equal(/skipWaiting/.test(blocoInstall[0]), false);
});

test("index.html e _headers respeitam CSP estrita e wrangler.jsonc está pronto", async () => {
  const html = await readFile(path.join(publicDir, "index.html"), "utf8");
  assert.match(html, /rel="manifest"\s+href="\.\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"\s+sizes="180x180"/);
  assert.match(html, /name="robots"\s+content="noindex/);
  assert.equal(/\sstyle="/i.test(html), false, "Não deve conter atributos style inline (CSP)");
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(html), false, "Não deve conter script inline (CSP)");
  assert.match(html, /src="\.\/js\/tema-init\.js"/);

  const headers = await readFile(path.join(publicDir, "_headers"), "utf8");
  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /X-Content-Type-Options:\s*nosniff/);
  assert.match(headers, /X-Frame-Options:\s*DENY/);
  assert.match(headers, /X-Robots-Tag:\s*noindex/);
  assert.equal(/unsafe-inline|unsafe-eval/.test(headers), false);

  const wrangler = JSON.parse(await readFile(path.join(rootDir, "wrangler.jsonc"), "utf8"));
  assert.equal(wrangler.name, "escala-builder");
  assert.equal(wrangler.main, "src/worker.js");
  assert.equal(wrangler.assets?.directory, "./public/");
  assert.deepEqual(wrangler.assets?.run_worker_first, ["/api/*"]);
  assert.ok(
    Array.isArray(wrangler.d1_databases) && wrangler.d1_databases.some((d) => d.binding === "DB"),
    "wrangler.jsonc deve configurar binding D1 DB",
  );
  assert.equal(wrangler.observability?.enabled, true);
  assert.equal(wrangler.observability?.traces?.enabled, true);
  assert.ok(
    Array.isArray(wrangler.routes) &&
      wrangler.routes.some(
        (r) => r.pattern === "gestorpp.eltonmarques.com" && r.custom_domain === true,
      ) &&
      wrangler.routes.some(
        (r) => r.pattern === "builder.eltonmarques.com" && r.custom_domain === true,
      ),
    "wrangler.jsonc deve configurar custom_domain gestorpp.eltonmarques.com e builder.eltonmarques.com",
  );
});

test("versões sincronizadas e integridade de CSP, prefixo de storage e ausência de travessões", async () => {
  const pkg = JSON.parse(await readFile(path.join(rootDir, "package.json"), "utf8"));
  const appJs = await readFile(path.join(publicDir, "js", "app.js"), "utf8");
  const configJs = await readFile(path.join(publicDir, "js", "views", "config.js"), "utf8");
  const swJs = await readFile(path.join(publicDir, "sw.js"), "utf8");

  const matchApp = /const VERSAO_APP = "([^"]+)";/.exec(appJs);
  const matchHist = /versao:\s*"([^"]+)"/.exec(configJs);
  const matchSw = /const CACHE_NAME = "gestor-pp-v([\d.]+)(?:-[\w.-]+)?";/.exec(swJs);

  assert.ok(matchApp && matchHist && matchSw);
  assert.equal(pkg.version, matchApp[1]);
  assert.equal(pkg.version, matchHist[1]);
  assert.equal(pkg.version, matchSw[1]);

  const arquivos = await listarArquivosTexto(publicDir);
  for (const arquivo of arquivos) {
    const conteudo = await readFile(arquivo, "utf8");
    assert.equal(
      conteudo.includes("—"),
      false,
      `Travessão encontrado em ${path.relative(rootDir, arquivo)}`,
    );
    assert.equal(
      /\.innerHTML\s*=/.test(conteudo),
      false,
      `Uso proibido de innerHTML em ${path.relative(rootDir, arquivo)}`,
    );
    assert.equal(
      conteudo.includes("escala-fc:"),
      false,
      `Chave de localStorage do Escala FC encontrada em ${path.relative(rootDir, arquivo)}`,
    );
    if (arquivo.endsWith(".js")) {
      assert.equal(
        /\.style\./.test(conteudo),
        false,
        `Uso proibido de .style.* (CSP) em ${path.relative(rootDir, arquivo)}`,
      );
      assert.equal(
        /createElement\(\s*["']select["']\s*\)|criarEl\(\s*["']select["']/.test(conteudo),
        false,
        `Uso de <select> nativo sem estilo em ${path.relative(rootDir, arquivo)}`,
      );
      assert.equal(
        /type:\s*["'](?:date|month)["']/.test(conteudo),
        false,
        `Uso de input date/month nativo sem estilo em ${path.relative(rootDir, arquivo)}`,
      );
    }
  }
});
