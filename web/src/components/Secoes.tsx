import { useState } from 'react';
import { PIX, REPOSITORIO } from '../config';
import { Check } from '../App';
import * as mem from '../lib/armazenamento';
import { baixar } from '../lib/exportar';

export function Paginas() {
  return (
    <>
      <ComoFunciona />
      <Arquivos />
      <Seguranca />
      <Perguntas />
      <Doacao />
    </>
  );
}

function ComoFunciona() {
  return (
    <section className="secao" id="como-funciona" aria-labelledby="t-como">
      <div className="wrap">
        <p className="sobretitulo">Como funciona</p>
        <h2 id="t-como">Três passos até o ZIP com as notas</h2>
        <div className="fluxo">
          <svg className="fluxo-desenho" viewBox="0 0 960 150" role="img" aria-label="Seu navegador envia o certificado ao servidor, que consulta o Ambiente Nacional e devolve as notas">
            <defs>
              <linearGradient id="g-linha" x1="0" x2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".15" /><stop offset=".5" stopColor="currentColor" stopOpacity=".5" /><stop offset="1" stopColor="currentColor" stopOpacity=".15" /></linearGradient>
            </defs>
            <path id="linha-a" d="M200 75 H 380" stroke="url(#g-linha)" strokeWidth="2" fill="none" />
            <path id="linha-b" d="M580 75 H 760" stroke="url(#g-linha)" strokeWidth="2" fill="none" />
            <circle r="4" className="pulso-linha"><animateMotion dur="2.6s" repeatCount="indefinite" path="M200 75 H 380" /></circle>
            <circle r="4" className="pulso-linha"><animateMotion dur="2.6s" begin="1.3s" repeatCount="indefinite" path="M580 75 H 760" /></circle>
            <circle r="4" className="pulso-volta"><animateMotion dur="2.6s" begin=".6s" repeatCount="indefinite" path="M760 75 H 580" /></circle>
            <circle r="4" className="pulso-volta"><animateMotion dur="2.6s" begin="1.9s" repeatCount="indefinite" path="M380 75 H 200" /></circle>
            <g className="no"><rect x="20" y="25" width="180" height="100" rx="14" /><text x="110" y="70">Seu navegador</text><text x="110" y="92" className="no-sub">lê o certificado</text></g>
            <g className="no no-destaque"><rect x="380" y="25" width="200" height="100" rx="14" /><text x="480" y="70">Nosso servidor</text><text x="480" y="92" className="no-sub">só na memória</text></g>
            <g className="no"><rect x="760" y="25" width="180" height="100" rx="14" /><text x="850" y="70">Ambiente Nacional</text><text x="850" y="92" className="no-sub">ADN · gov.br</text></g>
          </svg>
        </div>
        <ol className="tres">
          <li>
            <span className="tres-n">1</span>
            <h3>Escolha o certificado A1</h3>
            <p>O arquivo .pfx é aberto no seu navegador para conferir a senha e mostrar de quem é e até quando vale.</p>
          </li>
          <li>
            <span className="tres-n">2</span>
            <h3>Diga de qual CNPJ são as notas</h3>
            <p>Do próprio certificado ou de um cliente, se você for o procurador dele. O site lembra das empresas que você já consultou.</p>
          </li>
          <li>
            <span className="tres-n">3</span>
            <h3>Baixe XML, PDF e planilha</h3>
            <p>As notas chegam aos poucos, 50 por página do Ambiente Nacional. No fim, um clique monta o ZIP e a planilha aqui mesmo.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}

function Arquivos() {
  return (
    <section className="secao secao-superficie" id="arquivos" aria-labelledby="t-arquivos">
      <div className="wrap duas">
        <div>
          <p className="sobretitulo">O que vem no ZIP</p>
          <h2 id="t-arquivos">Pastas por mês, PDF ao lado do XML e uma planilha com tudo</h2>
          <p className="lead">As emitidas e as recebidas ficam separadas. Notas canceladas saem com a marca d'água no PDF e o XML do cancelamento vai junto.</p>
          <ul className="lista-check">
            <li><Check /> DANFSe no modelo da NT 008, gerado a partir do XML oficial</li>
            <li><Check /> Planilha com 32 colunas: valores, ISS, retenções, IBS e CBS</li>
            <li><Check /> Aba de resumo por mês de competência</li>
            <li><Check /> Arquivo consulta.json para continuar de onde parou</li>
          </ul>
        </div>
        <div className="arvore" aria-label="Exemplo do conteúdo do ZIP">
          <div className="arvore-topo"><span className="ponto" /><span className="ponto" /><span className="ponto" /><span className="mono">nfse_11444777000161_2026-12-06.zip</span></div>
          <ul className="mono">
            <li className="pasta">emitidas/</li>
            <li className="pasta n2">2026-11/</li>
            <li className="n3"><span className="ext ext-pdf">PDF</span>NFSe_412_11222333000181.pdf</li>
            <li className="n3"><span className="ext ext-xml">XML</span>NFSe_412_11222333000181.xml</li>
            <li className="n3"><span className="ext ext-pdf">PDF</span>NFSe_413_45987654000102.pdf</li>
            <li className="n3"><span className="ext ext-xml">XML</span>NFSe_413_45987654000102.xml</li>
            <li className="pasta">recebidas/</li>
            <li className="pasta n2">2026-11/</li>
            <li className="n3"><span className="ext ext-pdf">PDF</span>NFSe_88_33014556000196.pdf</li>
            <li className="pasta">eventos/</li>
            <li className="n2"><span className="ext ext-xml">XML</span>CANCELAMENTO_4205407….xml</li>
            <li><span className="ext ext-xls">XLS</span>planilha_11444777000161.xlsx</li>
            <li><span className="ext ext-json">JSON</span>consulta.json</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function Seguranca() {
  return (
    <section className="secao secao-escura" id="seguranca" aria-labelledby="t-seg">
      <div className="wrap duas">
        <div>
          <p className="sobretitulo">Segurança</p>
          <h2 id="t-seg">Seu certificado fica na memória só durante a consulta</h2>
          <p className="lead">
            O Ambiente Nacional exige que a consulta seja feita com o certificado, numa conexão que o navegador não consegue abrir sozinho. Por isso o arquivo passa pelo nosso servidor, que o usa e descarta ao terminar.
          </p>
          <a className="btn btn-claro" href={REPOSITORIO} target="_blank" rel="noreferrer noopener">Ler o código no GitHub</a>
        </div>
        <ul className="garantias">
          <li><strong>Nada em disco.</strong> Sem banco de dados e sem arquivos: certificado, senha e notas existem só durante a requisição.</li>
          <li><strong>Sem registro do que você consulta.</strong> O servidor anota só quantas páginas e quanto tempo, sem CNPJ.</li>
          <li><strong>Código aberto.</strong> O rodapé mostra o commit publicado, para você conferir o que está rodando.</li>
          <li><strong>Prefere não enviar a ninguém?</strong> Rode no seu computador: <code>docker run -p 8080:8080 ghcr.io/iurijw/baixar-nfse-gratis</code></li>
          <li><strong>O que fica no seu navegador:</strong> empresas consultadas e o último NSU de cada uma. <BotoesMemoria /></li>
        </ul>
      </div>
    </section>
  );
}

function BotoesMemoria() {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="memoria">
      <button type="button" className="link" onClick={() => baixar(new Blob([mem.exportarHistorico()], { type: 'application/json' }), 'baixar-nfse-gratis-historico.json')}>Exportar</button>
      {' · '}
      <label className="link">
        Importar
        <input type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const n = mem.importar(await f.text());
            setMsg(`${n} ${n === 1 ? 'empresa importada' : 'empresas importadas'}.`);
          } catch {
            setMsg('Arquivo não reconhecido.');
          }
        }} />
      </label>
      {' · '}
      <button type="button" className="link" onClick={() => { mem.esquecer(); setMsg('Tudo apagado deste navegador.'); }}>Esquecer tudo</button>
      {msg && <span className="memoria-msg"> {msg}</span>}
    </span>
  );
}

