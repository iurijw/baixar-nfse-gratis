/**
 * PDF mínimo para o DANFSe: uma página A4, Helvetica e Helvetica-Bold (fontes padrão do PDF, sem embutir), texto,
 * retângulos, linhas, cores CMYK, um caminho (QR Code) e a logo já comprimida. Bem menor e mais rápido que uma
 * biblioteca genérica, e roda num Web Worker.
 */
import { zlibSync } from 'fflate';
import { HELVETICA, HELVETICA_NEGRITO, LOGO } from './dados';

export const CM = 72 / 2.54;
export const A4_L = 595.2755905511812;
export const A4_A = 841.8897637795277;

export type Fonte = 'F1' | 'F2'; // F1 Helvetica (rótulo/conteúdo), F2 Helvetica-Bold
export type Cmyk = readonly [number, number, number, number];

// Windows-1252: o que não for Latin-1 direto (0x80–0x9F)
const CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

/** Códigos WinAnsi do texto (o que não existe na codificação vira "?"). */
export function codificar(s: string): number[] {
  const out: number[] = [];
  for (const ch of s.normalize('NFC')) {
    const c = ch.codePointAt(0)!;
    if (c === 9 || c === 10 || c === 13) out.push(32);
    else if ((c >= 32 && c < 127) || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else out.push(CP1252[c] ?? 63);
  }
  return out;
}

export function largura(s: string, fonte: Fonte, tam: number): number {
  const w = fonte === 'F2' ? HELVETICA_NEGRITO : HELVETICA;
  let soma = 0;
  for (const c of codificar(s)) soma += w[c] ?? 556;
  return (soma * tam) / 1000;
}

function literal(cods: number[]): string {
  let s = '(';
  for (const c of cods) {
    if (c === 0x28 || c === 0x29 || c === 0x5c) s += '\\' + String.fromCharCode(c);
    else if (c < 32 || c > 126) s += '\\' + c.toString(8).padStart(3, '0');
    else s += String.fromCharCode(c);
  }
  return s + ')';
}

const n = (x: number) => (Math.round(x * 1000) / 1000).toString();

function b64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let logoRgb: Uint8Array | null = null;
let logoAlfa: Uint8Array | null = null;

export class Pagina {
  private ops: string[] = [];
  private usaLogo = false;

  cor(c: Cmyk) {
    this.ops.push(`${c.map(n).join(' ')} k`);
  }

  texto(x: number, y: number, s: string, fonte: Fonte, tam: number) {
    this.ops.push(`BT /${fonte} ${n(tam)} Tf ${n(x)} ${n(y)} Td ${literal(codificar(s))} Tj ET`);
  }

  retangulo(x: number, y: number, l: number, a: number, modo: 'f' | 'S') {
    this.ops.push(`${n(x)} ${n(y)} ${n(l)} ${n(a)} re ${modo}`);
  }

  linha(x1: number, y1: number, x2: number, y2: number, espessura: number, c: Cmyk) {
    this.ops.push(`${n(espessura)} w ${c.map(n).join(' ')} K ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  }

  borda(x: number, y: number, l: number, a: number, espessura: number, c: Cmyk) {
    this.ops.push(`${n(espessura)} w ${c.map(n).join(' ')} K ${n(x)} ${n(y)} ${n(l)} ${n(a)} re S`);
  }

  /** Vários retângulos preenchidos num caminho só (os módulos do QR Code). */
  retangulos(rets: Array<[number, number, number, number]>, c: Cmyk) {
    this.ops.push('q', `${c.map(n).join(' ')} k`);
    for (const [x, y, l, a] of rets) this.ops.push(`${n(x)} ${n(y)} ${n(l)} ${n(a)} re`);
    this.ops.push('f', 'Q');
  }

  /** Texto girado em torno de (cx, cy), centrado em (0, dy) no sistema girado. */
  textoGirado(cx: number, cy: number, graus: number, dy: number, s: string, fonte: Fonte, tam: number, c: Cmyk) {
    const r = (graus * Math.PI) / 180;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const x = -largura(s, fonte, tam) / 2;
    this.ops.push('q', `${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(cx)} ${n(cy)} cm`, `${c.map(n).join(' ')} k`);
    this.ops.push(`BT /${fonte} ${n(tam)} Tf ${n(x)} ${n(dy)} Td ${literal(codificar(s))} Tj ET`, 'Q');
  }

  logo(x: number, y: number, l: number, a: number) {
    this.usaLogo = true;
    this.ops.push('q', `${n(l)} 0 0 ${n(a)} ${n(x)} ${n(y)} cm`, '/Im1 Do', 'Q');
  }

  gerar(info: { titulo: string; autor: string; criador: string }): Uint8Array {
    const enc = new TextEncoder();
    const partes: Uint8Array[] = [];
    const offsets: number[] = [];
    let tam = 0;
    const put = (b: Uint8Array | string) => {
      const u = typeof b === 'string' ? latin1(b) : b;
      partes.push(u);
      tam += u.length;
    };
    const obj = (num: number, corpo: string, stream?: Uint8Array) => {
      offsets[num] = tam;
      put(`${num} 0 obj\n${corpo}`);
      if (stream) {
        put('\nstream\n');
        put(stream);
        put('\nendstream');
      }
      put('\nendobj\n');
    };
    void enc;

    const conteudo = zlibSync(latin1(this.ops.join('\n')), { level: 6 });
    if (this.usaLogo && !logoRgb) {
      logoRgb = b64(LOGO.rgb);
      logoAlfa = b64(LOGO.alfa);
    }
    put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    const xobj = this.usaLogo ? ' /XObject << /Im1 7 0 R >>' : '';
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(A4_L)} ${n(A4_A)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >>${xobj} /ProcSet [/PDF /Text /ImageC] >> >>`);
    obj(4, `<< /Length ${conteudo.length} /Filter /FlateDecode >>`, conteudo);
    obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    if (this.usaLogo) {
      obj(7, `<< /Type /XObject /Subtype /Image /Width ${LOGO.largura} /Height ${LOGO.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask 8 0 R /Length ${logoRgb!.length} >>`, logoRgb!);
      obj(8, `<< /Type /XObject /Subtype /Image /Width ${LOGO.largura} /Height ${LOGO.altura} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${logoAlfa!.length} >>`, logoAlfa!);
    } else {
      obj(7, 'null');
      obj(8, 'null');
    }
    obj(9, `<< /Title ${utf16(info.titulo)} /Author ${utf16(info.autor)} /Creator ${utf16(info.criador)} /Producer (baixarnfsegratis.com) >>`);
    const xref = tam;
    let x = 'xref\n0 10\n0000000000 65535 f \n';
    for (let i = 1; i <= 9; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    put(x);
    put(`trailer\n<< /Size 10 /Root 1 0 R /Info 9 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(tam);
    let p = 0;
    for (const u of partes) {
      out.set(u, p);
      p += u.length;
    }
    return out;
  }
}

function latin1(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

/** Texto do dicionário Info em UTF-16BE (acentos certos em qualquer leitor). */
function utf16(s: string): string {
  let h = '<FEFF';
  for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return h + '>';
}
