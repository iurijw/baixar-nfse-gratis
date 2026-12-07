/** Consulta em stream: uma linha JSON por documento ou progresso (NDJSON). */
import type { Ambiente, ErroApi, Evento, Nota, Resumo, Situacao } from './tipos';

export type Evento_ =
  | { t: 'fila'; posicao: number }
  | { t: 'empresa'; cnpj: string; indice: number; total: number; nsu: number }
  | { t: 'inicio'; cnpj?: string; nsu: number; titular: string }
  | { t: 'nota'; nota: Nota }
  | { t: 'evento'; evento: Evento }
  | { t: 'busca'; cnpj?: string; sondagens: number; de: string; nsu?: number; pronto?: boolean }
  | { t: 'pagina'; cnpj?: string; pagina: number; nsu: number; documentos: number; notas: number; eventos: number }
  | { t: 'fim'; cnpj?: string; motivo: 'fim' | 'limite'; nsu: number; notas: number; eventos: number }
  | { t: 'erro'; cnpj?: string; nsu: number | null; erro: ErroApi };

export interface Pedido {
  arquivo: File;
  senha: string;
  /** Uma empresa, ou várias quando o certificado é procurador delas. */
  cnpjs: string[];
  nsus: number[];
  ambiente: Ambiente;
  pdf: boolean;
  turnstile?: string;
  /** Período de emissão (AAAA-MM-DD). Começando do NSU 0, o servidor acha o NSU de início sozinho. */
  de?: string;
  ate?: string;
}

function bytes(b64: string | null | undefined): Uint8Array | null {
  if (!b64) return null;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function consultar(p: Pedido, aoReceber: (e: Evento_) => void, sinal: AbortSignal): Promise<void> {
  const form = new FormData();
  form.append('certificado', p.arquivo);
  form.append('senha', p.senha);
  form.append('cnpj', p.cnpjs.join(','));
  form.append('nsu', p.nsus.join(','));
  form.append('ambiente', p.ambiente);
  form.append('pdf', String(p.pdf));
  if (p.turnstile) form.append('turnstile', p.turnstile);
  if (p.de) form.append('de', p.de);
  if (p.ate) form.append('ate', p.ate);

  let resp: Response;
  try {
    resp = await fetch('/api/consultas', { method: 'POST', body: form, signal: sinal });
  } catch (e) {
    if (sinal.aborted) return;
    aoReceber({ t: 'erro', nsu: null, erro: { tipo: 'rede', resumo: 'Sem conexão com o servidor.', mensagens: [
      { descricao: 'Confira a internet e tente de novo.' }] } });
    return;
  }
  if (!resp.ok || !resp.body) {
    let erro: ErroApi = { tipo: 'http', resumo: `O servidor respondeu ${resp.status}.`, mensagens: [] };
    try {
      erro = (await resp.json()).erro ?? erro;
    } catch {
      /* corpo não é JSON */
    }
    aoReceber({ t: 'erro', nsu: null, erro });
    return;
  }

  const leitor = resp.body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = '';
  let terminou = false;
  try {
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      resto += value;
      let i: number;
      while ((i = resto.indexOf('\n')) >= 0) {
        const linha = resto.slice(0, i).trim();
        resto = resto.slice(i + 1);
        if (!linha) continue;
        const j = JSON.parse(linha);
        if (j.t === 'doc') {
          const resumo = j.resumo as Resumo;
          aoReceber({ t: 'nota', nota: { cnpj: j.cnpj ?? p.cnpjs[0], nsu: j.nsu, chave: j.chave, resumo, xml: bytes(j.xml)!, pdf: bytes(j.pdf) } });
        } else if (j.t === 'evento') {
          aoReceber({ t: 'evento', evento: { cnpj: j.cnpj ?? p.cnpjs[0], nsu: j.nsu, chave: j.chave, evento: j.evento,
            situacao: (j.situacao as Situacao | null) ?? null, xml: bytes(j.xml) } });
        } else {
          if (j.t === 'fim' || j.t === 'erro') terminou = true;
          aoReceber(j as Evento_);
        }
      }
    }
  } catch (e) {
    if (sinal.aborted) return;
    aoReceber({ t: 'erro', nsu: null, erro: { tipo: 'rede', resumo: 'A conexão caiu no meio da consulta.',
      mensagens: [{ descricao: 'O que já chegou continua aqui. Use "Retomar" para continuar de onde parou.' }] } });
    return;
  }
  if (!terminou && !sinal.aborted) {
    aoReceber({ t: 'erro', nsu: null, erro: { tipo: 'rede', resumo: 'A consulta terminou antes do fim.',
      mensagens: [{ descricao: 'O que já chegou continua aqui. Use "Retomar" para continuar de onde parou.' }] } });
  }
}

export async function refazerPdf(xml: Uint8Array, marca: Situacao): Promise<Uint8Array | null> {
  let bin = '';
  for (let i = 0; i < xml.length; i++) bin += String.fromCharCode(xml[i]);
  try {
    const r = await fetch('/api/danfse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml: btoa(bin), marca }),
    });
    if (!r.ok) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch {
    return null;
  }
}
