import { useDeferredValue, useMemo, useState } from 'react';
import type { Resultado as Res } from '../lib/useConsulta';
import { baixar, gerarCsv, gerarPlanilha, gerarZip, nomeZip, type Empresas, type Progresso } from '../lib/exportar';
import { OpcoesZipPainel, lerOpcoesZip } from './OpcoesZip';
import { avisoRetencao, dataBr, moeda, numero } from '../lib/formatar';
import { mascarar, mascararDoc } from '../lib/cnpj';
import type { Nota, Resumo } from '../lib/tipos';
import { ModalDoacao, jaPediuDoacao } from './Pix';

type Aba = 'todas' | 'emitida' | 'recebida' | 'canceladas';
type CampoData = 'emissao' | 'competencia' | 'processamento';
type Coluna = 'numero' | 'emissao' | 'competencia' | 'processamento' | 'papel' | 'outro' | 'empresa' | 'valor' | 'liquido' | 'iss' | 'situacao';
type Ordem = { col: Coluna; dir: 1 | -1 };

const ABAS: Array<[Aba, string]> = [
  ['todas', 'Todas'],
  ['emitida', 'Emitidas'],
  ['recebida', 'Recebidas'],
  ['canceladas', 'Canceladas'],
];
const DATAS: Array<[CampoData, string]> = [
  ['emissao', 'Emissão'],
  ['competencia', 'Competência'],
  ['processamento', 'Processamento'],
];
const PAPEL: Record<string, string> = { emitida: 'Emitida', recebida: 'Recebida', intermediada: 'Intermediada', outra: 'Outra' };
const SITUACAO: Record<string, string> = { autorizada: 'Autorizada', cancelada: 'Cancelada', substituida: 'Substituída' };

interface Filtros {
  aba: Aba;
  busca: string;
  campoData: CampoData;
  de: string;
  ate: string;
  empresa: string;
  municipio: string;
  servico: string;
  retido: '' | 'sim' | 'nao';
  valorMin: string;
  valorMax: string;
  aviso: '' | 'sim' | 'nao';
}

const VAZIO: Filtros = { aba: 'todas', busca: '', campoData: 'emissao', de: '', ate: '', empresa: '', municipio: '', servico: '', retido: '', valorMin: '', valorMax: '', aviso: '' };

const outro = (r: Resumo) => (r.papel === 'emitida' ? [r.tomador_nome, r.tomador_doc] : [r.prestador_nome, r.prestador_doc]);
const dia = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');
const valorNum = (s: string) => (s.trim() ? Number(s.replace(/\./g, '').replace(',', '.')) : NaN);

function filtrar(notas: Nota[], f: Filtros, busca: string): Nota[] {
  const b = busca.trim().toLowerCase();
  const bDig = b.replace(/\D/g, '');
  const vMin = valorNum(f.valorMin);
  const vMax = valorNum(f.valorMax);
  return notas.filter((n) => {
    const r = n.resumo;
    if (f.aba === 'canceladas' ? r.situacao === 'autorizada' : f.aba !== 'todas' && r.papel !== f.aba) return false;
    if (f.empresa && n.cnpj !== f.empresa) return false;
    const d = dia(r[f.campoData]);
    if (f.de && (!d || d < f.de)) return false;
    if (f.ate && (!d || d > f.ate)) return false;
    if (f.municipio && r.municipio_incidencia !== f.municipio) return false;
    if (f.servico && r.codigo_servico !== f.servico) return false;
    if (f.retido && r.iss_retido !== (f.retido === 'sim')) return false;
    if (f.aviso && !!avisoRetencao(r) !== (f.aviso === 'sim')) return false;
    if (!Number.isNaN(vMin) && (r.valor_servico ?? 0) < vMin) return false;
    if (!Number.isNaN(vMax) && (r.valor_servico ?? 0) > vMax) return false;
    if (!b) return true;
    const texto = `${r.numero} ${r.tomador_nome} ${r.prestador_nome} ${r.descricao} ${r.servico}`.toLowerCase();
    if (texto.includes(b)) return true;
    return !!bDig && `${r.tomador_doc} ${r.prestador_doc} ${n.chave}`.includes(bDig);
  });
}