const PERGUNTAS: Array<[string, React.ReactNode]> = [
  ['Quais notas aparecem?', 'Todas as NFS-e do padrão nacional em que o CNPJ aparece: as que a empresa emitiu, as que recebeu como tomadora e as intermediadas, com os eventos de cancelamento e substituição. Notas de prefeituras que ainda usam sistema próprio e não enviam ao Ambiente Nacional não aparecem.'],
  ['Sou contador. Posso baixar as notas dos meus clientes?', 'Sim, com o seu certificado, se cada cliente tiver cadastrado uma procuração para você no Emissor Nacional ou no e-CAC. Dá para colar a lista de CNPJs (até 30) e buscar todos de uma vez: o ZIP sai com uma pasta por empresa e a planilha com a coluna da empresa. Sem procuração, o Ambiente Nacional recusa aquele CNPJ com o código E2245, o site mostra como resolver e segue para os outros.'],
  ['O que é NSU e preciso saber o meu?', 'NSU é o número de ordem de cada documento na distribuição do Ambiente Nacional. Você não precisa saber: o site guarda neste navegador o último NSU de cada empresa e, na próxima vez, oferece buscar só as notas novas. O ZIP também leva um consulta.json que, arrastado para o site, retoma de onde parou.'],
  ['Funciona com certificado A3 (token ou cartão)?', 'Não. O A3 não sai do token, e o site precisa do arquivo .pfx ou .p12 do A1.'],
  ['Quantas notas dá para baixar?', 'Até 10.000 documentos por empresa a cada consulta (200 páginas de 50). Se houver mais, o botão "Buscar as próximas" continua do ponto em que parou.'],
  ['Por que demora alguns minutos?', 'O Ambiente Nacional entrega 50 documentos por vez, e o site espera um segundo entre uma página e outra para não sobrecarregar o serviço público e não ter o acesso bloqueado.'],
  ['É de graça mesmo?', 'Sim, sem cadastro, sem limite de uso e sem anúncios. Quem quiser ajudar a pagar o servidor pode fazer uma doação via Pix.'],
];

