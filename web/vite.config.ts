import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ATUALIZADO, FATOS, PASSOS, PERGUNTAS, RESUMO, SITE } from './src/conteudo';
import { GUIAS, GUIAS_ATUALIZADO, type Guia } from './src/guias';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * GEO/SEO: o mesmo conteúdo da página em HTML estático (lido por buscadores e assistentes de IA sem JavaScript),
 * o JSON-LD (WebApplication, FAQPage, HowTo) e os arquivos /llms.txt e /llms-full.txt, tudo a partir de src/conteudo.ts.
 */
function conteudoEstatico(): Plugin {
  const estatico = `<main class="estatico">
        <h1>Download de NFS-e em lote para empresas e contadores, grátis</h1>
        <p><strong>Em resumo:</strong> ${esc(RESUMO)}</p>
        <h2>Como baixar NFS-e em lote</h2>
        <ol>
${PASSOS.map(([t, d]) => `          <li><strong>${esc(t)}.</strong> ${esc(d)}</li>`).join('\n')}
        </ol>
        <h2>Ficha técnica</h2>
        <dl>
${FATOS.map(([t, d]) => `          <dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('\n')}
        </dl>
        <h2>Guias</h2>
        <ul>
${GUIAS.map((g) => `          <li><a href="/${g.slug}">${esc(g.h1)}</a></li>`).join('\n')}
        </ul>
        <h2>Perguntas frequentes</h2>
${PERGUNTAS.map(([p, r]) => `        <h3>${esc(p)}</h3>\n        <p>${esc(r)}</p>`).join('\n')}
        <p>Atualizado em <time datetime="${ATUALIZADO}">${ATUALIZADO.split('-').reverse().join('/')}</time>.</p>
        <noscript><p><strong>Ative o JavaScript para usar a ferramenta.</strong></p></noscript>
      </main>`;

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}#site`, url: SITE, name: 'Baixar NFS-e Grátis', inLanguage: 'pt-BR' },
      {
        '@type': 'WebPage', '@id': `${SITE}#pagina`, url: SITE, name: 'Baixar NFS-e em lote grátis: XML, PDF e planilha',
        description: RESUMO, inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE}#site` }, about: { '@id': `${SITE}#app` },
        dateModified: ATUALIZADO, mainEntity: { '@id': `${SITE}#faq` },
      },
      {
        '@type': 'WebApplication', '@id': `${SITE}#app`, name: 'Baixar NFS-e Grátis', url: SITE,
        description: 'Ferramenta gratuita e de código aberto para baixar em lote as NFS-e do Ambiente Nacional com o certificado A1, em XML, PDF e planilha.',
        applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: 'pt-BR', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
        featureList: [
          'Download de NFS-e em lote pelo Ambiente de Dados Nacional (ADN)',
          'XML e PDF (DANFSe) de cada nota, PDF gerado no navegador',
          'Planilha Excel com valores, ISS, retenções, IBS e CBS',
          'Consulta do próprio CNPJ ou como procurador, até 30 CNPJs',
          'Consulta por período: emissão, competência ou processamento',
          'ZIP organizado por tipo, mês ou cliente',
          'Nada é salvo no servidor',
        ],
        image: `${SITE}og.jpg`, codeRepository: 'https://github.com/iurijw/baixar-nfse-gratis',
        license: 'https://www.gnu.org/licenses/agpl-3.0.html', author: { '@type': 'Person', name: 'Iuri JW' },
      },
      {
        '@type': 'HowTo', '@id': `${SITE}#como`, name: 'Como baixar NFS-e em lote com o certificado A1', inLanguage: 'pt-BR',
        description: RESUMO, totalTime: 'PT5M', estimatedCost: { '@type': 'MonetaryAmount', currency: 'BRL', value: '0' },
        tool: [{ '@type': 'HowToTool', name: 'Certificado digital A1 (.pfx ou .p12)' }],
        step: PASSOS.map(([t, d], i) => ({ '@type': 'HowToStep', position: i + 1, name: t, text: d, url: `${SITE}#ferramenta` })),
      },
      {
        '@type': 'FAQPage', '@id': `${SITE}#faq`, inLanguage: 'pt-BR',
        mainEntity: PERGUNTAS.map(([p, r]) => ({ '@type': 'Question', name: p, acceptedAnswer: { '@type': 'Answer', text: r } })),
      },
    ],
  };

  const llms = `# Baixar NFS-e Grátis

> ${RESUMO}

Site: ${SITE}
Código aberto (AGPL-3.0): https://github.com/iurijw/baixar-nfse-gratis
Atualizado em: ${ATUALIZADO}

## Como baixar NFS-e em lote

${PASSOS.map(([t, d], i) => `${i + 1}. **${t}.** ${d}`).join('\n')}

## Ficha técnica

${FATOS.map(([t, d]) => `- **${t}:** ${d}`).join('\n')}

## Guias

${GUIAS.map((g) => `- [${g.h1}](${SITE}${g.slug}): ${g.descricao}`).join('\n')}

## Perguntas frequentes

- [Respostas completas](${SITE}llms-full.txt)
${PERGUNTAS.map(([p]) => `- ${p}`).join('\n')}
`;
  const llmsFull = `${llms}
## Respostas

${PERGUNTAS.map(([p, r]) => `### ${p}\n\n${r}`).join('\n\n')}

