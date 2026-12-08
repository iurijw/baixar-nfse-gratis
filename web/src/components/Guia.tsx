import DotGrid from '../vendor/reactbits/DotGrid';
import { Ferramenta } from './Ferramenta';
import { Resultado } from './Resultado';
import { ConversorPdf } from './ConversorPdf';
import { Doacao } from './Secoes';
import { GUIAS, GUIAS_ATUALIZADO, type Guia } from '../guias';
import type { useConsulta } from '../lib/useConsulta';

type Consulta = ReturnType<typeof useConsulta>;

/** Página de guia: a resposta direta e a ferramenta no topo, o passo a passo e as perguntas embaixo. */
export function PaginaGuia({ guia, c, sitekey, rodando, tema }: {
  guia: Guia; c: Consulta; sitekey: string | null; rodando: boolean; tema: 'claro' | 'escuro';
}) {
  const outros = GUIAS.filter((g) => g.slug !== guia.slug);
  return (
    <>
      <section className="hero hero-guia" data-enter>
        <div className="hero-fundo" aria-hidden="true">
          <DotGrid key={tema} dotSize={3} gap={22} baseColor={tema === 'escuro' ? '#1a3048' : '#c9d6e2'} activeColor={tema === 'escuro' ? '#5cb8ef' : '#0b4a7a'} proximity={140} fade={0.6} opacity={0.9} />
        </div>
        <div className="wrap hero-grade">
          <div className="hero-texto">
            <nav className="trilha entra" aria-label="Você está em" style={{ '--i': 0 } as React.CSSProperties}>
              <a href="/">Início</a> <span aria-hidden="true">/</span> <span aria-current="page">{guia.curto}</span>
            </nav>
            <p className="sobretitulo entra" style={{ '--i': 0 } as React.CSSProperties}>{guia.sobretitulo}</p>
            <h1 className="titulo-guia entra" style={{ '--i': 1 } as React.CSSProperties}>{guia.h1}</h1>
            <p className="lead entra" style={{ '--i': 2 } as React.CSSProperties}><strong>Em resumo:</strong> {guia.resumo}</p>
          </div>
          <div className="hero-ferramenta entra" style={{ '--i': 2 } as React.CSSProperties}>
            {guia.ferramenta === 'pdf' ? <ConversorPdf /> : <Ferramenta c={c} sitekey={sitekey} />}
          </div>
        </div>
      </section>

      {guia.ferramenta === 'consulta' && c.res && <Resultado res={c.res} rodando={rodando} />}

      <section className="secao guia" aria-labelledby="t-passos">
        <div className="wrap guia-grade">
          <article className="guia-texto">
            <h2 id="t-passos">{guia.tituloPassos}</h2>
            <ol className="guia-passos">
              {guia.passos.map(([t, d]) => (
                <li key={t}><strong>{t}.</strong> {d}</li>
              ))}
            </ol>
            {guia.secoes.map((s) => (
              <section key={s.titulo}>
                <h2>{s.titulo}</h2>
                {s.paragrafos?.map((p) => <p key={p}>{p}</p>)}
                {s.lista && <ul>{s.lista.map((i) => <li key={i}>{i}</li>)}</ul>}
              </section>
            ))}
            <section>
              <h2>Perguntas frequentes</h2>
              <div className="perguntas">
                {guia.perguntas.map(([p, r]) => (
                  <details key={p}>
                    <summary>{p}</summary>
                    <p>{r}</p>
                  </details>
                ))}
              </div>
            </section>
            <p className="quieto">Atualizado em <time dateTime={GUIAS_ATUALIZADO}>{GUIAS_ATUALIZADO.split('-').reverse().join('/')}</time>.</p>
          </article>
          <aside className="guia-lado" aria-label="Outros guias">
            <p className="sobretitulo">Veja também</p>
            <ul>
              {outros.map((g) => <li key={g.slug}><a href={`/${g.slug}`}>{g.curto}</a></li>)}
              <li><a href="/">Baixar NFS-e em lote: página inicial</a></li>
            </ul>
          </aside>
        </div>
      </section>

      <Doacao />
    </>
  );
}
