/** O que o site lembra fica só neste navegador (localStorage). O servidor não guarda nada. */
import type { Ambiente } from './tipos';

export interface EmpresaSalva {
  cnpj: string;
  nome: string | null;
  apelido?: string | null;
  ultimoNsu: Partial<Record<Ambiente, number>>;
  ultimaConsulta: number;
  notas: number;
}

interface Dados {
  versao: 1;
  empresas: Record<string, EmpresaSalva>;
}

const CHAVE = 'baixar-nfse-gratis:v1';

function ler(): Dados {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (d && d.versao === 1 && d.empresas) return d as Dados;
  } catch {
    /* ignora dado corrompido */
  }
  return { versao: 1, empresas: {} };
}

function gravar(d: Dados) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(d));
  } catch {
    /* navegador sem espaço ou modo privado */
  }
  window.dispatchEvent(new Event('bnfse:empresas'));
}

export function empresas(): EmpresaSalva[] {
  return Object.values(ler().empresas).sort((a, b) => b.ultimaConsulta - a.ultimaConsulta);
}

export function empresa(cnpj: string): EmpresaSalva | null {
  return ler().empresas[cnpj] ?? null;
}

export function registrar(cnpj: string, amb: Ambiente, nsu: number, novasNotas: number, nome?: string | null) {
  const d = ler();
  const atual = d.empresas[cnpj] ?? { cnpj, nome: null, ultimoNsu: {}, ultimaConsulta: 0, notas: 0 };
  atual.ultimoNsu[amb] = Math.max(atual.ultimoNsu[amb] ?? 0, nsu);
  atual.ultimaConsulta = Date.now();
  atual.notas += novasNotas;
  if (nome) atual.nome = nome;
  d.empresas[cnpj] = atual;
  gravar(d);
}

export function nomear(cnpj: string, nome: string | null) {
  const d = ler();
  if (d.empresas[cnpj] && nome) {
    d.empresas[cnpj].nome = nome;
    gravar(d);
  }
}

export function esquecer(cnpj?: string) {
  if (!cnpj) {
    localStorage.removeItem(CHAVE);
    window.dispatchEvent(new Event('bnfse:empresas'));
    return;
  }
  const d = ler();
  delete d.empresas[cnpj];
  gravar(d);
}

export function exportarHistorico(): string {
  return JSON.stringify(ler(), null, 2);
}

/** Importa o histórico exportado ou o consulta.json que vai dentro de cada ZIP. */
export function importar(texto: string): number {
  const j = JSON.parse(texto);
  const d = ler();
  let n = 0;
  if (j?.versao === 1 && j.empresas) {
    for (const e of Object.values(j.empresas) as EmpresaSalva[]) {
      const atual = d.empresas[e.cnpj];
      d.empresas[e.cnpj] = atual
        ? {
            ...atual,
            ultimoNsu: {
              producao: Math.max(atual.ultimoNsu.producao ?? 0, e.ultimoNsu.producao ?? 0),
              homologacao: Math.max(atual.ultimoNsu.homologacao ?? 0, e.ultimoNsu.homologacao ?? 0),
            },
            nome: atual.nome || e.nome,
          }
        : e;
      n++;
    }
  } else if (j?.origem === 'baixarnfsegratis.com' && (Array.isArray(j.empresas) || j.cnpj)) {
    // consulta.json de dentro do ZIP: uma empresa (antigo) ou a lista de empresas do lote
    const amb: Ambiente = j.ambiente === 'homologacao' ? 'homologacao' : 'producao';
    const lista: Array<{ cnpj: string; nome?: string | null; ultimo_nsu: number }> = Array.isArray(j.empresas) ? j.empresas : [j];
    for (const e of lista) {
      if (!e?.cnpj || typeof e.ultimo_nsu !== 'number') continue;
      const atual = d.empresas[e.cnpj] ?? { cnpj: e.cnpj, nome: e.nome ?? null, ultimoNsu: {}, ultimaConsulta: 0, notas: 0 };
      atual.ultimoNsu[amb] = Math.max(atual.ultimoNsu[amb] ?? 0, e.ultimo_nsu);
      atual.ultimaConsulta = Math.max(atual.ultimaConsulta, Date.parse(j.consultado_em) || Date.now());
      d.empresas[e.cnpj] = atual;
      n++;
    }
    if (!n) throw new Error('Arquivo não reconhecido.');
  } else {
    throw new Error('Arquivo não reconhecido.');
  }
  gravar(d);
  return n;
}
