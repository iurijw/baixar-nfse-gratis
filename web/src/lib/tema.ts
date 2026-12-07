import { useCallback, useEffect, useState } from 'react';

export type Tema = 'claro' | 'escuro';
const CHAVE = 'baixar-nfse-gratis:tema';
const COR_BARRA: Record<Tema, string> = { claro: '#f2f6f9', escuro: '#061321' };

function atual(): Tema {
  return document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro';
}

function aplicar(t: Tema) {
  document.documentElement.dataset.tema = t;
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')?.setAttribute('content', COR_BARRA[t]);
}

/** Tema claro/escuro: segue o sistema até a pessoa escolher; a escolha fica só neste navegador. */
export function useTema() {
  const [tema, setTema] = useState<Tema>(atual);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const seguir = () => {
      if (localStorage.getItem(CHAVE)) return;
      const t: Tema = mq.matches ? 'escuro' : 'claro';
      aplicar(t);
      setTema(t);
    };
    mq.addEventListener('change', seguir);
    return () => mq.removeEventListener('change', seguir);
  }, []);

  const alternar = useCallback(() => {
    const novo: Tema = atual() === 'escuro' ? 'claro' : 'escuro';
    try { localStorage.setItem(CHAVE, novo); } catch { /* modo privado */ }
    const trocar = () => { aplicar(novo); setTema(novo); };
    const doc = document as Document & { startViewTransition?: (f: () => void) => unknown };
    if (doc.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.classList.add('trocando-tema');
      const vt = doc.startViewTransition(trocar) as { finished: Promise<void> };
      vt.finished.finally(() => document.documentElement.classList.remove('trocando-tema'));
    } else trocar();
  }, []);

  return { tema, alternar };
}
