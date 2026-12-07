import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

/**
 * Prévia animada do ZIP na página inicial: os PDFs "são gerados" (barra), os arquivos entram um a um e depois
 * a árvore se reorganiza sozinha entre os modos de pasta que a exportação oferece (cada arquivo desliza para o
 * novo lugar). Para fora da tela e sem movimento com prefers-reduced-motion.
 */

type Modo = 'tipo-mes' | 'mes-tipo' | 'parceiro' | 'plana';
const MODOS: Array<[Modo, string]> = [
  ['tipo-mes', 'Tipo e mês'],
  ['mes-tipo', 'Mês e tipo'],
  ['parceiro', 'Por cliente'],
  ['plana', 'Tudo junto'],
];

interface Nota { n: number; tipo: 'emitidas' | 'recebidas'; mes: string; parceiro: string; doc: string }
const NOTAS: Nota[] = [
  { n: 412, tipo: 'emitidas', mes: '2026-11', parceiro: 'ACME_SERVICOS', doc: '11222333000181' },
  { n: 413, tipo: 'emitidas', mes: '2026-11', parceiro: 'PADARIA_BOM_DIA', doc: '45987654000102' },
  { n: 421, tipo: 'emitidas', mes: '2026-12', parceiro: 'ACME_SERVICOS', doc: '11222333000181' },
  { n: 88, tipo: 'recebidas', mes: '2026-11', parceiro: 'ESCRITORIO_ALFA', doc: '33014556000196' },
];

interface Linha { chave: string; nivel: number; texto: string; ext?: 'pdf' | 'xml' | 'xls' | 'json'; pasta?: boolean }

function montar(modo: Modo): Linha[] {
  const out: Linha[] = [];
  const pastas = new Set<string>();
  const pasta = (caminho: string[]) => {
    for (let i = 0; i < caminho.length; i++) {
      const k = caminho.slice(0, i + 1).join('/');
      if (!pastas.has(k)) {
        pastas.add(k);
        out.push({ chave: `p:${k}`, nivel: i, texto: `${caminho[i]}/`, pasta: true });
      }
    }
  };
  const caminhoDe = (x: Nota): string[] =>
    modo === 'tipo-mes' ? [x.tipo, x.mes] : modo === 'mes-tipo' ? [x.mes, x.tipo] : modo === 'parceiro' ? [x.tipo, x.parceiro] : [];
  const ordenadas = [...NOTAS].sort((a, b) => caminhoDe(a).join('/').localeCompare(caminhoDe(b).join('/')) || a.n - b.n);
  for (const x of ordenadas) {
    const c = caminhoDe(x);
    pasta(c);
    const base = `NFSe_${x.n}_${x.doc}`;
    out.push({ chave: `f:${x.n}:pdf`, nivel: c.length, texto: `${base}.pdf`, ext: 'pdf' });
    out.push({ chave: `f:${x.n}:xml`, nivel: c.length, texto: `${base}.xml`, ext: 'xml' });
  }
  out.push({ chave: 'p:eventos', nivel: 0, texto: 'eventos/', pasta: true });
  out.push({ chave: 'f:canc', nivel: 1, texto: 'CANCELAMENTO_4205407….xml', ext: 'xml' });
  out.push({ chave: 'f:xlsx', nivel: 0, texto: 'planilha_11444777000161.xlsx', ext: 'xls' });
  out.push({ chave: 'f:json', nivel: 0, texto: 'consulta.json', ext: 'json' });
  return out;
}

const TODAS = (() => {
  const m = new Map<string, Linha>();
  for (const [modo] of MODOS) for (const l of montar(modo)) if (!m.has(l.chave)) m.set(l.chave, l);
  return [...m.values()];
})();

const semMovimento = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ArvoreZip() {
  const raiz = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  const [fase, setFase] = useState<'espera' | 'gerando' | 'pronto'>(() => (semMovimento() ? 'pronto' : 'espera'));
  const [gerados, setGerados] = useState(0);
  const [modo, setModo] = useState<Modo>('tipo-mes');
  const [manual, setManual] = useState(0);
  const [estreia, setEstreia] = useState(true);

  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisivel(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // 1) primeira vez na tela: a barra "gera" os PDFs
  useEffect(() => {
    if (visivel && fase === 'espera') setFase('gerando');
  }, [visivel, fase]);
  useEffect(() => {
    if (fase !== 'gerando') return;
    let i = 0;
    const t = setInterval(() => {
      i++;
      setGerados(i);
      if (i >= NOTAS.length) {
        clearInterval(t);
        setTimeout(() => setFase('pronto'), 350);
        setTimeout(() => setEstreia(false), 2200);
      }
    }, 320);
    return () => clearInterval(t);
  }, [fase]);

  // 2) depois, troca de organização sozinha (para quando a pessoa escolhe uma)
  useEffect(() => {
    if (!visivel || fase !== 'pronto' || semMovimento()) return;
    const t = setTimeout(() => {
      setModo((m) => MODOS[(MODOS.findIndex(([k]) => k === m) + 1) % MODOS.length][0]);
    }, manual ? 9000 : 3400);
    return () => clearTimeout(t);
  }, [visivel, fase, modo, manual]);

  const linhas = useMemo(() => montar(modo), [modo]);
  const pos = useMemo(() => new Map(linhas.map((l, i) => [l.chave, { i, nivel: l.nivel, texto: l.texto }])), [linhas]);
  const ultima = useRef(new Map<string, { i: number; nivel: number }>());
  for (const [k, v] of pos) ultima.current.set(k, v);
  const mostrar = fase === 'pronto';

  return (
    <div className={`arvore arvore-viva fase-${fase}${estreia ? ' estreia' : ''}`} ref={raiz} aria-label="Exemplo do conteúdo do ZIP">
      <div className="arvore-topo">
        <span className="ponto" /><span className="ponto" /><span className="ponto" />
        <span className="mono">nfse_11444777000161_2026-12-06.zip</span>
      </div>
      <div className="arvore-modos" role="group" aria-label="Organização das pastas">
        {MODOS.map(([k, t]) => (
          <button key={k} type="button" aria-pressed={modo === k} className={modo === k ? 'ativo' : ''}
            onClick={() => { setModo(k); setManual((x) => x + 1); setFase('pronto'); setEstreia(false); }}>{t}</button>
        ))}
      </div>
      <div className={`arvore-gerando${fase === 'gerando' ? ' ativo' : ''}`} aria-hidden={fase !== 'gerando'}>
        <span>Gerando os PDFs no seu navegador… {gerados} de {NOTAS.length}</span>
        <span className="arvore-trilho"><span style={{ transform: `scaleX(${gerados / NOTAS.length})` }} /></span>
      </div>
      <ul className="mono arvore-lista" style={{ '--linhas': linhas.length } as CSSProperties}>
        {TODAS.map((l, ordem) => {
          const p = pos.get(l.chave);
          const ult = ultima.current.get(l.chave) ?? { i: 0, nivel: l.nivel };
          const i = p?.i ?? ult.i;
          const nivel = p?.nivel ?? ult.nivel;
          const presente = !!p && mostrar;
          return (
            <li key={l.chave} className={`${l.pasta ? 'pasta' : ''}${presente ? ' dentro' : ''}`}
              style={{ '--i': i, '--nivel': nivel, '--entra': ordem } as CSSProperties} aria-hidden={!presente}>
              {l.ext && <span className={`ext ext-${l.ext}`}>{l.ext.toUpperCase()}</span>}
              {l.texto}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