function chave(n: Nota, col: Coluna, nomes: Empresas): string | number {
  const r = n.resumo;
  switch (col) {
    case 'numero': return Number(r.numero) || 0;
    case 'emissao': return r.emissao ?? '';
    case 'competencia': return r.competencia ?? '';
    case 'processamento': return r.processamento ?? '';
    case 'papel': return r.papel;
    case 'outro': return (outro(r)[0] ?? '').toLowerCase();
    case 'empresa': return (nomes.get(n.cnpj) ?? n.cnpj).toLowerCase();
    case 'valor': return r.valor_servico ?? 0;
    case 'liquido': return r.valor_liquido ?? r.valor_servico ?? 0;
    case 'iss': return r.valor_iss ?? 0;
    case 'situacao': return r.situacao;
  }
}

function ordenar(notas: Nota[], o: Ordem, nomes: Empresas): Nota[] {
  return [...notas].sort((a, b) => {
    const x = chave(a, o.col, nomes);
    const y = chave(b, o.col, nomes);
    if (x === y) return (a.nsu ?? 0) - (b.nsu ?? 0);
    return (x < y ? -1 : 1) * o.dir;
  });
}

/** Diferença de dias entre duas datas ISO (só a parte da data). */
function dias(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  return Math.round((Date.parse(dia(b)) - Date.parse(dia(a))) / 86_400_000);
}

function Datas({ r }: { r: Resumo }) {
  const compOutroMes = !!r.competencia && !!r.emissao && r.competencia.slice(0, 7) !== r.emissao.slice(0, 7);
  const atraso = dias(r.emissao, r.processamento);
  return (
    <>
      <td className="data">{dataBr(r.emissao)}</td>
      <td className="data">
        {dataBr(r.competencia)}
        {compOutroMes && <span className="indicador indicador-mes" title="A competência é de um mês diferente da emissão">outro mês</span>}
      </td>
      <td className="data">
        {dataBr(r.processamento)}
        {atraso != null && atraso > 0 && <span className="indicador" title="Dias entre a emissão e o processamento no Ambiente Nacional">+{atraso} d</span>}
      </td>
    </>
  );
}

