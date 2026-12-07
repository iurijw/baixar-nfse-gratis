const moedaFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numFmt = new Intl.NumberFormat('pt-BR');

export const moeda = (v: number | null | undefined) => (v == null ? '' : moedaFmt.format(v));
export const numero = (v: number) => numFmt.format(v);

export function dataBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : iso;
}

export function quando(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'agora há pouco';
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

export function duracao(seg: number): string {
  if (seg < 60) return `${Math.max(1, Math.round(seg))} s`;
  const m = Math.floor(seg / 60);
  const s = Math.round(seg % 60);
  return s ? `${m} min ${s} s` : `${m} min`;
}

export function hojeArquivo(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface Aviso {
  titulo: string;
  detalhe: string;
}

/** Nota que pede atenção na conferência: líquido diferente do bruto ou IRRF informado. */
export function avisoRetencao(r: { valor_servico: number | null; valor_liquido: number | null; retencao_irrf: number | null; total_retido: number | null }): Aviso | null {
  const partes: string[] = [];
  if (r.retencao_irrf && r.retencao_irrf > 0) partes.push(`IRRF ${moeda(r.retencao_irrf)}`);
  const difere = r.valor_servico != null && r.valor_liquido != null && Math.abs(r.valor_servico - r.valor_liquido) >= 0.005;
  if (difere) partes.push(`líquido ${moeda(r.valor_liquido)} de ${moeda(r.valor_servico)}`);
  if (!partes.length) return null;
  const titulo = r.retencao_irrf && r.retencao_irrf > 0 ? 'IRRF retido' : (r.total_retido ?? 0) > 0 ? 'Com retenção' : 'Líquido ≠ bruto';
  return { titulo, detalhe: partes.join(' · ') };
}
