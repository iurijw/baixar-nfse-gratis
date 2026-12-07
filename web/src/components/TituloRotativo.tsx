import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Counter from '../vendor/reactbits/Counter';
import { useMetricas } from '../lib/metricas';
import { ModalDoacao, PixLogo } from './Pix';

/** Um trecho da frase: palavras (entram uma a uma) ou um elemento que entra como uma palavra. */
type Trecho = string | { no: ReactNode };

interface Frase {
  id: string;
  ms: number;
  trechos: Trecho[];
}

const reduzido = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Palavras com entrada em cascata (desfoque + subida), no espírito do "split text" do React Bits, mas escrito aqui. */
function Palavras({ trechos }: { trechos: Trecho[] }) {
  let i = 0;
  return (
    <>
      {trechos.map((t, k) =>
        typeof t === 'string' ? (
          <Fragment key={k}>
            {t.split(/(\s+)/).map((p, j) =>
              /^\s+$/.test(p) || !p ? p : <span key={j} className="palavra" style={{ '--p': i++ } as CSSProperties}>{p}</span>,
            )}
          </Fragment>
        ) : (
          <span key={k} className="palavra" style={{ '--p': i++ } as CSSProperties}>{t.no}</span>
        ),
      )}
    </>
  );
}

function Numero({ valor, ativo }: { valor: number; ativo: boolean }) {
  // remonta a cada vez que a frase volta, para os dígitos rolarem de novo a partir do zero
  return (
    <span className="numero-vivo">
      {ativo ? <Counter value={valor} fontSize="1em" fontWeight={650} locale="pt-BR" tabular intro={!reduzido()} /> : valor.toLocaleString('pt-BR')}
    </span>
  );
}

/**
 * Título do topo que alterna entre três frases: o que o site faz, quanto já entregou e o pedido de Pix.
 * A primeira é o h1 de verdade e fica sempre no documento (busca e leitores de tela); as outras ficam inertes
 * enquanto não aparecem. Para com o mouse em cima, com foco dentro, com a aba escondida ou com o modal aberto.
 */
export function TituloRotativo() {
  const m = useMetricas();
  const [pix, setPix] = useState(false);
  const [atual, setAtual] = useState(0);
  const [anterior, setAnterior] = useState<number | null>(null);
  const [pausa, setPausa] = useState(false);
  const [volta, setVolta] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);

  const frases: Frase[] = [
    { id: 'titulo', ms: 7000, trechos: ['Download de NFS-e em lote para empresas e contadores, ', { no: <em>grátis</em> }] },
  ];
  if (m && m.consultas > 0) {
    frases.push({
      id: 'numeros',
      ms: 7000,
      trechos: [
        'Já baixamos ',
        { no: <Numero valor={m.notas} ativo={frases.length === atual} /> },
        ' notas e consultamos o ADN ',
        { no: <Numero valor={m.consultas} ativo={frases.length === atual} /> },
        ' vezes',
      ],
    });
  }
  frases.push({
    id: 'pix',
    ms: 7500,
    trechos: [
      'Poderia ajudar a manter o projeto online? O meu Pix é ',
      { no: (
        <button type="button" className="botao-pix-titulo" onClick={() => setPix(true)}>
          <span className="botao-pix-brilho" aria-hidden="true" />
          <PixLogo tamanho={22} />
          <span>este aqui</span>
        </button>
      ) },
    ],
  });
  const total = frases.length;
  const idx = atual % total;

  const ir = useCallback((n: number) => {
    setAtual((a) => {
      if (n === a) return a;
      setAnterior(a);
      return n;
    });
    setVolta((v) => v + 1);
  }, []);

  const parado = pausa || pix;
  useEffect(() => {
    if (parado || total < 2) return;
    const t = setTimeout(() => ir((idx + 1) % total), frases[idx].ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, parado, total, volta, ir]);

  useEffect(() => {
    const vis = () => setPausa(document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  // a frase que saiu some depois da animação de saída
  useEffect(() => {
    if (anterior === null) return;
    const t = setTimeout(() => setAnterior(null), 520);
    return () => clearTimeout(t);
  }, [anterior, volta]);

  return (
    <div className="titulo-rotativo entra" style={{ '--i': 1 } as CSSProperties}>
      <div
        ref={caixa}
        className="frases"
        onMouseEnter={() => setPausa(true)}
        onMouseLeave={() => setPausa(document.hidden)}
        onFocus={() => setPausa(true)}
        onBlur={(e) => { if (!caixa.current?.contains(e.relatedTarget as Node)) setPausa(false); }}
      >
        {frases.map((f, i) => {
          const estado = i === idx ? 'ativa' : i === anterior ? 'saindo' : 'oculta';
          const Tag = i === 0 ? 'h1' : 'p';
          return (
            <Tag
              key={`${f.id}-${i === idx ? volta : 'x'}`}
              className={`frase frase-${f.id} ${estado}`}
              {...(i !== 0 && i !== idx ? { inert: true, 'aria-hidden': true } : {})}
              aria-live={i !== 0 && i === idx ? 'polite' : undefined}
            >
              <Palavras trechos={f.trechos} />
            </Tag>
          );
        })}
      </div>
      {total > 1 && (
        <div className="frases-marcas" role="group" aria-label="Frases do título">
          {frases.map((f, i) => (
            <button key={f.id} type="button" className={`frase-marca${i === idx ? ' ativa' : ''}${parado ? ' parada' : ''}`}
              aria-label={`Mostrar frase ${i + 1} de ${total}`} aria-current={i === idx} onClick={() => ir(i)}>
              <span key={i === idx ? volta : 'x'} style={{ '--dur-frase': `${f.ms}ms` } as CSSProperties} />
            </button>
          ))}
        </div>
      )}
      <ModalDoacao aberto={pix} aoFechar={() => setPix(false)} />
    </div>
  );
}