export function Resultado({ res, rodando }: { res: Res; rodando: boolean }) {
  const [f, setF] = useState<Filtros>(VAZIO);
  const [ordem, setOrdem] = useState<Ordem>({ col: 'emissao', dir: -1 });
  const [maisFiltros, setMaisFiltros] = useState(false);
  const [limite, setLimite] = useState(100);
  const [gerando, setGerando] = useState<string | null>(null);
  const [pedido, setPedido] = useState<'zip' | 'xlsx' | 'csv' | null>(null);
  const [opcoesZip, setOpcoesZip] = useState(lerOpcoesZip);
  const [verOpcoes, setVerOpcoes] = useState(false);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const buscaAdiada = useDeferredValue(f.busca);
  const varias = res.empresas.length > 1;
  const nomes: Empresas = useMemo(() => new Map(res.empresas.map((e) => [e.cnpj, e.nome])), [res.empresas]);

  const mudar = <K extends keyof Filtros>(k: K, v: Filtros[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setLimite(100);
  };

  const filtradas = useMemo(() => filtrar(res.notas, f, buscaAdiada), [res.notas, f, buscaAdiada]);
  const ordenadas = useMemo(() => ordenar(filtradas, ordem, nomes), [filtradas, ordem, nomes]);
  const contagem = useMemo(() => {
    const c = { todas: res.notas.length, emitida: 0, recebida: 0, canceladas: 0, avisos: 0 };
    for (const n of res.notas) {
      if (avisoRetencao(n.resumo)) c.avisos++;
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
  const opcoes = useMemo(() => {
    const mun = new Map<string, number>();
    const srv = new Map<string, string>();
    for (const n of res.notas) {
      const r = n.resumo;
      if (r.municipio_incidencia) mun.set(r.municipio_incidencia, (mun.get(r.municipio_incidencia) ?? 0) + 1);
      if (r.codigo_servico && !srv.has(r.codigo_servico)) srv.set(r.codigo_servico, r.servico ?? '');
    }
    return {
      municipios: [...mun.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      servicos: [...srv.entries()].sort(([a], [b]) => a.localeCompare(b)),
    };
  }, [res.notas]);

  const ativos: Array<[keyof Filtros, string]> = [];
  if (f.empresa) ativos.push(['empresa', nomes.get(f.empresa) || mascarar(f.empresa)]);
  if (f.de || f.ate) ativos.push(['de', `${DATAS.find(([k]) => k === f.campoData)![1]} ${f.de ? `de ${dataBr(f.de)}` : ''} ${f.ate ? `até ${dataBr(f.ate)}` : ''}`.trim()]);
  if (f.municipio) ativos.push(['municipio', f.municipio]);
  if (f.servico) ativos.push(['servico', `Serviço ${f.servico}`]);
  if (f.aviso) ativos.push(['aviso', f.aviso === 'sim' ? 'Só com aviso de retenção' : 'Sem aviso de retenção']);
  if (f.retido) ativos.push(['retido', f.retido === 'sim' ? 'ISS retido' : 'ISS não retido']);
  if (f.valorMin || f.valorMax) ativos.push(['valorMin', `Valor ${f.valorMin ? `≥ ${f.valorMin}` : ''} ${f.valorMax ? `≤ ${f.valorMax}` : ''}`.trim()]);
  const tirar = (k: keyof Filtros) => {
    setF((x) => ({ ...x, ...(k === 'de' ? { de: '', ate: '' } : k === 'valorMin' ? { valorMin: '', valorMax: '' } : { [k]: VAZIO[k] }) }));
  };
  const filtrado = filtradas.length !== res.notas.length;

  /** Primeiro download da visita passa pelo pedido de doação; os outros vão direto. */
  function pedir(tipo: 'zip' | 'xlsx' | 'csv') {
    if (jaPediuDoacao()) void exportar(tipo);
    else setPedido(tipo);
  }

  async function exportar(tipo: 'zip' | 'xlsx' | 'csv') {
    setGerando(tipo);
    try {
      const lista = ordenadas;
      const cnpjsNaLista = new Set(lista.map((n) => n.cnpj));
      const empresas = res.empresas.filter((e) => cnpjsNaLista.has(e.cnpj) || !filtrado);
      const multi = empresas.length > 1 ? new Map(empresas.map((e) => [e.cnpj, e.nome])) : undefined;
      const sufixo = empresas.length > 1 ? `${empresas.length}_empresas` : (empresas[0]?.cnpj ?? res.cnpj);
      if (tipo === 'zip') {
        const chaves = new Set(lista.map((n) => `${n.cnpj}:${n.chave}`));
        const eventos = filtrado ? res.eventos.filter((e) => e.chave && chaves.has(`${e.cnpj}:${e.chave}`)) : res.eventos;
        const ultimo = (cnpj: string, ini: number) => Math.max(ini, ...res.notas.filter((n) => n.cnpj === cnpj).map((n) => n.nsu ?? 0),
          ...res.eventos.filter((e) => e.cnpj === cnpj).map((e) => e.nsu ?? 0));
        setProgresso(null);
        const blob = await gerarZip(lista, eventos, {
          ambiente: res.ambiente,
          empresas: empresas.map((e) => ({ cnpj: e.cnpj, nome: e.nome, nsuInicial: e.nsuInicial, ultimoNsu: Math.max(e.nsu, ultimo(e.cnpj, e.nsuInicial)) })),
        }, opcoesZip, setProgresso);
        baixar(blob, nomeZip(empresas.map((e) => e.cnpj)));
      } else if (tipo === 'xlsx') {
        baixar(await gerarPlanilha(lista, multi), `notas_${sufixo}.xlsx`);
      } else {
        baixar(gerarCsv(lista, multi), `notas_${sufixo}.csv`);
      }
    } finally {
      setGerando(null);
      setProgresso(null);
    }
  }

  const cab = (col: Coluna, texto: string, num = false) => {
    const ativo = ordem.col === col;
    return (
      <th className={num ? 'num' : ''} aria-sort={ativo ? (ordem.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className={`ordenar${ativo ? ' ativo' : ''}`} onClick={() => setOrdem((o) => ({ col, dir: o.col === col ? (o.dir === 1 ? -1 : 1) : (num || col.match(/emissao|competencia|processamento/) ? -1 : 1) }))}>
          {texto}
          <svg className={`seta${ativo && ordem.dir === 1 ? ' sobe' : ''}`} viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M5 8L1.5 3.5h7z" fill="currentColor" /></svg>
        </button>
      </th>
    );
  };

  return (
    <section className="resultado" id="resultado" aria-labelledby="titulo-resultado">
      <div className="wrap">
        <header className="resultado-topo">
          <div>
            <p className="sobretitulo">
              {varias ? `${res.empresas.length} empresas consultadas` : <>{res.nome || 'Notas da empresa'} · <span className="mono">{mascarar(res.cnpj)}</span></>}
            </p>
            <h2 id="titulo-resultado">{numero(res.notas.length)} {res.notas.length === 1 ? 'nota encontrada' : 'notas encontradas'}</h2>
          </div>
          <div className="exportar">
            <button type="button" className="btn btn-primario" disabled={!filtradas.length || !!gerando || rodando} onClick={() => pedir('zip')}>
              {gerando === 'zip' ? 'Montando o ZIP…' : `Baixar ZIP com XML${opcoesZip.pdf ? ' e PDF' : ''}${filtrado ? ` (${numero(filtradas.length)})` : ''}`}
            </button>
            <button type="button" className={`btn btn-texto botao-opcoes-zip${verOpcoes ? ' aberto' : ''}`} aria-expanded={verOpcoes} aria-controls="opcoes-zip"
              onClick={() => setVerOpcoes((x) => !x)}>
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 6h14M3 10h14M3 14h14" /><circle cx="7" cy="6" r="1.8" fill="var(--superficie)" /><circle cx="13" cy="10" r="1.8" fill="var(--superficie)" /><circle cx="9" cy="14" r="1.8" fill="var(--superficie)" /></svg>
              Organizar ZIP
            </button>
            <button type="button" className="btn btn-secundario" disabled={!filtradas.length || !!gerando} onClick={() => pedir('xlsx')}>
              {gerando === 'xlsx' ? 'Gerando…' : 'Baixar planilha Excel'}
            </button>
            <button type="button" className="btn btn-texto" disabled={!filtradas.length || !!gerando} onClick={() => pedir('csv')}>CSV</button>
          </div>
        </header>

        {gerando === 'zip' && <BarraExportacao p={progresso} />}
        {verOpcoes && <OpcoesZipPainel opcoes={opcoesZip} aoMudar={setOpcoesZip} exemplo={ordenadas[0]} varias={res.empresas.length > 1} />}

        <dl className="totais">
          <div><dt>Valor dos serviços</dt><dd>{moeda(totais.valor)}</dd></div>
          <div><dt>ISS</dt><dd>{moeda(totais.iss)}</dd></div>
          <div><dt>Retenções</dt><dd>{moeda(totais.retido)}</dd>
            {contagem.avisos > 0 && (
              <button type="button" className="atalho-aviso" onClick={() => { mudar('aviso', 'sim'); setMaisFiltros(true); }}>
                {numero(contagem.avisos)} {contagem.avisos === 1 ? 'nota com aviso' : 'notas com aviso'}
              </button>
            )}
          </div>
          <div><dt>Canceladas ou substituídas</dt><dd>{numero(contagem.canceladas)}</dd></div>
        </dl>

        <div className="filtros">
          <div className="abas" role="tablist">
            {ABAS.map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={f.aba === k} className={f.aba === k ? 'ativa' : ''} onClick={() => mudar('aba', k)}>
                {t} <span className="aba-n">{numero(contagem[k])}</span>
              </button>
            ))}
          </div>
          <div className="filtros-campos">
            <input type="search" placeholder="Buscar cliente, número, CNPJ" value={f.busca} onChange={(e) => mudar('busca', e.target.value)} aria-label="Buscar nas notas" />
            <button type="button" className={`btn btn-secundario btn-filtros${maisFiltros ? ' aberto' : ''}`} aria-expanded={maisFiltros} aria-controls="painel-filtros" onClick={() => setMaisFiltros((x) => !x)}>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 5h14M6 10h8M8.5 15h3" /></svg>
              Filtros{ativos.length ? ` (${ativos.length})` : ''}
            </button>
          </div>
        </div>

        {maisFiltros && (
          <div className="painel-filtros" id="painel-filtros">
            <fieldset className="filtro filtro-periodo">
              <legend>Período por</legend>
              <div className="segmentos" role="radiogroup" aria-label="Data usada no período">
                {DATAS.map(([k, t]) => (
                  <button key={k} type="button" role="radio" aria-checked={f.campoData === k} className={f.campoData === k ? 'ativo' : ''} onClick={() => mudar('campoData', k)}>{t}</button>
                ))}
              </div>
              <div className="filtro-linha">
                <label>De <input type="date" value={f.de} onChange={(e) => mudar('de', e.target.value)} /></label>
                <label>Até <input type="date" value={f.ate} min={f.de || undefined} onChange={(e) => mudar('ate', e.target.value)} /></label>
              </div>
            </fieldset>
            {varias && (
              <label className="filtro">
                <span>Empresa consultada</span>
                <select value={f.empresa} onChange={(e) => mudar('empresa', e.target.value)}>
                  <option value="">Todas ({res.empresas.length})</option>
                  {res.empresas.map((e) => <option key={e.cnpj} value={e.cnpj}>{e.nome || mascarar(e.cnpj)} · {numero(e.notas)}</option>)}
                </select>
              </label>
            )}
            {opcoes.municipios.length > 1 && (
              <label className="filtro">
                <span>Município de incidência</span>
                <select value={f.municipio} onChange={(e) => mudar('municipio', e.target.value)}>
                  <option value="">Todos</option>
                  {opcoes.municipios.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
            )}
            {opcoes.servicos.length > 1 && (
              <label className="filtro">
                <span>Código do serviço</span>
                <select value={f.servico} onChange={(e) => mudar('servico', e.target.value)}>
                  <option value="">Todos</option>
                  {opcoes.servicos.map(([c, d]) => <option key={c} value={c}>{c}{d ? ` · ${d.slice(0, 50)}` : ''}</option>)}
                </select>
              </label>
            )}
            <label className="filtro">
              <span>Aviso de retenção</span>
              <select value={f.aviso} onChange={(e) => mudar('aviso', e.target.value as Filtros['aviso'])}>
                <option value="">Tanto faz</option>
                <option value="sim">Só com aviso ({numero(contagem.avisos)})</option>
                <option value="nao">Só sem aviso</option>
              </select>
            </label>
            <label className="filtro">
              <span>ISS retido</span>
              <select value={f.retido} onChange={(e) => mudar('retido', e.target.value as Filtros['retido'])}>
                <option value="">Tanto faz</option>
                <option value="sim">Só retido</option>
                <option value="nao">Só não retido</option>
              </select>
            </label>
            <div className="filtro">
              <span>Valor do serviço (R$)</span>
              <div className="filtro-linha">
                <input inputMode="decimal" placeholder="mínimo" value={f.valorMin} onChange={(e) => mudar('valorMin', e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Valor mínimo" />
                <input inputMode="decimal" placeholder="máximo" value={f.valorMax} onChange={(e) => mudar('valorMax', e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Valor máximo" />
              </div>
            </div>
          </div>
        )}

        {ativos.length > 0 && (
          <div className="filtros-ativos" aria-label="Filtros ativos">
            {ativos.map(([k, t]) => (
              <button key={k} type="button" className="chip chip-ativo" onClick={() => tirar(k)} aria-label={`Tirar filtro ${t}`}>{t} <span aria-hidden="true">×</span></button>
            ))}
            <button type="button" className="link" onClick={() => setF((x) => ({ ...VAZIO, aba: x.aba, busca: x.busca }))}>Limpar filtros</button>
            <span className="quieto">{numero(filtradas.length)} de {numero(res.notas.length)} notas</span>
          </div>
        )}

        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr>
                {cab('numero', 'Número')}
                {cab('emissao', 'Emissão')}
                {cab('competencia', 'Competência')}
                {cab('processamento', 'Processamento')}
                {cab('papel', 'Tipo')}
                {cab('outro', 'Cliente ou prestador')}
                {varias && cab('empresa', 'Empresa consultada')}
                {cab('valor', 'Valor', true)}
                {cab('liquido', 'Líquido', true)}
                {cab('iss', 'ISS', true)}
                {cab('situacao', 'Situação')}
              </tr>
            </thead>
            <tbody>
              {ordenadas.slice(0, limite).map((n) => {
                const r = n.resumo;
                const o = outro(r);
                const aviso = avisoRetencao(r);
                return (
                  <tr key={`${n.cnpj}:${n.chave}`} className={`${r.situacao !== 'autorizada' ? 'riscada' : ''}${aviso ? ' com-aviso' : ''}`}>
                    <td className="mono">{r.numero}</td>
                    <Datas r={r} />
                    <td><span className={`tag tag-${r.papel}`}>{PAPEL[r.papel]}</span></td>
                    <td className="cel-outro"><span className="cel-nome">{o[0] || '—'}</span><span className="quieto mono">{mascararDoc(o[1])}</span></td>
                    {varias && <td className="cel-empresa"><span className="cel-nome">{nomes.get(n.cnpj) || '—'}</span><span className="quieto mono">{mascarar(n.cnpj)}</span></td>}
                    <td className="num valor">
                      {moeda(r.valor_servico)}
                      {aviso && <span className="aviso-retencao" title={aviso.detalhe}><span aria-hidden="true">!</span>{aviso.titulo}</span>}
                    </td>
                    <td className={`num${aviso ? ' liquido-difere' : ''}`}>{moeda(r.valor_liquido ?? r.valor_servico)}</td>
                    <td className="num">{r.valor_iss ? moeda(r.valor_iss) : '—'}{r.iss_retido && <span className="quieto"> retido</span>}</td>
                    <td className="sit">
                      <span className={`sit-${r.situacao}`}>{SITUACAO[r.situacao]}</span>
                      <a className="consulta-publica" href={`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${n.chave}`} target="_blank" rel="noreferrer noopener" aria-label={`Consulta pública da nota ${r.numero}`}>↗</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtradas.length && <p className="vazio">{res.notas.length ? 'Nenhuma nota com esses filtros.' : rodando ? 'As notas aparecem aqui assim que chegam.' : 'O Ambiente Nacional não devolveu notas a partir deste NSU.'}</p>}
        </div>
        {ordenadas.length > limite && (
          <button type="button" className="btn btn-texto mais" onClick={() => setLimite((l) => l + 300)}>Mostrar mais {numero(Math.min(300, ordenadas.length - limite))} notas</button>
        )}

        <ModalDoacao
          aberto={!!pedido}
          arquivo={pedido === 'zip' ? 'o ZIP' : pedido === 'xlsx' ? 'a planilha' : 'o CSV'}
          aoFechar={() => setPedido(null)}
          aoContinuar={() => { const t = pedido; setPedido(null); if (t) void exportar(t); }}
        />
      </div>
    </section>
  );
}

function BarraExportacao({ p }: { p: Progresso | null }) {
  const pct = !p ? 0 : p.fase === 'pdf' ? (p.feitos / Math.max(1, p.total)) * 90 : 90 + (p.feitos / Math.max(1, p.total)) * 10;
  const texto = !p ? 'Preparando…'
    : p.fase === 'pdf' ? `Gerando os PDFs aqui no seu navegador: ${numero(p.feitos)} de ${numero(p.total)}`
      : 'Compactando o ZIP…';
  return (
    <div className="barra-export" role="status" aria-live="polite">
      <div className="barra-export-topo">
        <span>{texto}</span>
        <span className="mono">{Math.floor(pct)}%</span>
      </div>
      <div className="barra-export-trilho" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(pct)} aria-label="Progresso da exportação">
        <div className="barra-export-cheio" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}
