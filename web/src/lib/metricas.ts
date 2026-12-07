import { useEffect, useState } from 'react';

export interface Metricas {
  consultas: number;
  notas: number;
}

let pedido: Promise<Metricas | null> | null = null;

/** Totais públicos do site (só dois números somados, sem dado de ninguém). Uma busca por página. */
export function useMetricas(): Metricas | null {
  const [m, setM] = useState<Metricas | null>(null);
  useEffect(() => {
    pedido ??= fetch('/api/metricas')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.notas === 'number' && typeof j.consultas === 'number' ? (j as Metricas) : null))
      .catch(() => null);
    let vivo = true;
    void pedido.then((x) => vivo && setM(x));
    return () => { vivo = false; };
  }, []);
  return m;
}
