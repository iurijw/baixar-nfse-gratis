# Baixar NFS-e Grátis

Site gratuito e de código aberto para **baixar em lote as NFS-e do Ambiente Nacional** (ADN) com o certificado A1:
notas emitidas e recebidas do próprio CNPJ ou de clientes (como procurador), com XML, PDF (DANFSe) e planilha.

## Como funciona

1. O navegador abre o `.pfx` (node-forge) para conferir a senha e mostrar titular e validade.
2. Na consulta, o certificado vai para a API, que fala com o ADN por TLS mútuo
   (`GET /contribuintes/DFe/{NSU}?lote=true&cnpjConsulta=...`, 50 documentos por página) e devolve as notas aos poucos
   num stream NDJSON, já com o resumo de cada nota.
   Na consulta por período (`de`/`ate`, data de emissão), o ADN não informa o NSU de uma data, então a API acha o
   NSU de início com busca exponencial + binária sobre a data de geração dos documentos (`api/src/baixar/periodo.py`,
   ~2 × log2(documentos) sondagens) e para uma semana depois do fim do período.
3. O ZIP, a planilha Excel e o CSV são montados no próprio navegador. O DANFSe (PDF, modelo da NT 008) também é
   gerado ali, em Web Workers (`web/src/lib/danfse/`), com Helvetica (métricas da Arial) e um gerador de PDF próprio;
   os dados fixos dele saem de `web/scripts/danfse_dados.py`.

O navegador não consegue abrir uma conexão com certificado de cliente sozinho, por isso a API existe.

## O que fica guardado

- **No servidor: nada.** Sem banco, sem volume, sem log com CNPJ. O certificado só existe na memória durante a
  requisição (a conexão TLS usa um PEM temporário em `/dev/shm`, apagado ao fim).
- **No navegador** (`localStorage`): empresas consultadas e o último NSU de cada uma, para continuar de onde parou.
  Dá para exportar, importar e apagar tudo pela página.

Quer zero confiança? Rode na sua máquina:

```sh
docker run -p 8080:8080 ghcr.io/iurijw/baixar-nfse-gratis
```

## Estrutura

```
api/   Python 3.13, FastAPI. baixar/adn.py (cliente ADN), baixar/app.py (rotas), baixar/nfse/ (leitura do XML,
       vindos do projeto Emissor em Planilha)
web/   React 19 + Vite. lib/ (certificado, consulta, exportações, DANFSe, memória local), components/
```

## Rodar para desenvolver

```sh
cd api && uv sync && uv run pytest -q && uv run baixar-nfse-gratis   # API em :8080
cd web && npm ci && npm run dev                                       # site em :5173, /api vai para :8080
```

`?ambiente=homologacao` na URL mostra a opção de usar a produção restrita.

Variáveis da API: `TURNSTILE_SECRET` e `TURNSTILE_SITEKEY` (opcional, anti-robô do Cloudflare), `BAIXAR_MAX_CONSULTAS`,
`BAIXAR_COMMIT`. Ver `api/src/baixar/config.py`.

## Publicação

Imagens de compartilhamento e ícones: `cd web && node scripts/imagens.cjs` (precisa do Playwright). SEO: título, descrição, Open Graph e dados estruturados no `web/index.html`; `robots.txt` e `sitemap.xml` em `web/public/`.

`fly.toml` e `Dockerfile` na raiz. O GitHub Actions roda os testes, publica a imagem em `ghcr.io` e, se existir o
segredo `FLY_API_TOKEN` (`fly tokens create deploy -a baixar-nfse-gratis`), publica no Fly.io.

## Licença

AGPL-3.0. Os componentes `Counter` e `DotGrid` em `web/src/vendor/reactbits/` vêm do React Bits (MIT + Commons Clause),
ver a licença na pasta.
