/// <reference lib="webworker" />
import { gerarDanfse, type Marca } from './render';

const dec = new TextDecoder();

self.onmessage = (e: MessageEvent<{ id: number; xml: Uint8Array; marca: Marca }>) => {
  const { id, xml, marca } = e.data;
  try {
    const pdf = gerarDanfse(dec.decode(xml), marca);
    (self as unknown as Worker).postMessage({ id, pdf }, [pdf.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, erro: err instanceof Error ? err.message : String(err) });
  }
};