function Perguntas() {
  return (
    <section className="secao" id="perguntas" aria-labelledby="t-perg">
      <div className="wrap duas duas-perguntas">
        <div>
          <p className="sobretitulo">Perguntas</p>
          <h2 id="t-perg">Perguntas sobre o download das notas</h2>
        </div>
        <div className="perguntas">
          {PERGUNTAS.map(([p, r]) => (
            <details key={p}>
              <summary>{p}</summary>
              <p>{r}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Doacao() {
  const [copiado, setCopiado] = useState(false);
  const tem = !!PIX.copiaECola || !!PIX.chave;
  return (
    <section className="secao secao-doacao" id="doacao" aria-labelledby="t-doacao">
      <div className="wrap doacao">
        <div>
          <p className="sobretitulo">Doação via Pix</p>
          <h2 id="t-doacao">O site é grátis. Um Pix de qualquer valor paga o servidor</h2>
          <p className="lead">Não há anúncios nem plano pago. As doações cobrem o servidor que conversa com o Ambiente Nacional e o domínio.</p>
          {tem ? (
            <div className="pix-acoes">
              <button type="button" className="btn btn-primario" onClick={() => { void navigator.clipboard.writeText(PIX.copiaECola || PIX.chave); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }}>
                {copiado ? 'Código copiado' : 'Copiar código Pix'}
              </button>
              {PIX.chave && <span className="quieto">Chave: <span className="mono">{PIX.chave}</span></span>}
            </div>
          ) : (
            <p className="quieto">A chave Pix para doações é publicada aqui em breve.</p>
          )}
        </div>
        {tem && PIX.qrCode && (
          <div className="pix-qr">
            <img src={PIX.qrCode} alt="QR Code do Pix para doação" width="220" height="220" />
          </div>
        )}
      </div>
    </section>
  );
}
