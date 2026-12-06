import { useCallback, useEffect, useRef, useState } from 'react';
import { consultar, refazerPdf, type Pedido } from './consulta';
import { registrar } from './armazenamento';
import type { Ambiente, ErroApi, Evento, Nota } from './tipos';

export type Fase = 'parado' | 'fila' | 'rodando' | 'pronto' | 'erro' | 'parou';

export interface Progresso {
  fila: number | null;
  paginas: number;
  notas: number;
  eventos: number;
  nsu: number;
  inicio: number;
  fimMotivo: 'fim' | 'limite' | null;
}

export interface Resultado {
  cnpj: string;
  nome: string | null;
  ambiente: Ambiente;
  nsuInicial: number;
  notas: Nota[];
  eventos: Evento[];
}

export function useConsulta() {
  const [fase, setFase] = useState<Fase>('parado');
  const [prog, setProg] = useState<Progresso>({ fila: null, paginas: 0, notas: 0, eventos: 0, nsu: 0, inicio: 0, fimMotivo: null });
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [res, setRes] = useState<Resultado | null>(null);
  const [ultimas, setUltimas] = useState<Nota[]>([]);
  const abort = useRef<AbortController | null>(null);
  const notasRef = useRef<Nota[]>([]);
  const eventosRef = useRef<Evento[]>([]);
  const pedidoRef = useRef<{ p: Pedido; nome: string | null } | null>(null);
  const avisar = useRef(false);

  const publicar = useCallback(() => {
    setRes((r) => (r ? { ...r, notas: [...notasRef.current], eventos: [...eventosRef.current] } : r));
  }, []);

  const iniciar = useCallback(
    async (p: Pedido, nome: string | null, continuar = false) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      pedidoRef.current = { p, nome };
      if (!continuar) {
        notasRef.current = [];
        eventosRef.current = [];
        setUltimas([]);
      }
      setRes({ cnpj: p.cnpj, nome, ambiente: p.ambiente, nsuInicial: continuar ? (res?.nsuInicial ?? p.nsu) : p.nsu,
        notas: [...notasRef.current], eventos: [...eventosRef.current] });
      setErro(null);
      setFase('rodando');
      setProg((x) => ({ fila: null, paginas: continuar ? x.paginas : 0, notas: notasRef.current.length,
        eventos: eventosRef.current.length, nsu: p.nsu, inicio: Date.now(), fimMotivo: null }));

      let lote = 0;
      let wake: WakeLockSentinel | null = null;
      try {
        wake = await navigator.wakeLock?.request('screen');
      } catch {
        /* sem wake lock */
      }
      const porChave = new Map(notasRef.current.map((n, i) => [n.chave, i]));
      let ultimoNsu = p.nsu;
      let novas = 0;

      await consultar(
        p,
        (e) => {
          if (e.t === 'fila') {
            setFase('fila');
            setProg((x) => ({ ...x, fila: e.posicao }));
          } else if (e.t === 'inicio') {
            setFase('rodando');
            setProg((x) => ({ ...x, fila: null }));
          } else if (e.t === 'nota') {
            if (porChave.has(e.nota.chave)) return;
            porChave.set(e.nota.chave, notasRef.current.length);
            notasRef.current.push(e.nota);
            novas++;
            lote++;
            if (lote % 5 === 1) setUltimas(notasRef.current.slice(-4).reverse());
          } else if (e.t === 'evento') {
            eventosRef.current.push(e.evento);
            const i = e.evento.chave ? porChave.get(e.evento.chave) : undefined;
            if (i !== undefined && e.evento.situacao) {
              const n = notasRef.current[i];
              n.resumo = { ...n.resumo, situacao: e.evento.situacao };
              if (n.pdf) {
                const marca = e.evento.situacao;
                void refazerPdf(n.xml, marca).then((pdf) => {
                  if (pdf) {
                    n.pdf = pdf;
                    publicar();
                  }
                });
              }
            }
          } else if (e.t === 'pagina') {
            ultimoNsu = e.nsu;
            setProg((x) => ({ ...x, paginas: x.paginas + 1, notas: notasRef.current.length, eventos: eventosRef.current.length, nsu: e.nsu }));
            setUltimas(notasRef.current.slice(-4).reverse());
            publicar();
            registrar(p.cnpj, p.ambiente, e.nsu, 0, nome);
          } else if (e.t === 'fim') {
            ultimoNsu = e.nsu;
            setProg((x) => ({ ...x, nsu: e.nsu, notas: notasRef.current.length, eventos: eventosRef.current.length, fimMotivo: e.motivo }));
            setFase('pronto');
          } else if (e.t === 'erro') {
            if (e.nsu != null) ultimoNsu = Math.max(ultimoNsu, e.nsu);
            setProg((x) => ({ ...x, nsu: ultimoNsu }));
            setErro(e.erro);
            setFase('erro');
          }
        },
        ac.signal,
      );
      try {
        await wake?.release();
      } catch {
        /* já liberado */
      }
      publicar();
      if (ultimoNsu > p.nsu || novas) registrar(p.cnpj, p.ambiente, ultimoNsu, novas, nome);
      if (ac.signal.aborted) setFase('parou');
      if (avisar.current && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Consulta de NFS-e terminou', { body: `${notasRef.current.length} notas prontas para baixar.` });
      }
    },
    [publicar, res?.nsuInicial],
  );

  const parar = useCallback(() => {
    abort.current?.abort();
    setFase('parou');
    publicar();
  }, [publicar]);

  const retomar = useCallback(() => {
    const ped = pedidoRef.current;
    if (!ped) return;
    void iniciar({ ...ped.p, nsu: prog.nsu }, ped.nome, true);
  }, [iniciar, prog.nsu]);

  const limpar = useCallback(() => {
    abort.current?.abort();
    notasRef.current = [];
    eventosRef.current = [];
    setRes(null);
    setFase('parado');
    setErro(null);
    setUltimas([]);
  }, []);

  useEffect(() => {
    const base = 'Baixar NFS-e Grátis';
    if (fase === 'rodando') document.title = `(${prog.notas}) Buscando notas · ${base}`;
    else if (fase === 'pronto') document.title = `${prog.notas} notas prontas · ${base}`;
    else document.title = `${base}: download de NFS-e em lote`;
  }, [fase, prog.notas]);

  return { fase, prog, erro, res, ultimas, iniciar, parar, retomar, limpar, avisar };
}
