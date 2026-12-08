import { useRef, useState } from 'react';
import { unzipSync, zipSync } from 'fflate';
import { baixar } from '../lib/exportar';
import type { Marca } from '../lib/danfse/render';

/** Eventos que marcam a nota (mesmos códigos do servidor, resumo.py). */
const CANCELAMENTO = new Set(['101101', '105104', '305101']);
const SUBSTITUICAO = new Set(['105102']);

interface Nota { nome: string; xml: Uint8Array; chave: string; numero: string | null }
type Estado =
  | { fase: 'parado' }
  | { fase: 'gerando'; feitos: number; total: number }
  | { fase: 'pronto'; pdfs: number; falhas: string[]; ignorados: string[]; marcadas: number };

const dec = new TextDecoder();
const enc = new TextEncoder();

/** Lê os arquivos escolhidos (XML soltos ou dentro de ZIP) e separa as notas dos eventos. */
async function ler(arquivos: File[]) {
  const soltos: Array<[string, Uint8Array]> = [];
  for (const f of arquivos) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      for (const [nome, conteudo] of Object.entries(unzipSync(bytes, { filter: (a) => /\.xml$/i.test(a.name) }))) {
        soltos.push([nome.split('/').pop() || nome, conteudo]);
      }
    } else {
      soltos.push([f.name, bytes]);
    }
  }
  const notas: Nota[] = [];
  const marcas = new Map<string, Marca>();
  const ignorados: string[] = [];
  const vistas = new Set<string>();
  for (const [nome, bytes] of soltos) {
    const texto = dec.decode(bytes);
    // A NFS-e pode vir sozinha ou dentro de outro elemento (retorno de sistema, nfseProc etc.): pega só ela.
    const nfse = texto.match(/<(?:\w+:)?NFSe[\s>][\s\S]*<\/(?:\w+:)?NFSe>/);
    const chave = nfse && /Id="NFS(\d{50})"/.exec(nfse[0])?.[1];
    if (nfse && chave) {
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      notas.push({ nome, xml: enc.encode(nfse[0]), chave, numero: /<nNFSe>(\d+)<\/nNFSe>/.exec(nfse[0])?.[1] ?? null });
      continue;
    }
    const ev = /<e(\d{6})[\s>]/.exec(texto)?.[1];
    const ch = /<chNFSe>(\d{50})<\/chNFSe>/.exec(texto)?.[1];
    if (ev && ch && (CANCELAMENTO.has(ev) || SUBSTITUICAO.has(ev))) {
      marcas.set(ch, CANCELAMENTO.has(ev) ? 'cancelada' : 'substituida');
      continue;
    }
    if (!ev) ignorados.push(nome);
  }
  return { notas, marcas, ignorados };
}

