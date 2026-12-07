/** ZIP (XML + PDF), planilha Excel e CSV, montados no navegador. */
import { Zip, ZipPassThrough, ZipDeflate, strToU8 } from 'fflate';
import writeXlsxFile from 'write-excel-file/universal-single-thread';
import type { Row } from 'write-excel-file/universal-single-thread';
import type { Ambiente, Evento, Nota } from './tipos';
import { avisoRetencao, hojeArquivo } from './formatar';

const PASTA: Record<string, string> = { emitida: 'emitidas', recebida: 'recebidas', intermediada: 'intermediadas', outra: 'outras' };
const SITUACAO: Record<string, string> = { autorizada: 'Autorizada', cancelada: 'Cancelada', substituida: 'Substituída' };
const PAPEL: Record<string, string> = { emitida: 'Emitida', recebida: 'Recebida', intermediada: 'Intermediada', outra: 'Outra' };

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function seguro(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').slice(0, 60);
}

function parceiro(n: Nota): [string | null, string | null] {
  const r = n.resumo;
  return r.papel === 'emitida' ? [r.tomador_nome, r.tomador_doc] : [r.prestador_nome, r.prestador_doc];
}

export function nomeBase(n: Nota, o: OpcoesZip): string {
  const r = n.resumo;
  if (o.nome === 'chave') return seguro(n.chave);
  const [nome, doc] = parceiro(n);
  if (o.nome === 'numero-nome') return seguro(`NFSe_${r.numero ?? 's-n'}_${nome ?? doc ?? n.chave.slice(-8)}`);
  return seguro(`NFSe_${r.numero ?? 's-n'}_${doc ?? n.chave.slice(-8)}`);
}

export type Organizacao = 'tipo-mes' | 'mes-tipo' | 'mes' | 'parceiro' | 'tipo' | 'plana';

export interface OpcoesZip {
  organizacao: Organizacao;
  /** Data que decide o mês da pasta. */
  data: 'competencia' | 'emissao';
  nome: 'numero-doc' | 'numero-nome' | 'chave';
  pdf: boolean;
  /** XML e PDF em subpastas separadas (xml/ e pdf/) dentro de cada pasta. */
  separar: boolean;
  /** Canceladas e substituídas numa pasta à parte. */
  canceladasAParte: boolean;
  planilha: boolean;
}

export const OPCOES_PADRAO: OpcoesZip = {
  organizacao: 'tipo-mes', data: 'competencia', nome: 'numero-doc', pdf: true, separar: false, canceladasAParte: false, planilha: true,
};

export const ORGANIZACOES: Array<[Organizacao, string, string]> = [
  ['tipo-mes', 'Tipo e mês', 'emitidas/2026-08/'],
  ['mes-tipo', 'Mês e tipo', '2026-08/emitidas/'],
  ['mes', 'Só por mês', '2026-08/'],
  ['parceiro', 'Por cliente e fornecedor', 'emitidas/CLIENTE_LTDA/'],
  ['tipo', 'Só por tipo', 'emitidas/'],
  ['plana', 'Tudo numa pasta', '/'],
];

function mesDe(n: Nota, o: OpcoesZip): string {
  const r = n.resumo;
  const d = o.data === 'emissao' ? r.emissao || r.competencia : r.competencia || r.emissao;
  return (d || '0000-00').slice(0, 7);
}

/** Pasta da nota (sem a da empresa), terminando em "/" ou vazia. */
export function pastaDaNota(n: Nota, o: OpcoesZip): string {
  const tipo = PASTA[n.resumo.papel];
  const mes = mesDe(n, o);
  const partes: string[] = [];
  if (o.canceladasAParte && n.resumo.situacao !== 'autorizada') partes.push(n.resumo.situacao === 'cancelada' ? 'canceladas' : 'substituidas');
  if (o.organizacao === 'tipo-mes') partes.push(tipo, mes);
  else if (o.organizacao === 'mes-tipo') partes.push(mes, tipo);
  else if (o.organizacao === 'mes') partes.push(mes);
  else if (o.organizacao === 'tipo') partes.push(tipo);
  else if (o.organizacao === 'parceiro') {
    const [nome, doc] = parceiro(n);
    partes.push(tipo, seguro(nome ? `${nome}_${doc ?? ''}` : doc ?? 'sem_identificacao'));
  }
  return partes.length ? `${partes.join('/')}/` : '';
}

