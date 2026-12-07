/** Leitor de XML pequeno (o DOMParser não existe no Web Worker) e o acesso aos campos da NFS-e por caminho. */

export interface No {
  nome: string; // sem prefixo de namespace
  attrs: Record<string, string>;
  filhos: No[];
  texto: string;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodificar(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });
}

const local = (nome: string) => nome.slice(nome.indexOf(':') + 1);

export function lerXml(xml: string): No {
  const raiz: No = { nome: '#doc', attrs: {}, filhos: [], texto: '' };
  const pilha: No[] = [raiz];
  let i = 0;
  const L = xml.length;
  while (i < L) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) break;
    if (lt > i) pilha[pilha.length - 1].texto += decodificar(xml.slice(i, lt));
    if (xml.startsWith('<!--', lt)) {
      i = xml.indexOf('-->', lt) + 3;
    } else if (xml.startsWith('<![CDATA[', lt)) {
      const fim = xml.indexOf(']]>', lt);
      pilha[pilha.length - 1].texto += xml.slice(lt + 9, fim);
      i = fim + 3;
    } else if (xml[lt + 1] === '?' || xml[lt + 1] === '!') {
      i = xml.indexOf('>', lt) + 1;
    } else if (xml[lt + 1] === '/') {
      pilha.pop();
      i = xml.indexOf('>', lt) + 1;
    } else {
      const gt = xml.indexOf('>', lt);
      let corpo = xml.slice(lt + 1, gt);
      const vazio = corpo.endsWith('/');
      if (vazio) corpo = corpo.slice(0, -1);
      const m = /^[^\s]+/.exec(corpo)!;
      const no: No = { nome: local(m[0]), attrs: {}, filhos: [], texto: '' };
      const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      while ((a = re.exec(corpo.slice(m[0].length)))) no.attrs[local(a[1])] = decodificar(a[3] ?? a[4] ?? '');
      pilha[pilha.length - 1].filhos.push(no);
      if (!vazio) pilha.push(no);
      i = gt + 1;
    }
    if (i <= 0) break;
  }
  return raiz;
}

export class NFSeDoc {
  private inf: No;

  constructor(xml: string) {
    const raiz = lerXml(xml).filhos.find((f) => f.nome === 'NFSe');
    const inf = raiz?.filhos.find((f) => f.nome === 'infNFSe');
    if (!inf) throw new Error('O arquivo não é uma NFS-e do padrão nacional.');
    this.inf = inf;
  }

  /** Caminho relativo a infNFSe, ex.: DPS/infDPS/prest/CNPJ. */
  el(caminho: string): No | null {
    let no: No | undefined = this.inf;
    for (const p of caminho.split('/')) {
      if (!p) continue;
      no = no.filhos.find((f) => f.nome === p);
      if (!no) return null;
    }
    return no;
  }

  t(caminho: string): string | null {
    const no = this.el(caminho);
    if (!no) return null;
    return no.texto.trim() || null;
  }

  dps(caminho: string): string | null {
    return this.t(`DPS/infDPS/${caminho}`);
  }

  get chave(): string {
    const id = this.inf.attrs.Id ?? '';
    return id.startsWith('NFS') ? id.slice(3) : id;
  }

  get numero(): string | null {
    return this.t('nNFSe');
  }

  get tpAmb(): string | null {
    return this.dps('tpAmb');
  }

  get emitenteNome(): string | null {
    return this.t('emit/xNome');
  }
}
