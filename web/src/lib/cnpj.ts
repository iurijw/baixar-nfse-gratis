/** CNPJ numérico ou alfanumérico (a partir de 2026): 12 caracteres [0-9A-Z] + 2 dígitos verificadores. */

export function limpar(v: string): string {
  return v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14);
}

export function mascarar(v: string): string {
  const c = limpar(v);
  const p = [c.slice(0, 2), c.slice(2, 5), c.slice(5, 8), c.slice(8, 12), c.slice(12, 14)];
  let s = p[0];
  if (p[1]) s += '.' + p[1];
  if (p[2]) s += '.' + p[2];
  if (p[3]) s += '/' + p[3];
  if (p[4]) s += '-' + p[4];
  return s;
}

function dv(base: string): string {
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  return r < 2 ? '0' : String(11 - r);
}

export function valido(v: string): boolean {
  const c = limpar(v);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c)) return false;
  if (/^(\d)\1{13}$/.test(c)) return false;
  const d1 = dv(c.slice(0, 12));
  const d2 = dv(c.slice(0, 12) + d1);
  return c.slice(12) === d1 + d2;
}

export function mascararDoc(v: string | null | undefined): string {
  if (!v) return '';
  if (v.length === 11) return `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}`;
  if (v.length === 14) return mascarar(v);
  return v;
}

/** Nome da empresa pela BrasilAPI (pública). Falha em silêncio: o nome é só uma ajuda. */
export async function nomeDaEmpresa(cnpj: string, sinal?: AbortSignal): Promise<string | null> {
  const c = limpar(cnpj);
  if (!/^\d{14}$/.test(c)) return null;
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${c}`, { signal: sinal });
    if (!r.ok) return null;
    const j = await r.json();
    return (j.nome_fantasia || j.razao_social || null) as string | null;
  } catch {
    return null;
  }
}
