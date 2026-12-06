import { useDeferredValue, useMemo, useState } from 'react';
import type { Resultado as Res } from '../lib/useConsulta';
import { baixar, gerarCsv, gerarPlanilha, gerarZip, nomeZip } from '../lib/exportar';
import { dataBr, moeda, numero } from '../lib/formatar';
import { mascarar, mascararDoc } from '../lib/cnpj';
import type { Nota } from '../lib/tipos';

type Aba = 'todas' | 'emitida' | 'recebida' | 'canceladas';

const ABAS: Array<[Aba, string]> = [
  ['todas', 'Todas'],
  ['emitida', 'Emitidas'],
  ['recebida', 'Recebidas'],
  ['canceladas', 'Canceladas'],
];

function filtrar(notas: Nota[], aba: Aba, busca: string, de: string, ate: string): Nota[] {
  const b = busca.trim().toLowerCase();
  const bDig = b.replace(/\D/g, '');
  return notas.filter((n) => {
    const r = n.resumo;
    if (aba === 'canceladas' ? r.situacao === 'autorizada' : aba !== 'todas' && r.papel !== aba) return false;
    const m = (r.competencia || r.emissao || '').slice(0, 7);
    if (de && m < de) return false;
    if (ate && m > ate) return false;
    if (!b) return true;
    const texto = `${r.numero} ${r.tomador_nome} ${r.prestador_nome} ${r.descricao} ${r.servico}`.toLowerCase();
    if (texto.includes(b)) return true;
    return !!bDig && `${r.tomador_doc} ${r.prestador_doc} ${n.chave}`.includes(bDig);
  });
}