export interface EmpresaZip {
  cnpj: string;
  nome: string | null;
  nsuInicial: number;
  ultimoNsu: number;
}

export interface Consulta {
  ambiente: Ambiente;
  empresas: EmpresaZip[];
}

/** Nome por CNPJ consultado: só preenchido quando a exportação junta várias empresas. */
export type Empresas = Map<string, string | null>;

function pastaEmpresa(cnpj: string, nome: string | null | undefined) {
  return seguro(nome ? `${cnpj}_${nome}` : cnpj);
}

export type Progresso = { fase: 'pdf' | 'zip'; feitos: number; total: number };

export async function gerarZip(notas: Nota[], eventos: Evento[], c: Consulta, o: OpcoesZip = OPCOES_PADRAO,
  aoAvancar?: (p: Progresso) => void, sinal?: AbortSignal): Promise<Blob> {
  const varias = c.empresas.length > 1;
  const nomes: Empresas = new Map(c.empresas.map((e) => [e.cnpj, e.nome]));
  const raiz = (cnpj: string) => (varias ? `${pastaEmpresa(cnpj, nomes.get(cnpj))}/` : '');

  // PDFs gerados aqui no navegador, em paralelo, com a marca d'água das canceladas e substituídas
  let pdfs: Array<Uint8Array | null> = [];
  if (o.pdf && notas.length) {
    const { gerarPdfs } = await import('./danfse');
    aoAvancar?.({ fase: 'pdf', feitos: 0, total: notas.length });
    pdfs = await gerarPdfs(
      notas.map((n) => ({ xml: n.xml, marca: n.resumo.situacao === 'autorizada' ? null : n.resumo.situacao })),
      (feitos, total) => aoAvancar?.({ fase: 'pdf', feitos, total }),
      sinal,
    );
    if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
  }
  aoAvancar?.({ fase: 'zip', feitos: 0, total: notas.length });

  const partes: Uint8Array[] = [];
  let fim!: () => void;
  let falha!: (e: Error) => void;
  const pronto = new Promise<void>((res, rej) => {
    fim = res;
    falha = rej;
  });
  const zip = new Zip((err, dado, final) => {
    if (err) return falha(err);
    partes.push(dado);
    if (final) fim();
  });
  const usados = new Set<string>();
  const add = (nome: string, conteudo: Uint8Array, comprimir: boolean) => {
    let n = nome;
    for (let i = 2; usados.has(n); i++) n = nome.replace(/(\.[a-z]+)$/, `_${i}$1`);
    usados.add(n);
    const f = comprimir ? new ZipDeflate(n, { level: 6 }) : new ZipPassThrough(n);
    zip.add(f);
    f.push(conteudo, true);
  };

  for (let i = 0; i < notas.length; i++) {
    const n = notas[i];
    const pasta = `${raiz(n.cnpj)}${pastaDaNota(n, o)}`;
    const base = nomeBase(n, o);
    add(`${pasta}${o.separar ? 'xml/' : ''}${base}.xml`, n.xml, true);
    const pdf = pdfs[i];
    if (pdf) add(`${pasta}${o.separar ? 'pdf/' : ''}${base}.pdf`, pdf, false);
    // de tempos em tempos devolve o controle à página (a barra de progresso continua viva)
    if (i % 200 === 199) {
      aoAvancar?.({ fase: 'zip', feitos: i + 1, total: notas.length });
      await new Promise((r) => setTimeout(r));
    }
  }
  for (const e of eventos) {
    if (e.xml) add(`${raiz(e.cnpj)}eventos/${seguro(`${e.evento || 'evento'}_${e.chave ?? e.nsu}`)}.xml`, e.xml, true);
  }
  if (o.planilha && notas.length) {
    const xlsx = await gerarPlanilha(notas, varias ? nomes : undefined);
    add(`planilha_${varias ? `${c.empresas.length}_empresas` : c.empresas[0].cnpj}.xlsx`, new Uint8Array(await xlsx.arrayBuffer()), false);
  }
  add(
    'consulta.json',
    strToU8(
      JSON.stringify(
        {
          origem: 'baixarnfsegratis.com',
          ...(varias ? {} : { cnpj: c.empresas[0].cnpj, nome: c.empresas[0].nome, nsu_inicial: c.empresas[0].nsuInicial, ultimo_nsu: c.empresas[0].ultimoNsu }),
          ambiente: c.ambiente,
          empresas: c.empresas.map((e) => ({ cnpj: e.cnpj, nome: e.nome, nsu_inicial: e.nsuInicial, ultimo_nsu: e.ultimoNsu,
            notas: notas.filter((n) => n.cnpj === e.cnpj).length })),
          notas: notas.length,
          eventos: eventos.length,
          consultado_em: new Date().toISOString(),
          dica: 'Arraste este arquivo para o site para continuar a próxima consulta deste NSU.',
        },
        null,
        2,
      ),
    ),
    true,
  );
  zip.end();
  await pronto;
  return new Blob(partes as BlobPart[], { type: 'application/zip' });
}

