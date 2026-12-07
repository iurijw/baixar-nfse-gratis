import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { ATUALIZADO, FATOS, PASSOS, PERGUNTAS, RESUMO, SITE } from './src/conteudo';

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

## Perguntas frequentes

- [Respostas completas](${SITE}llms-full.txt)
${PERGUNTAS.map(([p]) => `- ${p}`).join('\n')}
`;
  const llmsFull = `${llms}
## Respostas

${PERGUNTAS.map(([p, r]) => `### ${p}\n\n${r}`).join('\n\n')}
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
    },
  };
}

export default defineConfig({
  plugins: [react(), conteudoEstatico()],
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  build: { target: 'es2022', sourcemap: false },
});
