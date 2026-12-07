import { useEffect, useMemo, useRef, useState } from 'react';
import Counter from '../vendor/reactbits/Counter';
import { ErroCertificado, lerCertificado, type InfoCertificado } from '../lib/certificado';
import { limpar, mascarar, mascararDoc, nomeDaEmpresa, valido } from '../lib/cnpj';
import * as mem from '../lib/armazenamento';
import { dataBr, duracao, moeda, numero, quando } from '../lib/formatar';
import type { useConsulta } from '../lib/useConsulta';
import type { CriterioPeriodo } from '../lib/consulta';
import type { Ambiente } from '../lib/tipos';
import { Turnstile } from './Turnstile';

type Consulta = ReturnType<typeof useConsulta>;
type Passo = 1 | 2 | 3;
const MAX_EMPRESAS = 30;

const AMBIENTE: Ambiente =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('ambiente') === 'homologacao'
    ? 'homologacao'
    : 'producao';

export function Ferramenta({ c, sitekey }: { c: Consulta; sitekey: string | null }) {
  const [passo, setPasso] = useState<Passo>(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [senha, setSenha] = useState('');
  const [info, setInfo] = useState<InfoCertificado | null>(null);
  const [erroCert, setErroCert] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);

  const [modo, setModo] = useState<'proprio' | 'procurador'>('proprio');
  const [cnpjDigitado, setCnpjDigitado] = useState('');
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [nomes, setNomes] = useState<Record<string, string | null>>({});
  const [recentes, setRecentes] = useState(mem.empresas());

  const [inicio, setInicio] = useState<'novas' | 'tudo' | 'periodo' | 'nsu'>('tudo');
  const [nsuManual, setNsuManual] = useState('');
  const [periodo, setPeriodo] = useState(() => atalhosPeriodo()[1].valor);
  const [criterio, setCriterio] = useState<CriterioPeriodo>('emissao');
  const periodoOk = !!periodo.de && !!periodo.ate && periodo.de <= periodo.ate;
  const [avisar, setAvisar] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [tokenVersao, setTokenVersao] = useState(0);
  const entradaArquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const f = () => setRecentes(mem.empresas());
    window.addEventListener('bnfse:empresas', f);
    return () => window.removeEventListener('bnfse:empresas', f);
  }, []);

  const cnpjs = modo === 'proprio' ? (info?.cnpj ? [info.cnpj] : []) : selecionadas;
  const cnpjOk = cnpjs.length > 0;
  const varias = cnpjs.length > 1;
  const cnpj = cnpjs[0] ?? '';
  const salvas = useMemo(() => new Map(recentes.map((e) => [e.cnpj, e])), [recentes]);
  const nomeDe = (c: string) => salvas.get(c)?.apelido || salvas.get(c)?.nome || nomes[c] || (modo === 'proprio' && c === info?.cnpj ? info.titular : null);
  const comNsu = cnpjs.filter((c) => salvas.get(c)?.ultimoNsu[AMBIENTE] != null);
  const salva = salvas.get(cnpj);
  const nsuSalvo = varias ? undefined : salva?.ultimoNsu[AMBIENTE];
  const nome = nomeDe(cnpj);
  const digitado = limpar(cnpjDigitado);

  useEffect(() => {
    setInicio((x) => (x === 'periodo' ? x : comNsu.length ? 'novas' : 'tudo'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjs.join(','), comNsu.length]);

  // Nome das empresas pela BrasilAPI, uma por vez, só das que o navegador ainda não conhece.
  useEffect(() => {
    const faltam = cnpjs.filter((c) => !(c in nomes) && !salvas.get(c)?.nome);
    if (!faltam.length) return;
    const ac = new AbortController();
    void (async () => {
      for (const c of faltam.slice(0, 12)) {
        const n = await nomeDaEmpresa(c, ac.signal);
        if (ac.signal.aborted) return;
        setNomes((x) => ({ ...x, [c]: n }));
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjs.join(',')]);

  /** Aceita um CNPJ ou uma lista colada (linhas, vírgulas, espaços). Devolve o que sobrou inválido. */
  function adicionar(texto: string): string {
    const pedacos = texto.toUpperCase().split(/[\s,;]+/).map(limpar).filter(Boolean);
    const bons = pedacos.filter(valido);
    const ruins = pedacos.filter((x) => !valido(x));
    if (bons.length) setSelecionadas((xs) => [...xs, ...bons.filter((b) => !xs.includes(b))].slice(0, MAX_EMPRESAS));
    return ruins.join(' ');
  }

  async function escolher(f: File | undefined) {
    if (!f) return;
    setErroCert(null);
    setInfo(null);
    if (f.size > 64 * 1024) {
      setErroCert('Esse arquivo é grande demais para um certificado A1. Procure o .pfx ou .p12.');
      return;
    }
    setArquivo(f);
    setBytes(await f.arrayBuffer());
  }

  function conferir() {
    if (!bytes) return;
    try {
      const i = lerCertificado(bytes, senha);
      setInfo(i);
      setErroCert(i.vencido ? `Este certificado venceu em ${i.validoAte.toLocaleDateString('pt-BR')}. O Ambiente Nacional só aceita certificado válido.` : null);
      if (!i.vencido) {
        if (!i.cnpj) setModo('procurador');
        setPasso(2);
      }
    } catch (e) {
      setErroCert(e instanceof ErroCertificado ? e.message : 'Não consegui ler este certificado.');
    }
  }

  const nsuDe = (c: string) => (inicio === 'periodo' ? 0 : inicio === 'novas' ? (salvas.get(c)?.ultimoNsu[AMBIENTE] ?? 0) : inicio === 'nsu' && !varias ? Number(nsuManual || 0) : 0);
  const rodando = c.fase === 'rodando' || c.fase === 'fila';
  const podeBuscar = !!arquivo && !!info && cnpjOk && (!sitekey || !!token) && !rodando && (inicio !== 'periodo' || periodoOk);

  function buscar() {
    if (!arquivo || !podeBuscar) return;
    if (avisar && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
    c.avisar.current = avisar;
    const filtro = inicio === 'periodo' ? { de: periodo.de, ate: periodo.ate, criterio } : {};
    void c.iniciar({ arquivo, senha, ambiente: AMBIENTE, turnstile: token ?? undefined, ...filtro },
      cnpjs.map((x) => ({ cnpj: x, nome: nomeDe(x), nsu: nsuDe(x) })));
    setToken(null);
    setTokenVersao((v) => v + 1);
    requestAnimationFrame(() => document.getElementById('ferramenta')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  if (c.fase !== 'parado') return <Andamento c={c} aoNova={() => { c.limpar(); setPasso(3); }} />;

  return (
    <div className="ferramenta" id="ferramenta" aria-label="Baixar notas">
      <ol className="passos" aria-label="Etapas">
        {(['Certificado', 'Empresa', 'Notas'] as const).map((t, i) => {
          const n = (i + 1) as Passo;
          const feito = n < passo;
          return (
            <li key={t} className={n === passo ? 'atual' : feito ? 'feito' : ''}>
              <button type="button" disabled={!feito} onClick={() => setPasso(n)} aria-current={n === passo ? 'step' : undefined}>
                <span className="passo-n">{feito ? '✓' : n}</span>
                {t}
              </button>
            </li>
          );
        })}
      </ol>

      {passo === 1 && (
        <div className="passo" key="p1">
          <h3>Seu certificado A1</h3>
          <p className="quieto">O arquivo é lido aqui no navegador para conferir a senha. Ele só vai ao servidor na hora da consulta e não fica guardado.</p>
          <label
            className={`soltar${arrastando ? ' arrastando' : ''}${arquivo ? ' com-arquivo' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); void escolher(e.dataTransfer.files[0]); }}
          >
            <input ref={entradaArquivo} type="file" accept=".pfx,.p12,application/x-pkcs12" onChange={(e) => void escolher(e.target.files?.[0])} />
            <span className="soltar-icone" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg>
            </span>
            {arquivo ? (
              <span><strong>{arquivo.name}</strong><span className="quieto"> · trocar arquivo</span></span>
            ) : (
              <span><strong>Escolha o arquivo .pfx ou .p12</strong><span className="quieto"> ou arraste para cá</span></span>
            )}
          </label>
          <div className="campo">
            <label htmlFor="senha">Senha do certificado</label>
            <input id="senha" type="password" autoComplete="off" value={senha} onChange={(e) => { setSenha(e.target.value); setErroCert(null); }}
              onKeyDown={(e) => e.key === 'Enter' && conferir()} aria-invalid={!!erroCert} />
          </div>
          {erroCert && <p className="erro-campo" role="alert">{erroCert}</p>}
          <button type="button" className="btn btn-primario" disabled={!bytes} onClick={conferir}>Conferir certificado</button>
        </div>
      )}

      {passo === 2 && info && (
        <div className="passo" key="p2">
          <CartaoCertificado info={info} />
          <h3>De quem são as notas?</h3>
          <div className="opcoes" role="radiogroup">
            <label className={`opcao${modo === 'proprio' ? ' marcada' : ''}${!info.cnpj ? ' inativa' : ''}`}>
              <input type="radio" name="modo" checked={modo === 'proprio'} disabled={!info.cnpj} onChange={() => setModo('proprio')} />
              <span><strong>Da empresa do certificado</strong>
                <span className="quieto">{info.cnpj ? mascarar(info.cnpj) : 'Certificado de pessoa física (e-CPF)'}</span></span>
            </label>
            <label className={`opcao${modo === 'procurador' ? ' marcada' : ''}`}>
              <input type="radio" name="modo" checked={modo === 'procurador'} onChange={() => setModo('procurador')} />
              <span><strong>De outra empresa, como procurador</strong>
                <span className="quieto">Para contadores: a empresa precisa ter dado procuração a este certificado.</span></span>
            </label>
          </div>
          {modo === 'procurador' && (
            <div className="campo">
              <label htmlFor="cnpj">CNPJ das empresas das notas</label>
              <div className="campo-com-botao">
                <input id="cnpj" inputMode="text" autoComplete="off" placeholder="00.000.000/0000-00" value={digitado.length <= 14 ? mascarar(cnpjDigitado) : cnpjDigitado}
                  className="mono" aria-describedby="cnpj-ajuda" aria-invalid={digitado.length >= 14 && !valido(digitado)}
                  onChange={(e) => {
                    const v = e.target.value;
                    const l = limpar(v);
                    if (/[\s,;]/.test(v.trim()) || (l.length === 14 && valido(l))) setCnpjDigitado(adicionar(v));
                    else setCnpjDigitado(v);
                  }}
                  onPaste={(e) => {
                    // colar uma coluna do Excel: o campo de uma linha perderia as quebras e juntaria os CNPJs
                    const t = e.clipboardData.getData('text');
                    if (/[\s,;]/.test(t.trim())) {
                      e.preventDefault();
                      setCnpjDigitado(adicionar(t));
                    }
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter') setCnpjDigitado(adicionar(cnpjDigitado)); }} />
              </div>
              <p id="cnpj-ajuda" className="quieto ajuda">Digite ou cole uma lista com até {MAX_EMPRESAS} CNPJs. Cada empresa precisa ter dado procuração a este certificado.</p>
              {digitado.length >= 14 && !valido(digitado) && <p className="erro-campo">Este CNPJ não é válido. Confira os dígitos.</p>}
              {selecionadas.length > 0 && (
                <ul className="selecionadas" aria-label="Empresas escolhidas">
                  {selecionadas.map((x) => (
                    <li key={x}>
                      <span className="sel-nome">{nomeDe(x) || 'Empresa'}</span>
                      <span className="mono quieto">{mascarar(x)}</span>
                      <button type="button" className="sel-tirar" aria-label={`Tirar ${mascarar(x)}`} onClick={() => setSelecionadas((xs) => xs.filter((y) => y !== x))}>×</button>
                    </li>
                  ))}
                </ul>
              )}
              {recentes.filter((e) => e.cnpj !== info.cnpj && !selecionadas.includes(e.cnpj)).length > 0 && (
                <div className="recentes" aria-label="Empresas consultadas neste navegador">
                  <span className="quieto recentes-titulo">Já consultadas aqui:</span>
                  {recentes.filter((e) => e.cnpj !== info.cnpj && !selecionadas.includes(e.cnpj)).slice(0, 10).map((e) => (
                    <button type="button" key={e.cnpj} className="chip" onClick={() => adicionar(e.cnpj)} title={`Última consulta ${quando(e.ultimaConsulta)}`}>
                      + {e.apelido || e.nome || mascarar(e.cnpj)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button type="button" className="btn btn-primario" disabled={!cnpjOk} onClick={() => setPasso(3)}>
            {varias ? `Continuar com ${cnpjs.length} empresas` : 'Continuar'}
          </button>
        </div>
      )}

      {passo === 3 && info && (
        <div className="passo" key="p3">
          <div className="empresa-escolhida">
            <span className="quieto">Notas de</span>
            {varias ? (
              <strong>{cnpjs.length} empresas</strong>
            ) : (
              <>
                <strong>{nome || mascarar(cnpj)}</strong>
                <span className="mono quieto">{mascarar(cnpj)}</span>
              </>
            )}
            {AMBIENTE === 'homologacao' && <span className="selo">homologação</span>}
          </div>
          <h3>Quais notas?</h3>
          <div className="opcoes" role="radiogroup">
            {comNsu.length > 0 && (
              <label className={`opcao${inicio === 'novas' ? ' marcada' : ''}`}>
                <input type="radio" name="inicio" checked={inicio === 'novas'} onChange={() => setInicio('novas')} />
                <span><strong>Só as novas</strong>
                  <span className="quieto">
                    {varias
                      ? `Cada empresa continua do último NSU salvo neste navegador (${comNsu.length} de ${cnpjs.length} têm; as outras começam do início)`
                      : <>Desde a última consulta {salva ? quando(salva.ultimaConsulta) : ''} (NSU <span className="mono">{nsuSalvo}</span>)</>}
                  </span></span>
              </label>
            )}
            <label className={`opcao${inicio === 'tudo' ? ' marcada' : ''}`}>
              <input type="radio" name="inicio" checked={inicio === 'tudo'} onChange={() => setInicio('tudo')} />
              <span><strong>Todas, desde a primeira</strong>
                <span className="quieto">Emitidas e recebidas, até 10.000 documentos por empresa</span></span>
            </label>
            <label className={`opcao${inicio === 'periodo' ? ' marcada' : ''}`}>
              <input type="radio" name="inicio" checked={inicio === 'periodo'} onChange={() => setInicio('periodo')} />
              <span><strong>Por período</strong>
                <span className="quieto">Só as notas entre duas datas, pela emissão, competência ou processamento. O site acha sozinho onde elas começam no Ambiente Nacional</span></span>
            </label>
            {!varias && <label className={`opcao${inicio === 'nsu' ? ' marcada' : ''}`}>
              <input type="radio" name="inicio" checked={inicio === 'nsu'} onChange={() => setInicio('nsu')} />
              <span><strong>A partir de um NSU</strong>
                <span className="quieto">Para quem já sabe onde parou em outro sistema</span></span>
            </label>}
          </div>
          {inicio === 'periodo' && (
            <div className="periodo">
              <div className="campo">
                <span className="rotulo-campo" id="criterio-rotulo">Qual data da nota?</span>
                <div className="criterios" role="radiogroup" aria-labelledby="criterio-rotulo">
                  {CRITERIOS.map(([k, t]) => (
                    <label key={k} className={`criterio${criterio === k ? ' marcado' : ''}`}>
                      <input type="radio" name="criterio" checked={criterio === k} onChange={() => setCriterio(k)} />
                      {t}
                    </label>
                  ))}
                </div>
              </div>
              <div className="periodo-atalhos" role="group" aria-label="Atalhos de período">
                {atalhosPeriodo().map((a) => (
                  <button type="button" key={a.nome} className={`chip${a.valor.de === periodo.de && a.valor.ate === periodo.ate ? ' marcado' : ''}`}
                    aria-pressed={a.valor.de === periodo.de && a.valor.ate === periodo.ate} onClick={() => setPeriodo(a.valor)}>{a.nome}</button>
                ))}
              </div>
              <div className="periodo-datas">
                <div className="campo">
                  <label htmlFor="periodo-de">{CRITERIOS.find(([k]) => k === criterio)![2]} de</label>
                  <input id="periodo-de" type="date" value={periodo.de} max={periodo.ate || undefined} required
                    onChange={(e) => setPeriodo((p) => ({ ...p, de: e.target.value }))} />
                </div>
                <div className="campo">
                  <label htmlFor="periodo-ate">até</label>
                  <input id="periodo-ate" type="date" value={periodo.ate} min={periodo.de || undefined} required
                    onChange={(e) => setPeriodo((p) => ({ ...p, ate: e.target.value }))} />
                </div>
              </div>
              <p className="quieto">{CRITERIOS.find(([k]) => k === criterio)![3]}</p>
            </div>
          )}
          {inicio === 'nsu' && !varias && (
            <div className="campo">
              <label htmlFor="nsu">NSU inicial</label>
              <input id="nsu" className="mono" inputMode="numeric" value={nsuManual} onChange={(e) => setNsuManual(e.target.value.replace(/\D/g, ''))} />
            </div>
          )}
          <div className="marcas">
            {'Notification' in window && (
              <label className="marca"><input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} /> Avisar quando terminar</label>
            )}
          </div>
          {sitekey && <Turnstile key={tokenVersao} sitekey={sitekey} aoValidar={setToken} />}
          <button type="button" className="btn btn-primario btn-grande" disabled={!podeBuscar} onClick={buscar}>{varias ? `Buscar notas das ${cnpjs.length} empresas` : 'Buscar notas'}</button>
        </div>
      )}
    </div>
  );
}

const CRITERIOS: Array<[CriterioPeriodo, string, string, string]> = [
  ['emissao', 'Emissão', 'Emitidas', 'A busca segue uma semana além do fim, para pegar notas que chegam atrasadas ao Ambiente Nacional. Cancelamentos feitos depois disso não entram.'],
  ['competencia', 'Competência', 'Competência', 'A busca segue dois meses além do fim, porque a nota de um mês costuma ser emitida no mês seguinte. Notas emitidas mais de dois meses depois do fim da competência não entram. É a busca mais demorada das três.'],
  ['processamento', 'Processamento', 'Processadas', 'A data em que a nota entrou no Ambiente Nacional. É a busca mais exata e a mais rápida. Cancelamentos feitos depois do fim do período não entram.'],
];

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function atalhosPeriodo(): Array<{ nome: string; valor: { de: string; ate: string } }> {
  const hoje = new Date();
  const a = hoje.getFullYear();
  const m = hoje.getMonth();
  return [
    { nome: 'Este mês', valor: { de: iso(new Date(a, m, 1)), ate: iso(hoje) } },
    { nome: 'Mês passado', valor: { de: iso(new Date(a, m - 1, 1)), ate: iso(new Date(a, m, 0)) } },
    { nome: 'Últimos 3 meses', valor: { de: iso(new Date(a, m - 2, 1)), ate: iso(hoje) } },
    { nome: 'Este ano', valor: { de: iso(new Date(a, 0, 1)), ate: iso(hoje) } },
    { nome: 'Ano passado', valor: { de: iso(new Date(a - 1, 0, 1)), ate: iso(new Date(a - 1, 11, 31)) } },
  ];
}

function CartaoCertificado({ info }: { info: InfoCertificado }) {
  return (
    <div className="cartao-cert">
      <span className="cartao-cert-icone" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 12l5 5 9-10" /></svg>
      </span>
      <div>
        <strong>{info.titular}</strong>
        <span className="quieto mono">{info.cnpj ? mascarar(info.cnpj) : info.cpf ? mascararDoc(info.cpf) : ''}</span>
        <span className={`quieto${info.diasParaVencer < 30 ? ' alerta' : ''}`}>
          Válido até {info.validoAte.toLocaleDateString('pt-BR')}
          {info.diasParaVencer < 30 ? ` (vence em ${info.diasParaVencer} dias)` : ''}
        </span>
      </div>
    </div>
  );
}

function Andamento({ c, aoNova }: { c: Consulta; aoNova: () => void }) {
  const [agora, setAgora] = useState(Date.now());
  const rodando = c.fase === 'rodando' || c.fase === 'fila';
  useEffect(() => {
    if (!rodando) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [rodando]);
  const total = useMemo(
    () => (c.res?.notas ?? []).filter((n) => n.resumo.situacao === 'autorizada').reduce((s, n) => s + (n.resumo.valor_servico ?? 0), 0),
    [c.res?.notas],
  );
  const seg = (agora - c.prog.inicio) / 1000;
  const empresas = c.res?.empresas ?? [];
  const lote = empresas.length > 1;
  const daVez = empresas[c.prog.atual];
  const pendentes = c.fase === 'parado' || rodando ? [] : c.pendentes();
  const comErro = empresas.filter((e) => e.estado === 'erro').length;

  return (
    <div className="ferramenta andamento" id="ferramenta" aria-live="polite">
      <div className="andamento-topo">
        <span className={`pulso${rodando ? ' ativo' : ''}`} aria-hidden="true" />
        <span>
          {c.fase === 'fila' && `Na fila: ${c.prog.fila}º lugar. Começa em instantes.`}
          {c.fase === 'rodando' && lote && `Empresa ${c.prog.atual + 1} de ${empresas.length}: ${daVez?.nome || mascarar(daVez?.cnpj ?? '')}`}
          {c.fase === 'rodando' && !lote && c.prog.busca != null && `Procurando o começo do período no Ambiente Nacional (${c.prog.busca} ${c.prog.busca === 1 ? 'salto' : 'saltos'})`}
          {c.fase === 'rodando' && !lote && c.prog.busca == null && (c.prog.paginas ? `Lendo o Ambiente Nacional, página ${c.prog.paginas + 1}` : 'Conectando ao Ambiente Nacional')}
          {c.fase === 'pronto' && (c.prog.fimMotivo === 'limite' ? 'Parte pronta: há mais notas para buscar'
            : lote && comErro ? `Concluída, com ${comErro} ${comErro === 1 ? 'empresa recusada' : 'empresas recusadas'}` : 'Consulta concluída')}
          {c.fase === 'parou' && 'Consulta interrompida'}
          {c.fase === 'erro' && 'A consulta parou com um erro'}
        </span>
      </div>
      <div className="contador">
        <Counter value={c.prog.notas} fontSize="clamp(56px, 7vw, 88px)" fontWeight={600} locale="pt-BR" tabular />
        <span className="contador-legenda">{c.prog.notas === 1 ? 'nota encontrada' : 'notas encontradas'}</span>
      </div>
      <dl className="numeros">
        <div><dt>Valor autorizado</dt><dd>{moeda(total)}</dd></div>
        {lote
          ? <div><dt>Empresas</dt><dd>{numero(empresas.filter((e) => e.estado !== 'esperando' && e.estado !== 'rodando').length)} de {numero(empresas.length)}</dd></div>
          : <div><dt>Último NSU</dt><dd className="mono">{numero(c.prog.nsu)}</dd></div>}
        <div><dt>Tempo</dt><dd>{duracao(seg)}</dd></div>
      </dl>
      {lote && (
        <ul className="lote" aria-label="Empresas da consulta">
          {empresas.map((e) => (
            <li key={e.cnpj} className={`lote-${e.estado}`}>
              <span className="lote-marca" aria-hidden="true" />
              <span className="lote-nome">{e.nome || mascarar(e.cnpj)}<span className="mono quieto">{mascarar(e.cnpj)}</span></span>
              <span className="lote-estado">
                {e.estado === 'esperando' && 'na fila'}
                {e.estado === 'rodando' && `buscando · ${numero(e.notas)}`}
                {(e.estado === 'pronta' || e.estado === 'limite') && `${numero(e.notas)} ${e.notas === 1 ? 'nota' : 'notas'}`}
                {e.estado === 'parou' && `parou · ${numero(e.notas)}`}
                {e.estado === 'erro' && (e.erro?.mensagens[0]?.codigo === 'E2245' ? 'sem procuração' : 'erro')}
              </span>
              {e.estado === 'erro' && e.erro && (
                <span className="lote-motivo">{e.erro.mensagens[0]?.dica || e.erro.mensagens[0]?.descricao || e.erro.resumo}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!lote && c.ultimas.length > 0 && (
        <ul className="ultimas" aria-label="Notas mais recentes">
          {c.ultimas.map((n) => (
            <li key={n.chave}>
              <span className="mono">Nº {n.resumo.numero}</span>
              <span className="ultimas-nome">{n.resumo.papel === 'emitida' ? n.resumo.tomador_nome : n.resumo.prestador_nome}</span>
              <span>{moeda(n.resumo.valor_servico)}</span>
              <span className="quieto">{dataBr(n.resumo.emissao)}</span>
            </li>
          ))}
        </ul>
      )}
      {c.erro && (
        <div className="aviso-erro" role="alert">
          <strong>{c.erro.resumo}</strong>
          {c.erro.mensagens.map((m, i) => (
            <p key={i}>
              {m.codigo && <span className="mono">{m.codigo} </span>}
              {m.descricao !== c.erro!.resumo && m.descricao}
              {m.dica && <span className="dica">{m.dica}</span>}
            </p>
          ))}
        </div>
      )}
      <div className="acoes">
        {rodando && <button type="button" className="btn btn-secundario" onClick={c.parar}>Parar e manter o que chegou</button>}
        {pendentes.length > 0 && (
          <button type="button" className="btn btn-primario" onClick={c.retomar}>
            {lote ? `Continuar ${pendentes.length} ${pendentes.length === 1 ? 'empresa' : 'empresas'}`
              : <>{c.fase === 'pronto' ? 'Buscar as próximas' : 'Retomar do NSU'} <span className="mono">{pendentes[0].nsu}</span></>}
          </button>
        )}
        {!rodando && c.prog.notas > 0 && (
          <a className="btn btn-primario" href="#resultado">Ver e baixar as notas</a>
        )}
        {!rodando && <button type="button" className="btn btn-texto" onClick={aoNova}>Nova consulta</button>}
      </div>
    </div>
  );
}
