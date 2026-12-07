import { useCallback, useEffect, useRef, useState } from 'react';
import { consultar, refazerPdf, type Pedido } from './consulta';
import { registrar } from './armazenamento';
import type { Ambiente, ErroApi, Evento, Nota } from './tipos';

export type Fase = 'parado' | 'fila' | 'rodando' | 'pronto' | 'erro' | 'parou';
export type EstadoEmpresa = 'esperando' | 'rodando' | 'pronta' | 'limite' | 'erro' | 'parou';

export interface EmpresaConsulta {
  cnpj: string;
  nome: string | null;
  nsuInicial: number;
  nsu: number;
  notas: number;
  estado: EstadoEmpresa;
  erro: ErroApi | null;
}

export interface Progresso {
  fila: number | null;
  paginas: number;
  notas: number;
  eventos: number;
  nsu: number;
  inicio: number;
  fimMotivo: 'fim' | 'limite' | null;
  /** Empresa da vez, num lote. */
  atual: number;
  /** Sondagens da busca do início do período (null fora dela). */
  busca: number | null;
}

export interface Resultado {
  cnpj: string;
  nome: string | null;
  ambiente: Ambiente;
  nsuInicial: number;
  empresas: EmpresaConsulta[];
  notas: Nota[];
  eventos: Evento[];
}

export interface Alvo {
  cnpj: string;
  nome: string | null;
  nsu: number;
}

type Base = Omit<Pedido, 'cnpjs' | 'nsus'>;

/** O título do index.html (o mesmo que o Google mostra), para voltar a ele quando não há consulta. */
const TITULO = typeof document !== 'undefined' ? document.title : '';

