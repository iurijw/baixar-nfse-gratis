/**
 * DANFSe v2.0 conforme NT SE/CGNFS-e nº 008/2026 v1.02, gerado no navegador.
 *
 * Mesmo layout do gerador em Python que rodava no servidor (coordenadas em cm a partir do canto superior esquerdo,
 * tiradas do item 2.4.5 da NT; disposição dos campos do Anexo I). Blocos sem dados viram a frase padrão (item 2.3) e o
 * espaço liberado vai para a Descrição do Serviço. Rótulos e conteúdo em Helvetica (métricas da Arial).
 */
import qrcode from 'qrcode-generator';
import { TABELAS } from './dados';
import MUNICIPIOS from './municipios.json';
import { A4_A, A4_L, CM, Pagina, largura, type Cmyk, type Fonte } from './pdf';
import { NFSeDoc } from './xml';

const ESQ = 0.3;
const LARG = 20.4;
const DIR = ESQ + LARG;
const COL = [0.3, 5.41, 10.51, 15.62];
const W1 = 5.09;
const W2 = 10.19;
const PAD = 0.07;
const FIM_PAGINA = 28.77;
const ALTURA_BLOCO_SUPRIMIDO = 0.4;

const PRETO: Cmyk = [0, 0, 0, 1];
const CINZA_5: Cmyk = [0, 0, 0, 0.05];
const CINZA_35: Cmyk = [0, 0, 0, 0.35];
const VERMELHO: Cmyk = [0, 1, 1, 0];

const ROTULO: Fonte = 'F1';
const NEGRITO: Fonte = 'F2';
const CONTEUDO: Fonte = 'F1';

const URL_CONSULTA = 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=';
const CRIADOR = 'BaixarNFSeGratis_0.1.0';
const TEXTO_QR =
  'A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ' +
  'ou pela consulta da chave de acesso no portal nacional da NFS-e';

type V = string | null | undefined;

// --- formatação ---------------------------------------------------------------------