export function nomeZip(cnpjs: string[]) {
  return `nfse_${cnpjs.length > 1 ? `${cnpjs.length}_empresas` : cnpjs[0]}_${hojeArquivo()}.zip`;
}

type Coluna = [string, (n: Nota) => string | number | boolean | null | undefined, number, string?];

const COLUNAS: Coluna[] = [
  ['Situação', (n) => SITUACAO[n.resumo.situacao], 12],
  ['Aviso', (n) => { const a = avisoRetencao(n.resumo); return a ? `${a.titulo}: ${a.detalhe}` : null; }, 30],
  ['Tipo', (n) => PAPEL[n.resumo.papel], 11],
  ['Número', (n) => (n.resumo.numero ? Number(n.resumo.numero) : null), 10],
  ['Emissão', (n) => n.resumo.emissao?.slice(0, 10), 12],
  ['Competência', (n) => n.resumo.competencia, 12],
  ['Processamento', (n) => n.resumo.processamento?.slice(0, 10), 13],
  ['CNPJ/CPF do prestador', (n) => n.resumo.prestador_doc, 20],
  ['Prestador', (n) => n.resumo.prestador_nome, 34],
  ['Município do prestador', (n) => n.resumo.prestador_municipio, 20],
  ['CNPJ/CPF do tomador', (n) => n.resumo.tomador_doc, 20],
  ['Tomador', (n) => n.resumo.tomador_nome, 34],
  ['Município de incidência', (n) => n.resumo.municipio_incidencia, 20],
  ['Código do serviço', (n) => n.resumo.codigo_servico, 12],
  ['Serviço', (n) => n.resumo.servico, 34],
  ['Descrição', (n) => n.resumo.descricao, 48],
  ['Valor do serviço', (n) => n.resumo.valor_servico, 14, '#,##0.00'],
  ['Desconto incondicionado', (n) => n.resumo.desconto_incondicionado, 12, '#,##0.00'],
  ['Base de cálculo', (n) => n.resumo.base_calculo, 14, '#,##0.00'],
  ['Alíquota ISS (%)', (n) => n.resumo.aliquota_iss, 10, '0.00'],
  ['ISS', (n) => n.resumo.valor_iss, 12, '#,##0.00'],
  ['ISS retido', (n) => (n.resumo.iss_retido ? 'Sim' : 'Não'), 9],
  ['IRRF', (n) => n.resumo.retencao_irrf, 11, '#,##0.00'],
  ['CSLL', (n) => n.resumo.retencao_csll, 11, '#,##0.00'],
  ['INSS', (n) => n.resumo.retencao_inss, 11, '#,##0.00'],
  ['PIS', (n) => n.resumo.valor_pis, 11, '#,##0.00'],
  ['COFINS', (n) => n.resumo.valor_cofins, 11, '#,##0.00'],
  ['Total retido', (n) => n.resumo.total_retido, 12, '#,##0.00'],
  ['Total retido informado na nota', (n) => n.resumo.total_retido_nota, 14, '#,##0.00'],
  ['Valor líquido', (n) => n.resumo.valor_liquido, 14, '#,##0.00'],
  ['IBS', (n) => n.resumo.valor_ibs, 11, '#,##0.00'],
  ['CBS', (n) => n.resumo.valor_cbs, 11, '#,##0.00'],
  ['Simples Nacional', (n) => (n.resumo.simples_nacional ? 'Sim' : 'Não'), 10],
  ['Chave de acesso', (n) => n.chave, 54],
  ['NSU', (n) => n.nsu, 10],
];