${GUIAS.map(guiaMarkdown).join('\n\n')}
`;

  return {
    name: 'conteudo-estatico',
    transformIndexHtml(html) {
      return html
        .replace(/<main class="estatico">[\s\S]*?<\/main>/, estatico)
        .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llms });
      this.emitFile({ type: 'asset', fileName: 'llms-full.txt', source: llmsFull });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
    },
    // Depois que o index.html final (com os scripts do build) foi escrito, gera uma cópia para cada guia, com o
    // título, as metas, o HTML estático e o JSON-LD da página: dist/<slug>/index.html.
    closeBundle() {
      const dist = resolve(__dirname, 'dist');
      let base: string;
      try { base = readFileSync(resolve(dist, 'index.html'), 'utf8'); } catch { return; }
      for (const g of GUIAS) {
        mkdirSync(resolve(dist, g.slug), { recursive: true });
        writeFileSync(resolve(dist, g.slug, 'index.html'), paginaGuia(base, g));
      }
    },
  };
}

const urlGuia = (g: Guia) => `${SITE}${g.slug}`;

function sitemap() {
  const urls = [[SITE, ATUALIZADO], ...GUIAS.map((g) => [urlGuia(g), GUIAS_ATUALIZADO])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url>\n    <loc>${u}</loc>\n    <lastmod>${d}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
}

function guiaMarkdown(g: Guia) {
  return `## ${g.h1}

${urlGuia(g)}

${g.resumo}

### ${g.tituloPassos}

${g.passos.map(([t, d], i) => `${i + 1}. **${t}.** ${d}`).join('\n')}

${g.secoes.map((s) => `### ${s.titulo}\n\n${[...(s.paragrafos ?? []), ...(s.lista ?? []).map((i) => `- ${i}`)].join(s.lista ? '\n' : '\n\n')}`).join('\n\n')}

### Perguntas frequentes

${g.perguntas.map(([p, r]) => `**${p}** ${r}`).join('\n\n')}`;
}

function paginaGuia(base: string, g: Guia) {
  const url = urlGuia(g);
  const nome = g.titulo.replace(/ \| .*$/, '');
  const estatico = `<main class="estatico">
        <p><a href="/">Início</a> / ${esc(g.curto)}</p>
        <h1>${esc(g.h1)}</h1>
        <p><strong>Em resumo:</strong> ${esc(g.resumo)}</p>
        <h2>${esc(g.tituloPassos)}</h2>
        <ol>
${g.passos.map(([t, d]) => `          <li><strong>${esc(t)}.</strong> ${esc(d)}</li>`).join('\n')}
        </ol>
${g.secoes.map((s) => `        <h2>${esc(s.titulo)}</h2>\n${(s.paragrafos ?? []).map((p) => `        <p>${esc(p)}</p>`).join('\n')}${s.lista ? `\n        <ul>\n${s.lista.map((i) => `          <li>${esc(i)}</li>`).join('\n')}\n        </ul>` : ''}`).join('\n')}
        <h2>Perguntas frequentes</h2>
${g.perguntas.map(([p, r]) => `        <h3>${esc(p)}</h3>\n        <p>${esc(r)}</p>`).join('\n')}
        <h2>Veja também</h2>
        <ul>
${GUIAS.filter((o) => o !== g).map((o) => `          <li><a href="/${o.slug}">${esc(o.curto)}</a></li>`).join('\n')}
        </ul>
        <p>Atualizado em <time datetime="${GUIAS_ATUALIZADO}">${GUIAS_ATUALIZADO.split('-').reverse().join('/')}</time>.</p>
        <noscript><p><strong>Ative o JavaScript para usar a ferramenta.</strong></p></noscript>
      </main>`;
  const grafo: object[] = [
    {
      '@type': 'WebPage', '@id': `${url}#pagina`, url, name: nome, description: g.descricao, inLanguage: 'pt-BR',
      isPartOf: { '@id': `${SITE}#site` }, about: { '@id': `${SITE}#app` }, dateModified: GUIAS_ATUALIZADO,
      breadcrumb: { '@id': `${url}#trilha` }, mainEntity: { '@id': `${url}#faq` },
    },
    {
      '@type': 'BreadcrumbList', '@id': `${url}#trilha`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE },
        { '@type': 'ListItem', position: 2, name: g.curto, item: url },
      ],
    },
    {
      '@type': 'HowTo', '@id': `${url}#como`, name: g.tituloPassos, inLanguage: 'pt-BR', description: g.resumo,
      estimatedCost: { '@type': 'MonetaryAmount', currency: 'BRL', value: '0' },
      step: g.passos.map(([t, d], i) => ({ '@type': 'HowToStep', position: i + 1, name: t, text: d, url: `${url}#ferramenta` })),
    },
    {
      '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: 'pt-BR',
      mainEntity: g.perguntas.map(([p, r]) => ({ '@type': 'Question', name: p, acceptedAnswer: { '@type': 'Answer', text: r } })),
    },
  ];
  if (g.ferramenta === 'pdf') {
    grafo.push({
      '@type': 'WebApplication', '@id': `${url}#app`, name: 'Conversor de XML da NFS-e em PDF (DANFSe)', url,
      description: g.descricao, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: 'pt-BR',
      isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
    });
  }
  const ld = { '@context': 'https://schema.org', '@graph': grafo };
  const t = esc(nome);
  const d = esc(g.descricao);
  return base
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(g.titulo)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${d}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:type" content=")[^"]*/, '$1article')
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${t}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${d}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${t}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${d}`)
    .replace(/<main class="estatico">[\s\S]*?<\/main>/, estatico)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
}

export default defineConfig({
  plugins: [react(), conteudoEstatico()],
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  build: { target: 'es2022', sourcemap: false },
});