export function Resultado({ res, rodando }: { res: Res; rodando: boolean }) {
  const [aba, setAba] = useState<Aba>('todas');
  const [busca, setBusca] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [limite, setLimite] = useState(100);
  const [gerando, setGerando] = useState<string | null>(null);
  const [baixou, setBaixou] = useState(false);
  const buscaAdiada = useDeferredValue(busca);

  const filtradas = useMemo(() => filtrar(res.notas, aba, buscaAdiada, de, ate), [res.notas, aba, buscaAdiada, de, ate]);
  const contagem = useMemo(() => {
    const c = { todas: res.notas.length, emitida: 0, recebida: 0, canceladas: 0 };
    for (const n of res.notas) {
      if (n.resumo.situacao !== 'autorizada') c.canceladas++;
      if (n.resumo.papel === 'emitida') c.emitida++;
      if (n.resumo.papel === 'recebida') c.recebida++;
    }
    return c;
  }, [res.notas]);
  const totais = useMemo(() => {
    let valor = 0, iss = 0, retido = 0;
    for (const n of filtradas) {
      if (n.resumo.situacao !== 'autorizada') continue;
      valor += n.resumo.valor_servico ?? 0;
      iss += n.resumo.valor_iss ?? 0;
      retido += n.resumo.total_retido ?? 0;
    }
    return { valor, iss, retido };
  }, [filtradas]);
  const meses = useMemo(() => [...new Set(res.notas.map((n) => (n.resumo.competencia || n.resumo.emissao || '').slice(0, 7)).filter(Boolean))].sort(), [res.notas]);
  const filtrado = filtradas.length !== res.notas.length;
  const ultimoNsu = Math.max(res.nsuInicial, ...res.notas.map((n) => n.nsu ?? 0), ...res.eventos.map((e) => e.nsu ?? 0));

  async function exportar(tipo: 'zip' | 'xlsx' | 'csv') {
    setGerando(tipo);
    try {
      if (tipo === 'zip') {
        const chaves = new Set(filtradas.map((n) => n.chave));
        const eventos = filtrado ? res.eventos.filter((e) => e.chave && chaves.has(e.chave)) : res.eventos;
        baixar(await gerarZip(filtradas, eventos, { cnpj: res.cnpj, nome: res.nome, ambiente: res.ambiente, nsuInicial: res.nsuInicial, ultimoNsu }), nomeZip(res.cnpj));
      } else if (tipo === 'xlsx') {
        baixar(await gerarPlanilha(filtradas), `notas_${res.cnpj}.xlsx`);
      } else {
        baixar(gerarCsv(filtradas), `notas_${res.cnpj}.csv`);
      }
      setBaixou(true);
    } finally {
      setGerando(null);
    }
  }

  return (
    <section className="resultado" id="resultado" aria-labelledby="titulo-resultado">
      <div className="wrap">
        <header className="resultado-topo">
          <div>
            <p className="sobretitulo">{res.nome || 'Notas da empresa'} · <span className="mono">{mascarar(res.cnpj)}</span></p>
            <h2 id="titulo-resultado">{numero(res.notas.length)} {res.notas.length === 1 ? 'nota encontrada' : 'notas encontradas'}</h2>
          </div>
          <div className="exportar">
            <button type="button" className="btn btn-primario" disabled={!filtradas.length || !!gerando || rodando} onClick={() => void exportar('zip')}>
              {gerando === 'zip' ? 'Montando o ZIP…' : `Baixar ZIP com XML e PDF${filtrado ? ` (${numero(filtradas.length)})` : ''}`}
            </button>
            <button type="button" className="btn btn-secundario" disabled={!filtradas.length || !!gerando} onClick={() => void exportar('xlsx')}>
              {gerando === 'xlsx' ? 'Gerando…' : 'Baixar planilha Excel'}
            </button>
            <button type="button" className="btn btn-texto" disabled={!filtradas.length || !!gerando} onClick={() => void exportar('csv')}>CSV</button>
          </div>
        </header>

        <dl className="totais">
          <div><dt>Valor dos serviços</dt><dd>{moeda(totais.valor)}</dd></div>
          <div><dt>ISS</dt><dd>{moeda(totais.iss)}</dd></div>
          <div><dt>Retenções</dt><dd>{moeda(totais.retido)}</dd></div>
          <div><dt>Canceladas ou substituídas</dt><dd>{numero(contagem.canceladas)}</dd></div>
        </dl>

        <div className="filtros">
          <div className="abas" role="tablist">
            {ABAS.map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={aba === k} className={aba === k ? 'ativa' : ''} onClick={() => { setAba(k); setLimite(100); }}>
                {t} <span className="aba-n">{numero(contagem[k])}</span>
              </button>
            ))}
          </div>
          <div className="filtros-campos">
            <input type="search" placeholder="Buscar cliente, número, CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar nas notas" />
            {meses.length > 1 && (
              <>
                <select value={de} onChange={(e) => setDe(e.target.value)} aria-label="Competência a partir de">
                  <option value="">De</option>
                  {meses.map((m) => <option key={m} value={m}>{m.slice(5)}/{m.slice(0, 4)}</option>)}
                </select>
                <select value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Competência até">
                  <option value="">Até</option>
                  {meses.map((m) => <option key={m} value={m}>{m.slice(5)}/{m.slice(0, 4)}</option>)}
                </select>
              </>
            )}
          </div>
        </div>

        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr><th>Número</th><th>Emissão</th><th>Tipo</th><th>Cliente ou prestador</th><th className="num">Valor</th><th className="num">ISS</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {filtradas.slice(0, limite).map((n) => {
                const r = n.resumo;
                const outro = r.papel === 'emitida' ? [r.tomador_nome, r.tomador_doc] : [r.prestador_nome, r.prestador_doc];
                return (
                  <tr key={n.chave} className={r.situacao !== 'autorizada' ? 'riscada' : ''}>
                    <td className="mono">{r.numero}</td>
                    <td>{dataBr(r.emissao)}</td>
                    <td><span className={`tag tag-${r.papel}`}>{r.papel === 'emitida' ? 'Emitida' : r.papel === 'recebida' ? 'Recebida' : r.papel === 'intermediada' ? 'Intermediada' : 'Outra'}</span></td>
                    <td><span className="cel-nome">{outro[0] || '—'}</span><span className="quieto mono">{mascararDoc(outro[1])}</span></td>
                    <td className="num">{moeda(r.valor_servico)}</td>
                    <td className="num">{r.valor_iss ? moeda(r.valor_iss) : '—'}{r.iss_retido && <span className="quieto"> retido</span>}</td>
                    <td>
                      {r.situacao === 'autorizada' ? 'Autorizada' : r.situacao === 'cancelada' ? 'Cancelada' : 'Substituída'}
                      <a className="consulta-publica" href={`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${n.chave}`} target="_blank" rel="noreferrer noopener" aria-label={`Consulta pública da nota ${r.numero}`}>↗</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtradas.length && <p className="vazio">{res.notas.length ? 'Nenhuma nota com esses filtros.' : rodando ? 'As notas aparecem aqui assim que chegam.' : 'O Ambiente Nacional não devolveu notas para este CNPJ a partir deste NSU.'}</p>}
        </div>
        {filtradas.length > limite && (
          <button type="button" className="btn btn-texto mais" onClick={() => setLimite((l) => l + 300)}>Mostrar mais {numero(Math.min(300, filtradas.length - limite))} notas</button>
        )}

        {baixou && (
          <aside className="obrigado" aria-label="Doação">
            <div>
              <h3>Economizou um tempo? Um Pix ajuda a manter o site no ar.</h3>
              <p className="quieto">O site é gratuito e sem anúncios. O servidor e o domínio são pagos por quem mantém o projeto.</p>
            </div>
            <a className="btn btn-primario" href="#doacao">Fazer uma doação via Pix</a>
          </aside>
        )}
      </div>
    </section>
  );
}
