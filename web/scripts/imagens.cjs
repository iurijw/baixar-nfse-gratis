// Gera as imagens de compartilhamento e os ícones PNG em public/ (rodar de novo se o visual mudar):
//   node scripts/imagens.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const web = path.resolve(__dirname, '..');
const fonte = (p) => 'file://' + path.join(web, 'node_modules', p);
const favicon = fs.readFileSync(path.join(web, 'public/favicon.svg'), 'utf8');

const og = `<!doctype html><html><head><style>
@font-face { font-family: Geist; src: url(${fonte('@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')}); font-weight: 100 900; }
@font-face { font-family: Serif; src: url(${fonte('@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2')}); font-style: italic; }
html, body { margin: 0; width: 1200px; height: 630px; }
body { background: radial-gradient(120% 120% at 100% 0%, #0e3a63 0%, #061321 55%); color: #e4edf5; font-family: Geist; position: relative; overflow: hidden; }
.pontos { position: absolute; inset: 0; background-image: radial-gradient(#1a3048 1.6px, transparent 1.6px); background-size: 26px 26px; mask-image: radial-gradient(80% 90% at 20% 40%, #000 20%, transparent 75%); }
.caixa { position: absolute; inset: 72px 80px; display: flex; flex-direction: column; }
.marca { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 500; letter-spacing: -0.02em; }
.marca svg { width: 46px; height: 46px; } .marca b { color: #5cb8ef; font-weight: 700; }
h1 { margin: auto 0 0; font-size: 76px; line-height: 1.02; letter-spacing: -0.035em; font-weight: 650; max-width: 980px; }
h1 em { font-family: Serif; font-weight: 400; color: #7fe3d3; letter-spacing: -0.01em; }
p { margin: 24px 0 0; font-size: 27px; color: #b0c1d2; white-space: nowrap; }
.fatos { display: flex; gap: 14px; margin-top: 30px; }
.fatos span { padding: 10px 18px; border-radius: 999px; border: 1px solid #26415f; font-size: 22px; color: #e4edf5; background: rgba(11,27,45,.7); }
</style></head><body><div class="pontos"></div><div class="caixa">
<div class="marca">${favicon}<span>baixar<b>nfse</b>grátis</span></div>
<h1>Download de NFS-e em lote para empresas e contadores, <em>grátis</em></h1>
<p>XML, PDF e planilha das notas do Ambiente Nacional, com o certificado A1.</p>
<div class="fatos"><span>Próprio CNPJ ou procurador</span><span>Nada salvo no servidor</span><span>Código aberto</span></div>
</div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  // de um arquivo, para as fontes em file:// carregarem
  const tmp = path.join(require('os').tmpdir(), 'og-baixar-nfse.html');
  fs.writeFileSync(tmp, og);
  await p.goto('file://' + tmp, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(web, 'public/og.jpg'), type: 'jpeg', quality: 88 });
  for (const [nome, lado] of [['apple-touch-icon.png', 180], ['icone-192.png', 192], ['icone-512.png', 512], ['favicon-48.png', 48]]) {
    await p.setViewportSize({ width: lado, height: lado });
    // ícone cheio (sem cantos transparentes) para o iOS e o Android recortarem
    const svg = favicon.replace('rx="8"', nome === 'favicon-48.png' ? 'rx="8"' : 'rx="0"');
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${lado}" height="${lado}" `)}</body></html>`);
    await p.screenshot({ path: path.join(web, 'public', nome), omitBackground: true });
  }
  await b.close();
})();