export function useConsulta() {
  const [fase, setFase] = useState<Fase>('parado');
  const [prog, setProg] = useState<Progresso>({ fila: null, paginas: 0, notas: 0, eventos: 0, nsu: 0, inicio: 0, fimMotivo: null, atual: 0, busca: null });
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [res, setRes] = useState<Resultado | null>(null);
  const [ultimas, setUltimas] = useState<Nota[]>([]);
  const abort = useRef<AbortController | null>(null);
  const notasRef = useRef<Nota[]>([]);
  const eventosRef = useRef<Evento[]>([]);
  const empresasRef = useRef<EmpresaConsulta[]>([]);
  const baseRef = useRef<Base | null>(null);
  const avisar = useRef(false);

  const publicar = useCallback(() => {
    setRes((r) => (r ? { ...r, empresas: empresasRef.current.map((e) => ({ ...e })), notas: [...notasRef.current], eventos: [...eventosRef.current] } : r));
  }, []);

  const iniciar = useCallback(
    async (base: Base, alvos: Alvo[], continuar = false) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      baseRef.current = base;
      if (!continuar) {
        notasRef.current = [];
        eventosRef.current = [];
        empresasRef.current = alvos.map((a) => ({ cnpj: a.cnpj, nome: a.nome, nsuInicial: a.nsu, nsu: a.nsu, notas: 0, estado: 'esperando', erro: null }));
        setUltimas([]);
      } else {
        const pendentes = new Set(alvos.map((a) => a.cnpj));
        for (const e of empresasRef.current) if (pendentes.has(e.cnpj)) { e.estado = 'esperando'; e.erro = null; }
      }
      const emp = (cnpj?: string) => empresasRef.current.find((e) => e.cnpj === (cnpj ?? alvos[0].cnpj));
      const primeira = empresasRef.current[0];
      setRes({ cnpj: primeira.cnpj, nome: primeira.nome, ambiente: base.ambiente, nsuInicial: primeira.nsuInicial,
        empresas: empresasRef.current.map((e) => ({ ...e })), notas: [...notasRef.current], eventos: [...eventosRef.current] });
      setErro(null);
      setFase('rodando');
      setProg((x) => ({ fila: null, paginas: continuar ? x.paginas : 0, notas: notasRef.current.length,
        eventos: eventosRef.current.length, nsu: alvos[0].nsu, inicio: Date.now(), fimMotivo: null, busca: null,
        atual: empresasRef.current.findIndex((e) => e.cnpj === alvos[0].cnpj) }));

      let lote = 0;
      let wake: WakeLockSentinel | null = null;
      try {
        wake = await navigator.wakeLock?.request('screen');
      } catch {
        /* sem wake lock */
      }
      const porChave = new Map(notasRef.current.map((n, i) => [`${n.cnpj}:${n.chave}`, i]));
      const novas = new Map<string, number>();
      if (alvos.length === 1) {
        const e = emp();
        if (e) e.estado = 'rodando';
      }

      await consultar(
        { ...base, cnpjs: alvos.map((a) => a.cnpj), nsus: alvos.map((a) => a.nsu) },
        (ev) => {
          if (ev.t === 'fila') {
            setFase('fila');
            setProg((x) => ({ ...x, fila: ev.posicao }));
          } else if (ev.t === 'empresa') {
            const e = emp(ev.cnpj);
            if (e) e.estado = 'rodando';
            setProg((x) => ({ ...x, nsu: ev.nsu, atual: empresasRef.current.findIndex((y) => y.cnpj === ev.cnpj) }));
            publicar();
          } else if (ev.t === 'inicio') {
            setFase('rodando');
            setProg((x) => ({ ...x, fila: null }));
          } else if (ev.t === 'busca') {
            setProg((x) => ({ ...x, busca: ev.pronto ? null : ev.sondagens, nsu: ev.nsu ?? x.nsu }));
          } else if (ev.t === 'nota') {
            const k = `${ev.nota.cnpj}:${ev.nota.chave}`;
            if (porChave.has(k)) return;
            porChave.set(k, notasRef.current.length);
            notasRef.current.push(ev.nota);
            novas.set(ev.nota.cnpj, (novas.get(ev.nota.cnpj) ?? 0) + 1);
            const e = emp(ev.nota.cnpj);
            if (e) e.notas++;
            lote++;
            if (lote % 5 === 1) setUltimas(notasRef.current.slice(-4).reverse());
          } else if (ev.t === 'evento') {
            eventosRef.current.push(ev.evento);
            const i = ev.evento.chave ? porChave.get(`${ev.evento.cnpj}:${ev.evento.chave}`) : undefined;
            if (i !== undefined && ev.evento.situacao) {
              const n = notasRef.current[i];
              n.resumo = { ...n.resumo, situacao: ev.evento.situacao };
              if (n.pdf) {
                void refazerPdf(n.xml, ev.evento.situacao).then((pdf) => {
                  if (pdf) {
                    n.pdf = pdf;
                    publicar();
                  }
                });
              }
            }
          } else if (ev.t === 'pagina') {
            const e = emp(ev.cnpj);
            if (e) e.nsu = Math.max(e.nsu, ev.nsu);
            setProg((x) => ({ ...x, paginas: x.paginas + 1, notas: notasRef.current.length, eventos: eventosRef.current.length, nsu: ev.nsu }));
            setUltimas(notasRef.current.slice(-4).reverse());
            publicar();
            if (e) registrar(e.cnpj, base.ambiente, ev.nsu, 0, e.nome);
          } else if (ev.t === 'fim') {
            const e = emp(ev.cnpj);
            if (e) {
              e.nsu = Math.max(e.nsu, ev.nsu);
              e.estado = ev.motivo === 'limite' ? 'limite' : 'pronta';
            }
            setProg((x) => ({ ...x, nsu: ev.nsu, notas: notasRef.current.length, eventos: eventosRef.current.length,
              fimMotivo: ev.motivo === 'limite' || x.fimMotivo === 'limite' ? 'limite' : 'fim' }));
            publicar();
          } else if (ev.t === 'erro') {
            // Erro sem CNPJ (rede, HTTP) vale para a empresa da vez e as que faltam.
            const alvo = ev.cnpj ? emp(ev.cnpj) : empresasRef.current.find((e) => e.estado === 'rodando') ?? emp();
            if (alvo) {
              if (ev.nsu != null) alvo.nsu = Math.max(alvo.nsu, ev.nsu);
              alvo.estado = 'erro';
              alvo.erro = ev.erro;
            }
            if (!ev.cnpj || alvos.length === 1) setErro(ev.erro);
            setProg((x) => ({ ...x, nsu: alvo?.nsu ?? x.nsu }));
            publicar();
          }
        },
        ac.signal,
      );
      try {
        await wake?.release();
      } catch {
        /* já liberado */
      }
      for (const e of empresasRef.current) {
        if (e.estado === 'rodando' || e.estado === 'esperando') e.estado = ac.signal.aborted ? 'parou' : e.estado === 'rodando' ? 'parou' : 'esperando';
        if (novas.has(e.cnpj) || e.nsu > e.nsuInicial) registrar(e.cnpj, base.ambiente, e.nsu, novas.get(e.cnpj) ?? 0, e.nome);
      }
      publicar();
      const todas = empresasRef.current;
      if (ac.signal.aborted) setFase('parou');
      else if (todas.every((e) => e.estado === 'erro')) setFase('erro');
      else if (todas.some((e) => e.estado === 'esperando' || e.estado === 'parou')) setFase('erro');
      else setFase('pronto');
      if (avisar.current && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Consulta de NFS-e terminou', { body: `${notasRef.current.length} notas prontas para baixar.` });
      }
    },
    [publicar],
  );

  const parar = useCallback(() => {
    abort.current?.abort();
    setFase('parou');
    publicar();
  }, [publicar]);

  /** Empresas que dá para continuar: interrompidas, com erro passageiro ou com mais notas além do limite. */
  const pendentes = useCallback(
    () => empresasRef.current.filter((e) => e.estado === 'parou' || e.estado === 'esperando' || e.estado === 'limite'
      || (e.estado === 'erro' && e.erro?.tipo !== 'rejeicao' && e.erro?.tipo !== 'intervalo')),
    [],
  );

  const retomar = useCallback(() => {
    const base = baseRef.current;
    const lista = pendentes();
    if (!base || !lista.length) return;
    void iniciar(base, lista.map((e) => ({ cnpj: e.cnpj, nome: e.nome, nsu: e.nsu })), true);
  }, [iniciar, pendentes]);

  const limpar = useCallback(() => {
    abort.current?.abort();
    notasRef.current = [];
    eventosRef.current = [];
    empresasRef.current = [];
    setRes(null);
    setFase('parado');
    setErro(null);
    setUltimas([]);
  }, []);

  useEffect(() => {
    const base = 'Baixar NFS-e Grátis';
    if (fase === 'rodando') document.title = `(${prog.notas}) Buscando notas · ${base}`;
    else if (fase === 'pronto') document.title = `${prog.notas} notas prontas · ${base}`;
    else document.title = TITULO;
  }, [fase, prog.notas]);

  return { fase, prog, erro, res, ultimas, iniciar, parar, retomar, pendentes, limpar, avisar };
}