function colunas(empresas?: Empresas): Coluna[] {
  if (!empresas) return COLUNAS;
  return [['CNPJ consultado', (n) => n.cnpj, 18], ['Empresa consultada', (n) => empresas.get(n.cnpj) ?? null, 30], ...COLUNAS];
}

function linhasNotas(notas: Nota[], empresas?: Empresas): Row[] {
  const cols = colunas(empresas);
  const cab: Row = cols.map(([t]) => ({ value: t, fontWeight: 'bold' as const }));
  const corpo: Row[] = notas.map((n) =>
    cols.map(([, f, , fmt]) => {
      const v = f(n);
      if (v == null || v === '') return null;
      if (typeof v === 'number') return { value: v, type: Number, ...(fmt ? { format: fmt } : {}) };
      return { value: String(v), type: String };
    }),
  );
  return [cab, ...corpo];
}

function linhasResumo(notas: Nota[], empresas?: Empresas): Row[] {
  const mes = (n: Nota) => mesDe(n, OPCOES_PADRAO);
  const meses = new Map<string, { e: number; ev: number; r: number; rv: number; c: number }>();
  for (const n of notas) {
    const m = empresas ? `${n.cnpj}\t${mes(n)}` : mes(n);
    const x = meses.get(m) ?? { e: 0, ev: 0, r: 0, rv: 0, c: 0 };
    if (n.resumo.situacao !== 'autorizada') x.c++;
    else if (n.resumo.papel === 'emitida') {
      x.e++;
      x.ev += n.resumo.valor_servico ?? 0;
    } else if (n.resumo.papel === 'recebida') {
      x.r++;
      x.rv += n.resumo.valor_servico ?? 0;
    }
    meses.set(m, x);
  }
  const b = (value: string) => ({ value, fontWeight: 'bold' as const });
  const din = (v: number) => ({ value: v, type: Number, format: '#,##0.00' });
  if (empresas) {
    const cabE: Row = [b('CNPJ consultado'), b('Empresa'), b('Mês (competência)'), b('Emitidas'), b('Valor emitido'), b('Recebidas'), b('Valor recebido'), b('Canceladas ou substituídas')];
    return [cabE, ...[...meses.entries()].sort().map(([k, x]) => {
      const [cnpj, m] = k.split('\t');
      return [cnpj, empresas.get(cnpj) ?? '', m, x.e, din(x.ev), x.r, din(x.rv), x.c] as Row;
    })];
  }
  const cab: Row = [b('Mês (competência)'), b('Emitidas'), b('Valor emitido'), b('Recebidas'), b('Valor recebido'), b('Canceladas ou substituídas')];
  return [cab, ...[...meses.entries()].sort().map(([m, x]) => [m, x.e, din(x.ev), x.r, din(x.rv), x.c] as Row)];
}

export async function gerarPlanilha(notas: Nota[], empresas?: Empresas): Promise<Blob> {
  const larg = [{ width: 18 }, { width: 10 }, { width: 16 }, { width: 10 }, { width: 16 }, { width: 24 }];
  return writeXlsxFile([
    { data: linhasNotas(notas, empresas), sheet: 'Notas', columns: colunas(empresas).map(([, , w]) => ({ width: w })), stickyRowsCount: 1 },
    { data: linhasResumo(notas, empresas), sheet: 'Resumo por mês', columns: empresas ? [{ width: 18 }, { width: 30 }, ...larg] : larg, stickyRowsCount: 1 },
  ]).toBlob();
}

export function gerarCsv(notas: Nota[], empresas?: Empresas): Blob {
  const cols = colunas(empresas);
  const esc = (v: unknown) => {
    if (v == null) return '';
    const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const linhas = [cols.map(([t]) => t).join(';'), ...notas.map((n) => cols.map(([, f]) => esc(f(n))).join(';'))];
  return new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
