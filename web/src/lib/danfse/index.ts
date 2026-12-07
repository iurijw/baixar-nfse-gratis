/** Gera os DANFSe no navegador, em Web Workers (um por núcleo, até 4), sem travar a página. */
import type { Marca } from './render';

export interface PedidoPdf {
  xml: Uint8Array;
  marca: Marca;
}

type Pendente = { resolve: (pdf: Uint8Array | null) => void };

/**
 * Devolve os PDFs na mesma ordem dos pedidos (null quando um XML não pôde ser lido).
 * `aoAvancar(feitos, total)` é chamado a cada PDF pronto.
 */
export async function gerarPdfs(pedidos: PedidoPdf[], aoAvancar?: (feitos: number, total: number) => void,
  sinal?: AbortSignal): Promise<Array<Uint8Array | null>> {
  const total = pedidos.length;
  const saida: Array<Uint8Array | null> = new Array(total).fill(null);
  if (!total) return saida;
  const qtd = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, total));
  const workers = Array.from({ length: qtd }, () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  const pendentes = new Map<number, Pendente>();
  for (const w of workers) {
    w.onmessage = (e: MessageEvent<{ id: number; pdf?: Uint8Array; erro?: string }>) => {
      const p = pendentes.get(e.data.id);
      pendentes.delete(e.data.id);
      if (e.data.erro) console.warn('DANFSe não gerado:', e.data.erro);
      p?.resolve(e.data.pdf ?? null);
    };
  }
  let proximo = 0;
  let feitos = 0;
  const pedir = (w: Worker, id: number) =>
    new Promise<Uint8Array | null>((resolve) => {
      pendentes.set(id, { resolve });
      w.postMessage({ id, xml: pedidos[id].xml, marca: pedidos[id].marca });
    });
  try {
    await Promise.all(workers.map(async (w) => {
      while (proximo < total && !sinal?.aborted) {
        const id = proximo++;
        saida[id] = await pedir(w, id);
        feitos++;
        aoAvancar?.(feitos, total);
      }
    }));
  } finally {
    for (const w of workers) w.terminate();
  }
  return saida;
}
