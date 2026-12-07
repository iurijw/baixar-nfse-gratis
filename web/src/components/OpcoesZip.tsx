import { OPCOES_PADRAO, ORGANIZACOES, nomeBase, pastaDaNota, type OpcoesZip } from '../lib/exportar';
import type { Nota } from '../lib/tipos';

const CHAVE = 'baixar-nfse-gratis:zip';

/** As escolhas ficam só neste navegador. */
export function lerOpcoesZip(): OpcoesZip {
  try {
    return { ...OPCOES_PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') };
  } catch {
    return OPCOES_PADRAO;
  }
}

function gravar(o: OpcoesZip) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(o));
  } catch {
    /* modo privado */
  }
}

const NOMES: Array<[OpcoesZip['nome'], string]> = [
  ['numero-doc', 'Número + CNPJ do cliente/fornecedor'],
  ['numero-nome', 'Número + nome do cliente/fornecedor'],
  ['chave', 'Chave de acesso'],
];

export function OpcoesZipPainel({ opcoes, aoMudar, exemplo, varias }: {
  opcoes: OpcoesZip;
  aoMudar: (o: OpcoesZip) => void;
  exemplo?: Nota;
  varias: boolean;
}) {
  const mudar = <K extends keyof OpcoesZip>(k: K, v: OpcoesZip[K]) => {
    const o = { ...opcoes, [k]: v };
    gravar(o);
    aoMudar(o);
  };
  const usaMes = opcoes.organizacao === 'tipo-mes' || opcoes.organizacao === 'mes-tipo' || opcoes.organizacao === 'mes';
  const caminho = exemplo ? pastaDaNota(exemplo, opcoes) : '';
  const base = exemplo ? nomeBase(exemplo, opcoes) : 'NFSe_412_11222333000181';

  return (
    <div className="opcoes-zip" id="opcoes-zip">
      <fieldset className="opcoes-zip-org">
        <legend>Pastas dentro do ZIP</legend>
        <div className="org-grade">
          {ORGANIZACOES.map(([k, t, ex]) => (
            <label key={k} className={`org${opcoes.organizacao === k ? ' marcada' : ''}`}>
              <input type="radio" name="org-zip" checked={opcoes.organizacao === k} onChange={() => mudar('organizacao', k)} />
              <strong>{t}</strong>
              <span className="mono quieto">{ex}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="opcoes-zip-lado">
        <div className="campo">
          <label htmlFor="zip-nome">Nome dos arquivos</label>
          <select id="zip-nome" value={opcoes.nome} onChange={(e) => mudar('nome', e.target.value as OpcoesZip['nome'])}>
            {NOMES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </div>
        {usaMes && (
          <div className="campo">
            <label htmlFor="zip-data">Mês da pasta pela data de</label>
            <select id="zip-data" value={opcoes.data} onChange={(e) => mudar('data', e.target.value as OpcoesZip['data'])}>
              <option value="competencia">Competência</option>
              <option value="emissao">Emissão</option>
            </select>
          </div>
        )}
        <div className="marcas">
          <label className="marca"><input type="checkbox" checked={opcoes.pdf} onChange={(e) => mudar('pdf', e.target.checked)} /> PDF (DANFSe) de cada nota</label>
          <label className="marca"><input type="checkbox" checked={opcoes.separar} disabled={!opcoes.pdf} onChange={(e) => mudar('separar', e.target.checked)} /> XML e PDF em pastas separadas</label>
          <label className="marca"><input type="checkbox" checked={opcoes.canceladasAParte} onChange={(e) => mudar('canceladasAParte', e.target.checked)} /> Canceladas e substituídas à parte</label>
          <label className="marca"><input type="checkbox" checked={opcoes.planilha} onChange={(e) => mudar('planilha', e.target.checked)} /> Planilha Excel junto</label>
        </div>
      </div>

      <div className="opcoes-zip-previa" aria-label="Exemplo de caminho no ZIP">
        <span className="quieto">Exemplo:</span>{' '}
        <code>
          {varias && <span className="previa-empresa">11444777000161_EMPRESA/</span>}
          {caminho}
          {opcoes.separar && opcoes.pdf ? 'xml/' : ''}
          <strong>{base}.xml</strong>
        </code>
      </div>
    </div>
  );
}