function dec(v: V): number | null {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function duasCasas(x: number): string {
  return (Math.round((x + Math.sign(x) * 1e-9) * 100) / 100).toFixed(2);
}

export function moeda(v: V | number): string {
  const d = typeof v === 'number' ? v : dec(v);
  if (d == null) return '-';
  const [int, fr] = duasCasas(Math.abs(d)).split('.');
  return `R$ ${d < 0 ? '-' : ''}${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${fr}`;
}

function pct(v: V): string {
  const d = dec(v);
  return d == null ? '-' : `${duasCasas(d).replace('.', ',')}%`;
}

function dataBr(v: V): string {
  if (!v) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

function dataHoraBr(v: V): string {
  if (!v) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(v);
  if (!m) return v;
  return `${m[3]}/${m[2]}/${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}`;
}

const cep = (v: V) => (!v ? null : v.length === 8 ? `${v.slice(0, 2)}.${v.slice(2, 5)}-${v.slice(5)}` : v);

function fone(v: V): string | null {
  if (!v) return null;
  if (v.length === 10) return `(${v.slice(0, 2)}) ${v.slice(2, 6)}-${v.slice(6)}`;
  if (v.length === 11) return `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
  return v;
}

const codTribNac = (v: V) => (v && v.length === 6 ? `${v.slice(0, 2)}.${v.slice(2, 4)}.${v.slice(4)}` : v ?? null);
const codNbs = (v: V) => (v && v.length === 9 ? `${v[0]}.${v.slice(1, 5)}.${v.slice(5, 7)}.${v.slice(7)}` : v ?? null);

function juntar(partes: V[], sep = ' / '): string | null {
  const p = partes.filter((x): x is string => !!x);
  return p.length ? p.join(sep) : null;
}

function documento(v: V): string {
  const s = (v ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (s.length === 14) return `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12)}`;
  if (s.length === 11) return `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}`;
  return s;
}

function descricao(tabela: string, codigo: V): string | null {
  if (codigo == null) return null;
  return TABELAS[tabela]?.[codigo] ?? codigo;
}

function municipio(c: V): [string, string] | null {
  if (!c) return null;
  const m = (MUNICIPIOS as Record<string, string>)[c];
  if (!m) return null;
  const [nome, uf] = m.split('|');
  return [nome, uf];
}

function municipioUf(c: V): string | null {
  const m = municipio(c);
  return m ? `${m[0]} / ${m[1]}` : null;
}

// --- estrutura de layout --------------------------------------------------------------

interface Celula {
  col: number;
  span: number;
  rotulo: string | null;
  valor: V;
  destaque?: boolean;
  sombra?: boolean;
  multilinha?: boolean;
}

interface Linha {
  altura: number;
  celulas: Celula[];
  suprimivel?: boolean;
}

interface Bloco {
  titulo: string;
  linhas: Linha[];
  frase?: string | null;
  alturaNominal?: number | null;
}

const cel = (col: number, span: number, rotulo: string | null, valor: V, extra: Partial<Celula> = {}): Celula =>
  ({ col, span, rotulo, valor, ...extra });

const vazia = (l: Linha) => l.celulas.every((c) => c.valor == null || c.valor === '' || c.valor === '-');

const ptCm = (pt: number) => (pt / 72) * 2.54;

// --- desenho ----------------------------------------------------------------------------

class Desenho {
  constructor(readonly p: Pagina) {}

  static ry(yCm: number): number {
    return A4_A - yCm * CM;
  }

  ajustar(texto: string, fonte: Fonte, tam: number, largCm: number): string {
    const max = largCm * CM;
    if (largura(texto, fonte, tam) <= max) return texto;
    let t = texto;
    while (t && largura(t + '...', fonte, tam) > max) t = t.slice(0, -1);
    return t.trimEnd() + '...';
  }

  quebrar(texto: string, fonte: Fonte, tam: number, largCm: number): string[] {
    const max = largCm * CM;
    const linhas: string[] = [];
    for (const par of texto.split('\n')) {
      let atual = '';
      for (let p of par.split(' ')) {
        const cand = atual ? `${atual} ${p}` : p;
        if (largura(cand, fonte, tam) <= max) {
          atual = cand;
          continue;
        }
        if (atual) linhas.push(atual);
        while (largura(p, fonte, tam) > max) {
          let corte = p.length;
          while (corte > 1 && largura(p.slice(0, corte), fonte, tam) > max) corte--;
          linhas.push(p.slice(0, corte));
          p = p.slice(corte);
        }
        atual = p;
      }
      linhas.push(atual);
    }
    return linhas;
  }

  texto(x: number, yBase: number, s: string, fonte: Fonte, tam: number, larg?: number, cor: Cmyk = PRETO) {
    const t = larg != null ? this.ajustar(s, fonte, tam, larg) : s;
    this.p.cor(cor);
    this.p.texto(x * CM, Desenho.ry(yBase), t, fonte, tam);
  }

  centro(x: number, larg: number, yBase: number, s: string, fonte: Fonte, tam: number, cor: Cmyk = PRETO) {
    this.p.cor(cor);
    this.p.texto((x + larg / 2) * CM - largura(s, fonte, tam) / 2, Desenho.ry(yBase), s, fonte, tam);
  }

  sombra(x: number, y: number, larg: number, alt: number) {
    this.p.cor(CINZA_5);
    this.p.retangulo(x * CM, Desenho.ry(y + alt), larg * CM, alt * CM, 'f');
  }

  linhaH(y: number) {
    this.p.linha(ESQ * CM, Desenho.ry(y), DIR * CM, Desenho.ry(y), 0.5, PRETO);
  }
}

export class GeradorDanfse {
  private v: (c: string) => string | null;
  private d: (c: string) => string | null;

  constructor(private doc: NFSeDoc, private marca: string | null = null) {
    this.v = (c) => doc.t(c);
    this.d = (c) => doc.dps(c);
  }

  private pessoa(base: string, comIm = true): Linha[] {
    const d = this.d;
    const doc = d(`${base}/CNPJ`) || d(`${base}/CPF`) || d(`${base}/NIF`);
    const cMun = d(`${base}/end/endNac/cMun`);
    const mun = cMun ? municipioUf(cMun) : d(`${base}/end/endExt/xCidade`);
    const codCep = juntar([cMun, cep(d(`${base}/end/endNac/CEP`))]) || juntar([null, d(`${base}/end/endExt/cEndPost`)]);
    const endereco = juntar([d(`${base}/end/xLgr`), d(`${base}/end/nro`), d(`${base}/end/xCpl`), d(`${base}/end/xBairro`)], ', ');
    const r1 = [cel(1, 1, 'CNPJ / CPF / NIF', doc && (doc.length === 11 || doc.length === 14) ? documento(doc) : doc)];
    if (comIm) r1.push(cel(2, 1, 'Indicador Municipal (Inscrição)', d(`${base}/IM`)));
    r1.push(cel(3, 1, 'Telefone', fone(d(`${base}/fone`))));
    return [
      { altura: 0.64, celulas: r1 },
      { altura: 0.64, celulas: [cel(0, 2, 'Nome / Nome Empresarial', d(`${base}/xNome`)), cel(2, 1, 'Município / Sigla UF', mun), cel(3, 1, 'Código IBGE / CEP', codCep)] },
      { altura: 0.66, celulas: [cel(0, 2, 'Endereço', endereco), cel(2, 2, 'E-mail', d(`${base}/email`))] },
    ];
  }

  private blocos(): Bloco[] {
    const { v, d, doc } = this;
    const blocos: Bloco[] = [];

    // Prestador: dados cadastrais vêm de <emit> (a DPS só traz CNPJ/contato).
    const prestDoc = d('prest/CNPJ') || d('prest/CPF') || v('emit/CNPJ') || v('emit/CPF');
    const cMunP = v('emit/enderNac/cMun');
    const munP = municipioUf(cMunP) || juntar([v('xLocEmi'), v('emit/enderNac/UF')]);
    blocos.push({
      titulo: 'PRESTADOR / FORNECEDOR',
      linhas: [
        { altura: 0.64, celulas: [
          cel(1, 1, 'CNPJ / CPF / NIF', documento(prestDoc)),
          cel(2, 1, 'Indicador Municipal (Inscrição)', d('prest/IM') || v('emit/IM')),
          cel(3, 1, 'Telefone', fone(d('prest/fone') || v('emit/fone'))),
        ] },
        { altura: 0.64, celulas: [
          cel(0, 2, 'Nome / Nome Empresarial', v('emit/xNome') || d('prest/xNome')),
          cel(2, 1, 'Município / Sigla UF', munP),
          cel(3, 1, 'Código IBGE / CEP', juntar([cMunP, cep(v('emit/enderNac/CEP'))])),
        ] },
        { altura: 0.66, celulas: [
          cel(0, 2, 'Endereço', juntar([v('emit/enderNac/xLgr'), v('emit/enderNac/nro'), v('emit/enderNac/xCpl'), v('emit/enderNac/xBairro')], ', ')),
          cel(2, 2, 'E-mail', d('prest/email') || v('emit/email')),
        ] },
        { altura: 0.64, celulas: [
          cel(0, 1, 'Simples Nacional na Data de Competência', descricao('OP_SIMP_NAC', d('prest/regTrib/opSimpNac'))),
          cel(1, 3, 'Regime de Apuração Tributária pelo SN', descricao('REG_AP_TRIB_SN', d('prest/regTrib/regApTribSN'))),
        ] },
      ],
    });

    const temToma = doc.el('DPS/infDPS/toma') != null;
    blocos.push({
      titulo: 'TOMADOR / ADQUIRENTE',
      linhas: temToma ? this.pessoa('toma') : [],
      frase: temToma ? null : 'TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e',
    });

    // indDest/dest ficam em IBSCBS até o pacote de 24/11/2026 da Produção Restrita, que os passou para infDPS
    const grupoDest = doc.el('DPS/infDPS/indDest') != null ? 'dest' : 'IBSCBS/dest';
    if (doc.el(`DPS/infDPS/${grupoDest}`) != null) {
      blocos.push({ titulo: 'DESTINATÁRIO DA OPERAÇÃO', linhas: this.pessoa(grupoDest, false) });
    } else if ((d('indDest') || d('IBSCBS/indDest')) === '0') {
      blocos.push({ titulo: '', linhas: [], frase: 'O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO' });
    } else {
      blocos.push({ titulo: '', linhas: [], frase: 'DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e' });
    }

    if (doc.el('DPS/infDPS/interm') != null) {
      blocos.push({ titulo: 'INTERMEDIÁRIO DA OPERAÇÃO', linhas: this.pessoa('interm') });
    } else {
      blocos.push({ titulo: '', linhas: [], frase: 'INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e' });
    }

    // Serviço
    const cLoc = d('serv/locPrest/cLocPrestacao');
    const paisPrest = d('serv/locPrest/cPaisPrestacao') || (cLoc ? 'BR' : null);
    const local = juntar([v('xLocPrestacao'), municipio(cLoc)?.[1], paisPrest]);
    blocos.push({
      titulo: 'SERVIÇO PRESTADO',
      linhas: [
        { altura: 0.65, celulas: [
          cel(1, 1, 'Código de Tributação Nacional / Municipal', juntar([codTribNac(d('serv/cServ/cTribNac')), d('serv/cServ/cTribMun')])),
          cel(2, 1, 'Código da NBS', codNbs(d('serv/cServ/cNBS'))),
          cel(3, 1, 'Local da Prestação / Sigla UF / País', local),
        ] },
        { altura: 0.4, celulas: [cel(0, 4, null, v('xTribMun') || v('xTribNac'))] },
        { altura: 0.64, celulas: [cel(0, 4, 'Descrição do Serviço', d('serv/cServ/xDescServ'), { multilinha: true })] },
      ],
    });

    // Tributação municipal
    if (doc.el('DPS/infDPS/valores/trib/tribMun') != null) {
      const cInc = v('cLocIncid');
      const inc = juntar([v('xLocIncid'), municipio(cInc)?.[1], d('valores/trib/tribMun/cPaisResult') || 'BR']);
      const calcBm = v('valores/vCalcBM') || d('valores/trib/tribMun/BM/vRedBCBM');
      const ded = v('valores/vCalcDR') || d('valores/vDedRed/vDR') || v('valores/vCalcAjusteBCISSQN') || d('valores/vAjusteBC/vAjusteBCISSQN');
      const descInc = d('valores/vDescCondIncond/vDescIncond');
      blocos.push({
        titulo: 'TRIBUTAÇÃO MUNICIPAL (ISSQN)',
        linhas: [
          { altura: 0.65, celulas: [
            cel(1, 1, 'Tipo de Tributação do ISSQN', descricao('TRIB_ISSQN', d('valores/trib/tribMun/tribISSQN'))),
            cel(2, 2, 'Município / Sigla UF / País de Incidência do ISSQN', inc),
          ] },
          { altura: 0.65, suprimivel: true, celulas: [
            cel(0, 1, 'Regime Especial de Tributação do ISSQN', descricao('REG_ESP_TRIB', d('prest/regTrib/regEspTrib'))),
            cel(1, 1, 'Tipo de Imunidade do ISSQN', descricao('TP_IMUNIDADE', d('valores/trib/tribMun/tpImunidade'))),
            cel(2, 1, 'Suspensão da Exigibilidade do ISSQN', descricao('TP_SUSP', d('valores/trib/tribMun/exigSusp/tpSusp'))),
            cel(3, 1, 'Número Processo Suspensão', d('valores/trib/tribMun/exigSusp/nProcesso')),
          ] },
          { altura: 0.64, suprimivel: true, celulas: [
            cel(0, 1, 'Benefício Municipal', descricao('TP_BM', v('valores/tpBM'))),
            cel(1, 1, 'Cálculo do BM', calcBm ? moeda(calcBm) : null),
            cel(2, 1, 'Total Deduções/Reduções', ded ? moeda(ded) : null),
            cel(3, 1, 'Desconto Incondicionado', descInc ? moeda(descInc) : null),
          ] },
          { altura: 0.65, celulas: [
            cel(0, 1, 'BC ISSQN', moeda(v('valores/vBC'))),
            cel(1, 1, 'Alíquota Aplicada', pct(v('valores/pAliqAplic'))),
            cel(2, 1, 'Retenção do ISSQN', descricao('TP_RET_ISSQN', d('valores/trib/tribMun/tpRetISSQN'))),
            cel(3, 1, 'ISSQN Apurado', moeda(v('valores/vISSQN'))),
          ] },
        ],
      });
    } else {
      blocos.push({ titulo: '', linhas: [], frase: 'TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN', alturaNominal: 2.59 });
    }

    // Tributação federal (item 2.4.5: tratamento de vPis/vCofins conforme tpRetPisCofins)
    const pc = 'valores/trib/tribFed/piscofins';
    const tpRet = d(`${pc}/tpRetPisCofins`);
    const vPis = dec(d(`${pc}/vPis`));
    const vCofins = dec(d(`${pc}/vCofins`));
    const vCsll = dec(d('valores/trib/tribFed/vRetCSLL'));
    let contribTxt: string | null;
    let pisTxt: string | null;
    let cofinsTxt: string | null;
    if (tpRet === '1') {
      const algum = [vCsll, vPis, vCofins].some((x) => x != null);
      contribTxt = algum ? moeda(((vCsll ?? 0) * 100 + (vPis ?? 0) * 100 + (vCofins ?? 0) * 100) / 100) : null;
      pisTxt = moeda(0);
      cofinsTxt = moeda(0);
    } else {
      contribTxt = vCsll != null ? moeda(vCsll) : null;
      pisTxt = vPis != null ? moeda(vPis) : null;
      cofinsTxt = vCofins != null ? moeda(vCofins) : null;
    }
    const irrf = d('valores/trib/tribFed/vRetIRRF');
    const cp = d('valores/trib/tribFed/vRetCP');
    const linhasFed: Linha[] = [
      { altura: 0.65, celulas: [
        cel(1, 1, 'IRRF', irrf ? moeda(irrf) : null),
        cel(2, 1, 'Contribuição Previdenciária - Retida', cp ? moeda(cp) : null),
        cel(3, 1, 'Contribuições Sociais - Retidas', contribTxt),
      ] },
    ];
    if ((d('dCompet') || '').slice(0, 4) <= '2026') {
      linhasFed.push({ altura: 0.65, celulas: [
        cel(0, 1, 'PIS - Débito Apuração Própria', pisTxt),
        cel(1, 1, 'COFINS - Débito Apuração Própria', cofinsTxt),
        cel(2, 2, 'Descrição Contrib. Sociais - Retidas', descricao('TP_RET_PIS_COFINS', tpRet)),
      ] });
    }
    blocos.push({ titulo: 'TRIBUTAÇÃO FEDERAL (EXCETO CBS)', linhas: linhasFed, alturaNominal: 1.3 });

    // IBS / CBS
    const ib = 'IBSCBS';
    let g = 'DPS/infDPS/IBSCBS/valores/trib/gIBSCBS';
    if (doc.t(`${g}/CST`) == null) g = 'DPS/infDPS/IBSCBS/valores/trib'; // NT 009: CST/cClassTrib direto em trib
    let excl: string | null = null;
    if (doc.el(ib) != null) {
      const partes = [
        dec(d('valores/vDescCondIncond/vDescIncond')),
        dec(v(`${ib}/valores/vCalcReeRepRes`) || v(`${ib}/valores/vCalcAjusteBCIBSCBS`)),
        dec(v('valores/vISSQN')),
        dec(d(`${pc}/vPis`)),
        dec(d(`${pc}/vCofins`)),
      ];
      excl = moeda(partes.reduce<number>((s, x) => s + Math.round((x ?? 0) * 100), 0) / 100);
    }
    const totIbs = dec(v(`${ib}/totCIBS/gIBS/vIBSTot`));
    const vCbs = dec(v(`${ib}/totCIBS/gCBS/vCBS`));
    const m = (c: string) => (v(c) ? moeda(v(c)) : null);
    const p = (c: string) => (v(c) ? pct(v(c)) : null);
    blocos.push({
      titulo: 'TRIBUTAÇÃO IBS / CBS',
      linhas: [
        { altura: 0.64, celulas: [
          cel(1, 1, 'CST / cClassTrib', juntar([doc.t(`${g}/CST`), doc.t(`${g}/cClassTrib`)])),
          cel(2, 2, 'Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF',
            juntar([d('IBSCBS/cIndOp'), v(`${ib}/cLocalidadeIncid`), v(`${ib}/xLocalidadeIncid`), municipio(v(`${ib}/cLocalidadeIncid`))?.[1]])),
        ] },
        { altura: 0.65, celulas: [
          cel(0, 1, 'Exclusões e Reduções da Base de Cálculo', excl),
          cel(1, 1, 'Base de Cálculo Após Exclusões e Reduções', m(`${ib}/valores/vBC`)),
          cel(2, 1, 'Red. Alíquota IBS / Red. Alíquota CBS', juntar([p(`${ib}/valores/uf/pRedAliqUF`), p(`${ib}/valores/mun/pRedAliqMun`), p(`${ib}/valores/fed/pRedAliqCBS`)])),
          cel(3, 1, 'Alíquota - IBS UF / IBS Mun', juntar([p(`${ib}/valores/uf/pIBSUF`), p(`${ib}/valores/mun/pIBSMun`)])),
        ] },
        { altura: 0.65, celulas: [
          cel(0, 1, 'Alíq. Efetiva Municipal - IBS', p(`${ib}/valores/mun/pAliqEfetMun`)),
          cel(1, 1, 'Valor Apurado Municipal - IBS', m(`${ib}/totCIBS/gIBS/gIBSMunTot/vIBSMun`)),
          cel(2, 1, 'Alíq. Efetiva Estadual - IBS', p(`${ib}/valores/uf/pAliqEfetUF`)),
          cel(3, 1, 'Valor Apurado Estadual - IBS', m(`${ib}/totCIBS/gIBS/gIBSUFTot/vIBSUF`)),
        ] },
        { altura: 0.64, celulas: [
          cel(0, 1, 'Valor Total Apurado - IBS', m(`${ib}/totCIBS/gIBS/vIBSTot`)),
          cel(1, 1, 'Alíquota - CBS', p(`${ib}/valores/fed/pCBS`)),
          cel(2, 1, 'Alíquota Efetiva - CBS', p(`${ib}/valores/fed/pAliqEfetCBS`)),
          cel(3, 1, 'Valor Total Apurado - CBS', m(`${ib}/totCIBS/gCBS/vCBS`)),
        ] },
      ],
    });

    // Valor total
    const totIbsCbs = totIbs != null || vCbs != null ? moeda((Math.round((totIbs ?? 0) * 100) + Math.round((vCbs ?? 0) * 100)) / 100) : null;
    blocos.push({
      titulo: 'VALOR TOTAL DA NFS-E',
      linhas: [
        { altura: 0.69, celulas: [
          cel(1, 1, 'VALOR DA OPERAÇÃO / SERVIÇO', moeda(d('valores/vServPrest/vServ')), { destaque: true }),
          cel(2, 1, 'Desconto Incondicionado', m('DPS/infDPS/valores/vDescCondIncond/vDescIncond')),
          cel(3, 1, 'Desconto Condicionado', m('DPS/infDPS/valores/vDescCondIncond/vDescCond')),
        ] },
        { altura: 0.68, celulas: [
          cel(0, 1, 'Total das Retenções (ISSQN / Federais)', m('valores/vTotalRet')),
          cel(1, 1, 'VALOR LÍQUIDO DA NFS-e', moeda(v('valores/vLiq')), { destaque: true }),
          cel(2, 1, 'Total do IBS/CBS', totIbsCbs),
          cel(3, 1, 'VALOR LÍQUIDO DA NFS-e + IBS/CBS', m(`${ib}/totCIBS/vTotNF`), { destaque: true, sombra: true }),
        ] },
      ],
    });
    return blocos;
  }

  private infoComplementares(): string {
    const { d, v } = this;
    const itens: Array<[string, V]> = [
      ['Inf. Cont.:', d('serv/infoCompl/xInfComp')],
      ['NFS-e Subst.:', d('subst/chSubstda')],
      ['Doc. Ref.:', d('serv/infoCompl/docRef')],
      ['Cod. Obra:', d('serv/obra/cObra')],
      ['Insc. Imob.:', d('serv/obra/inscImobFisc') || d('IBSCBS/imovel/inscImobFisc') || d('IBSCBS/imovel/gUnidImob/inscImobFisc')],
      ['Cod. Evt.:', d('serv/atvEvento/idAtvEvt')],
      ['Doc. Tec.:', d('serv/infoCompl/idDocTec')],
      ['Núm. Ped.:', d('serv/infoCompl/gItemPed/xPed') || d('serv/infoCompl/xPed')],
      ['Item Ped.:', d('serv/infoCompl/gItemPed/xItemPed')],
      ['Inf. A. T. Mun.:', v('xOutInf')],
    ];
    const partes = itens.filter(([, val]) => val).map(([r, val]) => `${r} ${val}`);
    const tt = 'valores/trib/totTrib';
    let fed = '-';
    let est = '-';
    let mun = '-';
    if (d(`${tt}/vTotTrib/vTotTribFed`) != null) {
      [fed, est, mun] = ['vTotTribFed', 'vTotTribEst', 'vTotTribMun'].map((k) => moeda(d(`${tt}/vTotTrib/${k}`)));
    } else if (d(`${tt}/pTotTrib/pTotTribFed`) != null) {
      [fed, est, mun] = ['pTotTribFed', 'pTotTribEst', 'pTotTribMun'].map((k) => pct(d(`${tt}/pTotTrib/${k}`)));
    }
    let totais = `Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: ${fed}; Estaduais: ${est}; Municipais: ${mun}`;
    if (d(`${tt}/pTotTribSN`) != null) totais += `; Simples Nacional: ${pct(d(`${tt}/pTotTribSN`))}`;
    let corpo = partes.join(' | ');
    if (corpo.length > 1997) corpo = corpo.slice(0, 1997) + '...';
    return corpo ? `${corpo}\n${totais}` : totais;
  }

  gerar(): Uint8Array {
    const pag = new Pagina();
    const g = new Desenho(pag);
    if (this.marca) pag.textoGirado(A4_L / 2, A4_A / 2, 55, -30, this.marca, ROTULO, 90, CINZA_35);
    this.cabecalho(g);
    this.identificacao(g);
    const blocos = this.blocos();
    let extra = 0;
    for (const b of blocos) {
      if (b.frase) extra += (b.alturaNominal ?? 1.94) - ALTURA_BLOCO_SUPRIMIDO;
      else {
        extra += b.linhas.filter((l) => l.suprimivel && vazia(l)).reduce((s, l) => s + l.altura, 0);
        if (b.alturaNominal != null) extra += b.alturaNominal - b.linhas.reduce((s, l) => s + l.altura, 0);
      }
    }
    let y = 4.34;
    for (const b of blocos) y = this.bloco(g, b, y, extra);
    this.informacoes(g, y);
    pag.borda(ESQ * CM, Desenho.ry(FIM_PAGINA), LARG * CM, (FIM_PAGINA - 0.3) * CM, 1, PRETO);
    return pag.gerar({
      titulo: `DANFSe ${this.doc.numero ?? ''} - ${this.doc.chave}`,
      autor: this.doc.emitenteNome ?? '',
      criador: CRIADOR,
    });
  }

  private cabecalho(g: Desenho) {
    g.sombra(ESQ, 0.3, LARG, 1.18);
    // logo 4 cm de largura, proporção da imagem (aspectRatioFix centrado)
    const w = 4.0;
    const h = Math.min(0.85, (w * 389) / 1920);
    g.p.logo(0.49 * CM, Desenho.ry(0.44 + h), w * CM, h * CM);
    g.centro(5.41, W2, 0.3 + 0.42, 'DANFSe v2.0', NEGRITO, 9);
    g.centro(5.41, W2, 0.3 + 0.78, 'Documento Auxiliar da NFS-e', NEGRITO, 9);
    if (this.doc.tpAmb === '2') g.centro(5.41, W2, 0.3 + 1.12, 'NFS-e SEM VALIDADE JURÍDICA', NEGRITO, 9, VERMELHO);
    if ((this.d('serv/cServ/cTribNac') || '').slice(0, 2) !== '99') {
      const mun = `Município: ${juntar([this.v('xLocEmi'), this.v('emit/enderNac/UF')]) || '-'}`;
      g.quebrar(mun, CONTEUDO, 8, W1 - 2 * PAD).slice(0, 2).forEach((ln, i) => {
        g.texto(15.62 + PAD, 0.3 + 0.3 + i * 0.3, ln, CONTEUDO, 8, W1 - 2 * PAD);
      });
    }
    const ambGer = descricao('AMB_GER', this.v('ambGer')) || '-';
    const tpAmb = descricao('TP_AMB', this.doc.tpAmb) || '-';
    g.texto(15.62 + PAD, 0.97 + 0.21, `Ambiente Gerador: ${ambGer}`, CONTEUDO, 6, W1 - 2 * PAD);
    g.texto(15.62 + PAD, 1.22 + 0.21, `Tipo de Ambiente: ${tpAmb}`, CONTEUDO, 6, W1 - 2 * PAD);
    g.linhaH(1.48);
  }

  private campo(g: Desenho, x: number, y: number, larg: number, alt: number, c: Celula, ident = false) {
    if (c.sombra) g.sombra(x, y, larg, alt);
    const util = larg - 2 * PAD;
    let base = y + PAD + ptCm(6);
    let yVal: number;
    if (c.rotulo) {
      if (ident || c.destaque) {
        const rotulo = ident ? c.rotulo.toUpperCase() : c.rotulo;
        g.texto(x + PAD, y + PAD + ptCm(7), rotulo, NEGRITO, 7, util);
        base = y + PAD + ptCm(7);
      } else {
        g.texto(x + PAD, base, c.rotulo, NEGRITO, 6, util);
      }
      yVal = base + ptCm(7) + 0.06;
    } else {
      yVal = y + PAD + ptCm(7);
    }
    const valor = c.valor == null || c.valor === '' ? '-' : c.valor;
    if (c.multilinha) {
      const passo = ptCm(7) * 1.15;
      const maxLinhas = Math.max(1, Math.trunc((y + alt - yVal) / passo) + 1);
      let linhas = g.quebrar(valor, CONTEUDO, 7, util);
      if (linhas.length > maxLinhas) {
        linhas = linhas.slice(0, maxLinhas);
        linhas[linhas.length - 1] = g.ajustar(linhas[linhas.length - 1] + ' ...', CONTEUDO, 7, util);
      }
      linhas.forEach((ln, i) => g.texto(x + PAD, yVal + i * passo, ln, CONTEUDO, 7));
    } else {
      g.texto(x + PAD, yVal, valor, CONTEUDO, 7, util);
    }
  }

  private identificacao(g: Desenho) {
    const { v, d } = this;
    this.campo(g, ESQ, 1.48, 15.3, 0.79, cel(0, 1, 'Chave de Acesso da NFS-e', this.doc.chave), true);
    const linhas: Array<[number, Array<[string, V]>]> = [
      [2.27, [['Número da NFS-e', v('nNFSe')], ['Competência da NFS-e', dataBr(d('dCompet'))], ['Data e Hora da Emissão da NFS-e', dataHoraBr(v('dhProc'))]]],
      [2.96, [['Número da DPS', d('nDPS')], ['Série da DPS', d('serie')], ['Data e Hora da Emissão da DPS', dataHoraBr(d('dhEmi'))]]],
      [3.65, [
        ['Emitente da NFS-e', descricao('TP_EMIT', d('tpEmit'))],
        ['Situação da NFS-e', descricao('C_STAT', v('cStat'))],
        ['Finalidade', descricao('FIN_NFSE', d('IBSCBS/finNFSe') || d('finNFSe'))],
      ]],
    ];
    for (const [y, campos] of linhas) {
      campos.forEach(([rot, val], i) => this.campo(g, COL[i], y, W1, 0.69, cel(i, 1, rot, val, { sombra: rot === 'Emitente da NFS-e' }), true));
    }
    desenharQr(g.p, URL_CONSULTA + this.doc.chave, 17.48 * CM, Desenho.ry(1.67 + 1.52), 1.52 * CM);
    g.quebrar(TEXTO_QR, CONTEUDO, 6, 4.72).slice(0, 3).forEach((ln, i) => g.texto(15.8, 3.36 + ptCm(6) + i * 0.23, ln, CONTEUDO, 6));
    g.linhaH(4.34);
  }

  private bloco(g: Desenho, b: Bloco, y: number, extraDescricao: number): number {
    if (b.frase) {
      g.texto(ESQ + PAD, y + (ALTURA_BLOCO_SUPRIMIDO + ptCm(7)) / 2 - 0.03, b.frase, NEGRITO, 7);
      y += ALTURA_BLOCO_SUPRIMIDO;
      g.linhaH(y);
      return y;
    }
    let primeira = true;
    for (const ln of b.linhas.filter((l) => !(l.suprimivel && vazia(l)))) {
      let alt = ln.altura;
      if (ln.celulas.some((c) => c.multilinha)) alt += extraDescricao;
      if (primeira) {
        g.sombra(ESQ, y, W1, ln.altura);
        g.texto(ESQ + PAD, y + PAD + ptCm(7), b.titulo, NEGRITO, 7, W1 - 2 * PAD);
        primeira = false;
      }
      for (const c of ln.celulas) {
        const larg = c.span === 1 ? W1 : COL[Math.min(c.col + c.span, 4) - 1] + W1 - COL[c.col];
        this.campo(g, COL[c.col], y, larg, alt, c);
      }
      y += alt;
    }
    g.linhaH(y);
    return y;
  }

  private informacoes(g: Desenho, y0: number) {
    let y = y0;
    g.sombra(ESQ, y, W1, 0.41);
    g.texto(ESQ + PAD, y + PAD + ptCm(7), 'INFORMAÇÕES COMPLEMENTARES', NEGRITO, 7, W1 - 2 * PAD);
    y += 0.41;
    const passo = ptCm(7) * 1.25;
    const texto = this.infoComplementares();
    let corpo = '';
    let totais = texto;
    if (texto.includes('\n')) {
      const i = texto.lastIndexOf('\n');
      corpo = texto.slice(0, i);
      totais = texto.slice(i + 1);
    }
    const util = LARG - 2 * PAD;
    const disponiveis = Math.trunc((FIM_PAGINA - y - 0.15) / passo);
    const linhasTot = g.quebrar(totais, CONTEUDO, 7, util);
    let linhasCorpo = corpo ? g.quebrar(corpo, CONTEUDO, 7, util) : [];
    const cabe = Math.max(0, disponiveis - linhasTot.length);
    if (linhasCorpo.length > cabe) {
      linhasCorpo = linhasCorpo.slice(0, cabe);
      if (linhasCorpo.length) linhasCorpo[linhasCorpo.length - 1] = g.ajustar(linhasCorpo[linhasCorpo.length - 1] + ' ...', CONTEUDO, 7, util);
    }
    [...linhasCorpo, ...linhasTot].forEach((ln, i) => g.texto(ESQ + PAD, y + ptCm(7) + i * passo, ln, CONTEUDO, 7));
  }
}

/** QR Code vetorial (nível M, sem margem) num caminho só. */
function desenharQr(p: Pagina, texto: string, x: number, y: number, lado: number) {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  const passo = lado / n;
  const rets: Array<[number, number, number, number]> = [];
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      const escuro = qr.isDark(r, c);
      let q = 1;
      while (c + q < n && qr.isDark(r, c + q) === escuro) q++;
      if (escuro) rets.push([x + c * passo, y + lado - (r + 1) * passo, q * passo, passo]);
      c += q;
    }
  }
  p.retangulos(rets, PRETO);
}

export type Marca = 'cancelada' | 'substituida' | null;

export function gerarDanfse(xml: string, marca: Marca = null): Uint8Array {
  const texto = marca === 'cancelada' ? 'CANCELADA' : marca === 'substituida' ? 'SUBSTITUÍDA' : null;
  return new GeradorDanfse(new NFSeDoc(xml), texto).gerar();
}
