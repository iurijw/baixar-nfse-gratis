import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

let carregando: Promise<void> | null = null;
function carregar(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  carregando ??= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error('turnstile'));
    document.head.appendChild(s);
  });
  return carregando;
}

export function Turnstile({ sitekey, aoValidar }: { sitekey: string; aoValidar: (t: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | null = null;
    let vivo = true;
    carregar()
      .then(() => {
        if (!vivo || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey,
          language: 'pt-br',
          appearance: 'interaction-only',
          callback: (t: string) => aoValidar(t),
          'expired-callback': () => aoValidar(null),
          'error-callback': () => aoValidar(null),
        });
      })
      .catch(() => aoValidar('indisponivel'));
    return () => {
      vivo = false;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [sitekey, aoValidar]);
  return <div ref={ref} className="turnstile" />;
}
