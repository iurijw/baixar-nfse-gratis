import { useEffect, useState } from 'react';
import DotGrid from './vendor/reactbits/DotGrid';
import { Ferramenta } from './components/Ferramenta';
import { Resultado } from './components/Resultado';
import { Paginas } from './components/Secoes';
import { useConsulta } from './lib/useConsulta';
import { REPOSITORIO } from './config';
import { useTema } from './lib/tema';
import { FaixaUso } from './components/Pix';

export default function App() {
  const c = useConsulta();
  const [saude, setSaude] = useState<{ turnstile: string | null; commit: string; versao: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const { tema, alternar } = useTema();

  useEffect(() => {
    fetch('/api/saude')
      .then((r) => r.json())
      .then(setSaude)
      .catch(() => setSaude(null));
  }, []);

  const rodando = c.fase === 'rodando' || c.fase === 'fila';

  return (
    <>
      <a className="pular" href="#ferramenta">Pular para a consulta</a>
      <header className={`nav${menu ? ' aberto' : ''}`}>
        <div className="wrap nav-linha">
          <a className="marca-site" href="/" aria-label="Baixar NFS-e Grátis, início">
            <span className="marca-simbolo" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" /></svg>
            </span>
            <span>baixar<b>nfse</b>grátis</span>
          </a>
          <nav aria-label="Seções">
            <a href="#como-funciona">Como funciona</a>
            <a href="#arquivos">O que vem no ZIP</a>
            <a href="#seguranca">Segurança</a>
            <a href="#perguntas">Perguntas</a>
            <a href={REPOSITORIO} target="_blank" rel="noreferrer noopener">Código aberto</a>
          </nav>
          <button type="button" className="tema-botao" onClick={alternar} aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} title={tema === 'escuro' ? 'Tema claro' : 'Tema escuro'}>
            {tema === 'escuro' ? (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8Z" /></svg>
            )}
          </button>
          <a className="btn btn-primario btn-nav" href="#ferramenta">Baixar minhas notas</a>
          <button type="button" className="menu-botao" aria-expanded={menu} aria-label={menu ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenu((m) => !m)}>
            <span /><span />
          </button>
        </div>
        {menu && (
          <div className="menu-celular" onClick={() => setMenu(false)}>
            <a href="#como-funciona">Como funciona</a>
            <a href="#arquivos">O que vem no ZIP</a>
            <a href="#seguranca">Segurança</a>
            <a href="#perguntas">Perguntas</a>
            <a href="#doacao">Doação via Pix</a>
            <a href={REPOSITORIO} target="_blank" rel="noreferrer noopener">Código aberto no GitHub</a>
          </div>
        )}
      </header>

      <main>
        <section className="hero" data-enter>
          <div className="hero-fundo" aria-hidden="true">
            <DotGrid key={tema} dotSize={3} gap={22} baseColor={tema === 'escuro' ? '#1a3048' : '#c9d6e2'} activeColor={tema === 'escuro' ? '#5cb8ef' : '#0b4a7a'} proximity={140} fade={0.6} opacity={0.9} intro />
          </div>
          <div className="wrap hero-grade">
            <div className="hero-texto">
              <FaixaUso />
              <p className="sobretitulo entra" style={{ '--i': 0 } as React.CSSProperties}>Notas do Ambiente Nacional · NFS-e padrão nacional</p>
              <h1 className="entra" style={{ '--i': 1 } as React.CSSProperties}>
                Download de NFS-e em lote para empresas e contadores, <em>grátis</em>
              </h1>
              <p className="lead entra" style={{ '--i': 2 } as React.CSSProperties}>
                Use o certificado A1 para baixar o XML, o PDF e uma planilha de todas as notas emitidas e recebidas. Até 10.000 documentos por consulta, e nada fica salvo no nosso servidor.
              </p>
              <ul className="hero-fatos entra" style={{ '--i': 3 } as React.CSSProperties}>
                <li><Check /> Próprio CNPJ ou como procurador</li>
                <li><Check /> ZIP organizado por mês</li>
                <li><Check /> Planilha Excel pronta</li>
              </ul>
            </div>
            <div className="hero-ferramenta entra" style={{ '--i': 2 } as React.CSSProperties}>
              <Ferramenta c={c} sitekey={saude?.turnstile ?? null} />
            </div>
          </div>
        </section>

        {c.res && <Resultado res={c.res} rodando={rodando} />}

        <Paginas />
      </main>

      <footer className="rodape">
        <div className="wrap rodape-grade">
          <div>
            <p className="marca-site"><span>baixar<b>nfse</b>grátis</span></p>
            <p className="quieto">Ferramenta gratuita e de código aberto (AGPL-3.0). Não tem ligação com a Receita Federal nem com o Comitê Gestor da NFS-e.</p>
          </div>
          <div className="rodape-links">
            <a href={REPOSITORIO} target="_blank" rel="noreferrer noopener">Código no GitHub</a>
            <a href="#seguranca">Privacidade e segurança</a>
            <a href="#doacao">Doação via Pix</a>
          </div>
          <p className="quieto rodape-versao">
            Versão {saude?.versao ?? '—'}
            {saude?.commit && (
              <> · publicada do commit <a className="mono" href={`${REPOSITORIO}/commit/${saude.commit}`} target="_blank" rel="noreferrer noopener">{saude.commit.slice(0, 7)}</a></>
            )}
          </p>
        </div>
      </footer>
    </>
  );
}

export function Check() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
  );
}