/** Converte XML de NFS-e do padrão nacional em DANFSe (PDF), tudo no navegador. */
export function ConversorPdf() {
  const [estado, setEstado] = useState<Estado>({ fase: 'parado' });
  const [arrastando, setArrastando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const gerando = estado.fase === 'gerando';

  async function converter(lista: FileList | null | undefined) {
    const arquivos = Array.from(lista ?? []);
    if (!arquivos.length || gerando) return;
    setEstado({ fase: 'gerando', feitos: 0, total: 0 });
    try {
      const { notas, marcas, ignorados } = await ler(arquivos);
      setEstado({ fase: 'gerando', feitos: 0, total: notas.length });
      const { gerarPdfs } = await import('../lib/danfse');
      const pdfs = await gerarPdfs(notas.map((n) => ({ xml: n.xml, marca: marcas.get(n.chave) ?? null })),
        (feitos, total) => setEstado({ fase: 'gerando', feitos, total }));
      const prontos: Array<[string, Uint8Array]> = [];
      const falhas: string[] = [];
      const nomes = new Set<string>();
      notas.forEach((n, i) => {
        const pdf = pdfs[i];
        if (!pdf) { falhas.push(n.nome); return; }
        let nome = `DANFSe-${n.numero ? `${n.numero}-` : ''}${n.chave}.pdf`;
        if (nomes.has(nome)) nome = `${i}-${nome}`;
        nomes.add(nome);
        prontos.push([nome, pdf]);
      });
      if (prontos.length === 1) {
        baixar(new Blob([prontos[0][1] as BlobPart], { type: 'application/pdf' }), prontos[0][0]);
      } else if (prontos.length > 1) {
        // PDF já é comprimido: guardar sem compactar de novo deixa o ZIP pronto na hora.
        const zip = zipSync(Object.fromEntries(prontos.map(([nome, pdf]) => [nome, [pdf, { level: 0 }]])));
        baixar(new Blob([zip as BlobPart], { type: 'application/zip' }), `danfse-${prontos.length}-notas.zip`);
      }
      const marcadas = notas.filter((n, i) => pdfs[i] && marcas.has(n.chave)).length;
      setEstado({ fase: 'pronto', pdfs: prontos.length, falhas, ignorados, marcadas });
    } catch (e) {
      console.warn(e);
      setEstado({ fase: 'pronto', pdfs: 0, falhas: [], ignorados: arquivos.map((f) => f.name), marcadas: 0 });
    } finally {
      if (entrada.current) entrada.current.value = '';
    }
  }

  const pct = estado.fase === 'gerando' && estado.total ? (estado.feitos / estado.total) * 100 : 0;

  return (
    <div className="ferramenta conversor" id="ferramenta" aria-label="Converter XML em PDF">
      <h2 className="conversor-titulo">XML da NFS-e para PDF</h2>
      <p className="quieto">Os arquivos são lidos e convertidos aqui no seu navegador. Nada é enviado a servidor nenhum.</p>
      <label
        className={`soltar soltar-grande${arrastando ? ' arrastando' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); void converter(e.dataTransfer.files); }}
      >
        <input ref={entrada} type="file" multiple accept=".xml,.zip,text/xml,application/xml,application/zip" disabled={gerando}
          onChange={(e) => void converter(e.target.files)} />
        <span className="soltar-icone" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 14l3 3 3-3M12 10v7" /></svg>
        </span>
        <span><strong>Escolha os XML ou um ZIP</strong><span className="quieto"> ou arraste para cá. Pode ser uma nota ou centenas.</span></span>
      </label>

      {estado.fase === 'gerando' && (
        <div className="barra-export" role="status" aria-live="polite">
          <div className="barra-export-topo">
            <span>{estado.total ? `Gerando os PDFs: ${estado.feitos} de ${estado.total}` : 'Lendo os arquivos…'}</span>
            <span>{Math.round(pct)}%</span>
          </div>
          <div className="barra-export-trilho"><div className="barra-export-cheio" style={{ transform: `scaleX(${pct / 100})` }} /></div>
        </div>
      )}

      {estado.fase === 'pronto' && (
        <div className={estado.pdfs ? 'conversor-ok' : 'aviso-erro'} role="status">
          {estado.pdfs > 0 ? (
            <strong>{estado.pdfs === 1 ? 'PDF baixado.' : `${estado.pdfs} PDFs baixados num ZIP.`}{estado.marcadas > 0 && ` ${estado.marcadas} com a marca de cancelada ou substituída.`}</strong>
          ) : (
            <strong>Nenhuma NFS-e do padrão nacional nos arquivos.</strong>
          )}
          {estado.ignorados.length > 0 && (
            <span>Não reconhecidos ({estado.ignorados.length}): {estado.ignorados.slice(0, 5).join(', ')}{estado.ignorados.length > 5 ? '…' : ''}. A ferramenta lê só o XML da NFS-e nacional (NFSe/infNFSe).</span>
          )}
          {estado.falhas.length > 0 && <span>Não foi possível gerar: {estado.falhas.slice(0, 5).join(', ')}{estado.falhas.length > 5 ? '…' : ''}.</span>}
        </div>
      )}

      <ul className="conversor-fatos quieto">
        <li>DANFSe no modelo da NT 008/2026, com QR Code</li>
        <li>Junte o XML do cancelamento para marcar a nota</li>
        <li>Grátis, sem certificado e sem cadastro</li>
      </ul>
    </div>
  );
}
