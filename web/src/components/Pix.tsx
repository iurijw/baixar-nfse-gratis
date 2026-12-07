import { useEffect, useRef, useState } from 'react';
import { PIX } from '../config';
import { numero } from '../lib/formatar';
import { useMetricas } from '../lib/metricas';

/** Símbolo do Pix (Banco Central), só para indicar o meio de pagamento. */
export function PixLogo({ tamanho = 28 }: { tamanho?: number }) {
  return (
    <svg className="pix-logo" viewBox="0 0 24 24" width={tamanho} height={tamanho} role="img" aria-label="Pix">
      <path fill="currentColor" d="M5.283 18.36a3.505 3.505 0 0 0 2.493-1.032l3.6-3.6a.684.684 0 0 1 .946 0l3.613 3.613a3.504 3.504 0 0 0 2.493 1.032h.71l-4.56 4.56a3.647 3.647 0 0 1-5.156 0L4.85 18.36ZM18.428 5.627a3.505 3.505 0 0 0-2.493 1.032l-3.613 3.614a.67.67 0 0 1-.946 0l-3.6-3.6A3.505 3.505 0 0 0 5.283 5.64h-.434l4.573-4.572a3.646 3.646 0 0 1 5.156 0l4.559 4.559ZM1.068 9.422 3.79 6.699h1.492a2.483 2.483 0 0 1 1.744.722l3.6 3.6a1.73 1.73 0 0 0 2.443 0l3.614-3.613a2.482 2.482 0 0 1 1.744-.723h1.767l2.737 2.737a3.646 3.646 0 0 1 0 5.156l-2.736 2.736h-1.768a2.482 2.482 0 0 1-1.744-.722l-3.613-3.613a1.77 1.77 0 0 0-2.444 0l-3.6 3.6a2.483 2.483 0 0 1-1.744.722H3.791l-2.723-2.723a3.646 3.646 0 0 1 0-5.156" />
    </svg>
  );
}

function useCopiar() {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(PIX.copiaECola);
    } catch {
      /* sem permissão: o código continua visível para copiar à mão */
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };
  return { copiado, copiar };
}

/** QR, botão de copiar e a chave. O valor fica em aberto: a pessoa escolhe no app do banco. */
export function PixCartao({ compacto = false }: { compacto?: boolean }) {
  const { copiado, copiar } = useCopiar();
  return (
    <div className={`pix-cartao${compacto ? ' compacto' : ''}`}>
      <div className="pix-qr">
        <img src={PIX.qrCode} alt="QR Code do Pix para doação, valor livre" width="200" height="200" />
      </div>
      <div className="pix-info">
        <div className="pix-marca"><PixLogo tamanho={22} /><strong>Pix · valor livre</strong></div>
        <p className="pix-passos">Aponte a câmera do app do banco para o QR ou copie o código. Você digita o valor no app.</p>
        <button type="button" className="btn btn-pix" onClick={() => void copiar()}>
          {copiado ? 'Código copiado ✓' : 'Copiar código Pix'}
        </button>
        <p className="pix-dados">Para <strong>{PIX.nome}</strong><br />Chave aleatória <span className="mono">{PIX.chave}</span></p>
      </div>
    </div>
  );
}

const VISTO = 'baixar-nfse-gratis:pedido-doacao';

/** Já pediu nesta visita? Assim o modal aparece no primeiro download, não em todos. */
export function jaPediuDoacao(): boolean {
  try {
    return sessionStorage.getItem(VISTO) === '1';
  } catch {
    return false;
  }
}

/** Pedido de doação. Com `arquivo`, vem antes do download; sem, é só o convite (aberto pela faixa do topo). */
export function ModalDoacao({ aberto, arquivo, aoContinuar, aoFechar }: { aberto: boolean; arquivo?: string; aoContinuar?: () => void; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const m = useMetricas();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      d.showModal();
      if (arquivo) try { sessionStorage.setItem(VISTO, '1'); } catch { /* modo privado */ }
    } else if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog ref={ref} className="modal-doacao" aria-labelledby="t-modal-doacao" onCancel={(e) => { e.preventDefault(); aoFechar(); }}
      onClick={(e) => { if (e.target === ref.current) aoFechar(); }}>
      <div className="modal-corpo">
        <button type="button" className="modal-fechar" aria-label="Fechar" onClick={aoFechar}>×</button>
        <div className="modal-topo">
          <span className="modal-selo"><PixLogo tamanho={26} /></span>
          <div>
            <p className="sobretitulo">{arquivo ? 'Antes do download' : 'Doação via Pix'}</p>
            <h2 id="t-modal-doacao">Ajude a manter o site no ar com um Pix</h2>
          </div>
        </div>
        <p className="modal-texto">
          O site é grátis e não tem anúncios, mas o servidor que conversa com o Ambiente Nacional custa cerca de{' '}
          <strong>{PIX.custoAnual} por ano</strong>. Se ele poupou o seu tempo, qualquer valor ajuda.
        </p>
        {m && m.consultas > 0 && (
          <p className="modal-numeros">
            <span><strong>{numero(m.notas)}</strong> notas baixadas</span>
            <span><strong>{numero(m.consultas)}</strong> consultas feitas</span>
          </p>
        )}
        <PixCartao compacto />
        <div className="modal-acoes">
          {arquivo && aoContinuar ? (
            <>
              <button type="button" className="btn btn-primario" onClick={aoContinuar}>Continuar e baixar {arquivo}</button>
              <button type="button" className="btn btn-texto" onClick={aoContinuar}>Agora não</button>
            </>
          ) : (
            <button type="button" className="btn btn-texto" onClick={aoFechar}>Fechar</button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Faixa do topo: quanto o site já entregou e o convite para o Pix. Sem números ainda, fica só o convite. */
export function FaixaUso() {
  const m = useMetricas();
  const [aberto, setAberto] = useState(false);
  const comNumeros = !!m && m.consultas > 0;
  return (
    <>
      <button type="button" className="faixa-uso entra" style={{ '--i': 0 } as React.CSSProperties} onClick={() => setAberto(true)}>
        <span className="faixa-ponto" aria-hidden="true" />
        {comNumeros ? (
          <>
            <span><strong>{numero(m.notas)}</strong> notas baixadas</span>
            <span className="faixa-sep" aria-hidden="true">·</span>
            <span><strong>{numero(m.consultas)}</strong> consultas</span>
          </>
        ) : (
          <span>Grátis, sem anúncios, mantido por doações</span>
        )}
        <span className="faixa-pix"><PixLogo tamanho={14} /> Ajude com um Pix</span>
      </button>
      <ModalDoacao aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}
