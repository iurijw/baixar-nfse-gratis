"""API do Baixar NFS-e Grátis: consulta a distribuição do ADN com o certificado do usuário e devolve tudo em stream.

Regra da casa: nada do usuário é guardado. O certificado, a senha, o CNPJ e as notas só existem na memória durante a
requisição; os logs têm só contagens e tempos.
"""

from __future__ import annotations

import asyncio
import base64
import logging
import re
import time
from collections.abc import AsyncIterator
from datetime import date
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel

from baixar import adn, config, periodo
from baixar.nfse.certificate import Certificado, CertificadoError
from baixar.nfse.constants import Ambiente
from baixar.nfse.danfse.render import gerar_danfse
from baixar.nfse.xml_reader import NFSeDoc, NfseXmlError
from baixar.resumo import EVENTOS_CANCELAMENTO, EVENTOS_SUBSTITUICAO, resumir

log = logging.getLogger("baixar")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

CNPJ_RE = re.compile(r"^[0-9A-Z]{12}[0-9]{2}$")

app = FastAPI(title="Baixar NFS-e Grátis", docs_url=None, redoc_url=None, openapi_url=None)
app.state.transport = None  # testes trocam por um ADN simulado

_vagas = asyncio.Semaphore(config.MAX_CONSULTAS)
_na_fila = 0
_ultimas: dict[str, float] = {}


def _linha(obj: dict[str, Any]) -> bytes:
    import json

    return (json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def _b64(b: bytes | None) -> str | None:
    return base64.b64encode(b).decode("ascii") if b else None


def _erro(status: int, resumo: str, dica: str | None = None, *, tipo: str = "validacao") -> JSONResponse:
    return JSONResponse(
        {"erro": {"tipo": tipo, "resumo": resumo, "mensagens": [{"descricao": resumo, "dica": dica}] if dica else []}},
        status_code=status,
        headers={"Cache-Control": "no-store"},
    )


@app.middleware("http")
async def cabecalhos(request: Request, call_next):
    resp: Response = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
    resp.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; "
        "frame-src https://challenges.cloudflare.com; connect-src 'self' https://brasilapi.com.br "
        "https://challenges.cloudflare.com; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
        "font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    )
    return resp


@app.get("/api/saude")
async def saude() -> dict[str, Any]:
    return {
        "ok": True,
        "versao": config.APP_VERSION,
        "commit": config.COMMIT,
        "turnstile": config.TURNSTILE_SITEKEY or None,
        "consultas_em_andamento": config.MAX_CONSULTAS - _vagas._value,  # noqa: SLF001
        "na_fila": _na_fila,
    }


# Números públicos servidos daqui, com cópia em memória por 1 minuto: cada visita ao site não vira uma
# requisição ao Worker do contador (o plano grátis do Cloudflare tem 100 mil por dia na conta toda).
NUMEROS_CACHE_S = 60
_numeros: dict[str, Any] = {"dados": None, "em": 0.0}
_numeros_trava = asyncio.Lock()


@app.get("/api/numeros")
async def numeros() -> Response:
    async with _numeros_trava:
        if _numeros["dados"] is None or time.monotonic() - _numeros["em"] > NUMEROS_CACHE_S:
            try:
                async with httpx.AsyncClient(timeout=5) as http:
                    r = await http.get(config.METRICAS_URL)
                r.raise_for_status()
                j = r.json()
                _numeros["dados"] = {"consultas": int(j["consultas"]), "notas": int(j["notas"])}
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                log.warning("contador público indisponível")
            _numeros["em"] = time.monotonic()  # falhou: tenta de novo só daqui a 1 minuto
    if _numeros["dados"] is None:
        return JSONResponse({"erro": "indisponível"}, status_code=503, headers={"Cache-Control": "no-store"})
    return JSONResponse(_numeros["dados"], headers={"Cache-Control": f"public, max-age={NUMEROS_CACHE_S}"})


async def _turnstile_ok(token: str, ip: str | None) -> bool:
    if not config.TURNSTILE_SECRET:
        return True
    if not token:
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            r = await http.post(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data={"secret": config.TURNSTILE_SECRET, "response": token, **({"remoteip": ip} if ip else {})},
            )
        return bool(r.json().get("success"))
    except (httpx.HTTPError, ValueError):
        log.warning("turnstile indisponível; consulta liberada")
        return True


@app.post("/api/consultas")
async def consultar(
    request: Request,
    certificado: UploadFile = File(...),
    senha: str = Form(""),
    cnpj: str = Form(...),
    nsu: str = Form("0"),
    ambiente: str = Form("producao"),
    pdf: bool = Form(True),
    turnstile: str = Form(""),
    de: str = Form(""),
    ate: str = Form(""),
):
    """Uma empresa ou um lote (procurador): `cnpj` e `nsu` aceitam listas separadas por vírgula, na mesma ordem."""
    pfx = await certificado.read(config.MAX_PFX_BYTES + 1)
    if len(pfx) > config.MAX_PFX_BYTES:
        return _erro(413, "O arquivo é grande demais para um certificado A1.", "Escolha o arquivo .pfx ou .p12.")
    cnpjs = [re.sub(r"[^0-9A-Za-z]", "", c).upper() for c in cnpj.split(",") if c.strip()]
    if not cnpjs or any(not CNPJ_RE.match(c) for c in cnpjs):
        return _erro(400, "CNPJ inválido.", "Digite os 14 caracteres do CNPJ da empresa das notas.")
    if len(cnpjs) > config.MAX_CNPJS_LOTE:
        return _erro(400, f"No máximo {config.MAX_CNPJS_LOTE} empresas por consulta.", "Divida a lista em partes.")
    if len(set(cnpjs)) != len(cnpjs):
        return _erro(400, "Há CNPJ repetido na lista.", "Deixe cada empresa uma vez só.")
    try:
        nsus = [int(x) for x in nsu.split(",")] if nsu.strip() else [0]
    except ValueError:
        return _erro(400, "NSU inválido.", "Use 0 para começar do início.")
    if len(nsus) == 1:
        nsus = nsus * len(cnpjs)
    if len(nsus) != len(cnpjs) or any(n < 0 for n in nsus):
        return _erro(400, "NSU inválido.", "Use 0 para começar do início.")
    try:
        inicio_periodo = date.fromisoformat(de) if de else None
        fim_periodo = date.fromisoformat(ate) if ate else None
    except ValueError:
        return _erro(400, "Data do período inválida.", "Use datas no formato AAAA-MM-DD.")
    if inicio_periodo and fim_periodo and fim_periodo < inicio_periodo:
        return _erro(400, "O fim do período vem antes do início.", "Confira as datas.")
    filtro = (inicio_periodo, fim_periodo) if inicio_periodo or fim_periodo else None
    amb = Ambiente.HOMOLOGACAO if ambiente == "homologacao" else Ambiente.PRODUCAO
    ip = request.headers.get("fly-client-ip") or (request.client.host if request.client else None)
    if not await _turnstile_ok(turnstile, ip):
        return _erro(403, "A verificação contra robôs falhou.", "Recarregue a página e tente de novo.", tipo="turnstile")

    try:
        cert = Certificado(pfx, senha)
    except CertificadoError as exc:
        return _erro(400, str(exc), "Confira o arquivo e a senha do certificado.", tipo="certificado")
    finally:
        del pfx, senha
    if cert.info.vencido:
        return _erro(400, "Este certificado está vencido.", "O Ambiente Nacional só aceita certificado válido.", tipo="certificado")

    agora = time.monotonic()
    for k, v in list(_ultimas.items()):
        if agora - v > config.INTERVALO_MESMO_CNPJ:
            _ultimas.pop(k, None)
    recentes: dict[str, int] = {}
    for c, n in zip(cnpjs, nsus, strict=True):
        ultima = _ultimas.get(f"{amb.value}:{c}:{n}:{de}:{ate}")
        if ultima:
            recentes[c] = int(config.INTERVALO_MESMO_CNPJ - (agora - ultima)) + 1
    if len(cnpjs) == 1 and recentes:
        return _erro(429, f"Esta mesma consulta foi feita há pouco. Aguarde {recentes[cnpjs[0]]} s.",
                     "O Ambiente Nacional pode bloquear consultas repetidas em sequência.", tipo="intervalo")
    for c, n in zip(cnpjs, nsus, strict=True):
        if c not in recentes:
            _ultimas[f"{amb.value}:{c}:{n}:{de}:{ate}"] = agora

    ctx = None if app.state.transport is not None else cert.ssl_context()
    info = cert.info
    del cert
    return StreamingResponse(
        _lote(ctx, amb, list(zip(cnpjs, nsus, strict=True)), pdf, info.titular, recentes, filtro),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


async def _lote(ctx, amb: Ambiente, itens: list[tuple[str, int]], com_pdf: bool, titular: str,
                recentes: dict[str, int], filtro: tuple[date | None, date | None] | None = None) -> AsyncIterator[bytes]:
    """Fila, depois as empresas uma a uma. Rejeição de uma (ex.: sem procuração) não para as outras."""
    global _na_fila
    inicio = time.monotonic()
    _na_fila += 1
    try:
        posicao = _na_fila
        while True:
            try:
                await asyncio.wait_for(_vagas.acquire(), timeout=2)
                break
            except TimeoutError:
                yield _linha({"t": "fila", "posicao": posicao})
    finally:
        _na_fila -= 1

    contagem = [0, 0, 0]  # páginas, notas, eventos (só para o log)
    lote = len(itens) > 1
    try:
        async with adn.cliente(ctx, transport=app.state.transport) as http:
            for i, (cnpj, nsu) in enumerate(itens):
                if lote:
                    yield _linha({"t": "empresa", "cnpj": cnpj, "indice": i, "total": len(itens), "nsu": nsu})
                if cnpj in recentes:
                    yield _linha({"t": "erro", "cnpj": cnpj, "nsu": nsu, "erro": {
                        "tipo": "intervalo", "resumo": f"Consultada há pouco; tente esta de novo em {recentes[cnpj]} s.",
                        "mensagens": []}})
                    continue
                parar = False
                async for linha, fatal in _percorrer(http, amb, cnpj, nsu, com_pdf, titular, contagem, filtro):
                    yield linha
                    parar = parar or fatal
                if parar:
                    break
                if i < len(itens) - 1:
                    await asyncio.sleep(config.PAUSA_PAGINAS)
    finally:
        _vagas.release()
        del ctx
        log.info("consulta empresas=%d paginas=%d notas=%d eventos=%d segundos=%.1f", len(itens), *contagem,
                 time.monotonic() - inicio)
        if contagem[0]:
            _somar_metricas(len(itens), contagem[1])


async def _percorrer(http, amb: Ambiente, cnpj: str, nsu: int, com_pdf: bool, titular: str,
                     contagem: list[int], filtro: tuple[date | None, date | None] | None = None,
                     ) -> AsyncIterator[tuple[bytes, bool]]:
    """Linhas de uma empresa. O bool diz se o erro impede as próximas (certificado recusado, ADN fora).

    Com ``filtro`` (período de emissão): começando do zero, acha o NSU de início por busca binária; só entrega as
    notas emitidas no período (e os eventos de notas daqueles meses) e para um pouco depois do fim dele."""
    paginas = notas = eventos = 0
    ultimo = nsu
    de, ate = filtro or (None, None)
    de_txt, ate_txt = (de.isoformat() if de else None), (ate.isoformat() if ate else None)
    parar_depois = (ate + periodo.FOLGA_FIM).isoformat() if ate else None
    try:
        yield _linha({"t": "inicio", "cnpj": cnpj, "nsu": nsu, "titular": titular, "ambiente": amb.value}), False
        if de and nsu == 0:
            feitas = [0]

            async def sondar(n: int) -> adn.Lote:
                if feitas[0] > 1:
                    await asyncio.sleep(config.PAUSA_BUSCA)
                contagem[0] += 1
                return await adn.distribuicao(http, amb, n, cnpj)

            def marcar(n: int) -> None:
                feitas[0] = n

            busca = asyncio.create_task(periodo.achar_inicio(sondar, de, marcar))
            yield _linha({"t": "busca", "cnpj": cnpj, "sondagens": 0, "de": de_txt}), False
            while not busca.done():
                await asyncio.wait({busca}, timeout=1.5)
                if not busca.done():
                    yield _linha({"t": "busca", "cnpj": cnpj, "sondagens": feitas[0], "de": de_txt}), False
            ultimo = busca.result()
            log.info("busca por período: %d sondagens", feitas[0])
            yield _linha({"t": "busca", "cnpj": cnpj, "sondagens": feitas[0], "de": de_txt, "nsu": ultimo,
                          "pronto": True}), False
        while True:
            lote = await adn.distribuicao(http, amb, ultimo, cnpj)
            paginas += 1
            contagem[0] += 1
            for d in lote.documentos:
                if d.nsu is not None:
                    ultimo = max(ultimo, d.nsu)
                if d.tipo == "NFSE" and d.xml:
                    try:
                        doc = NFSeDoc.from_bytes(d.xml)
                    except NfseXmlError:
                        continue
                    res = resumir(doc, cnpj)
                    emissao = (res.get("emissao") or "")[:10]
                    if filtro and emissao and ((de_txt and emissao < de_txt) or (ate_txt and emissao > ate_txt)):
                        continue
                    pdf_bytes = await asyncio.to_thread(gerar_danfse, d.xml) if com_pdf else None
                    notas += 1
                    contagem[1] += 1
                    yield _linha({"t": "doc", "cnpj": cnpj, "nsu": d.nsu, "chave": d.chave or res["chave"], "resumo": res,
                                  "xml": _b64(d.xml), "pdf": _b64(pdf_bytes)}), False
                elif d.tipo == "EVENTO":
                    mes = periodo.mes_da_chave(d.chave)
                    if filtro and mes and ((de_txt and mes < de_txt[:7]) or (ate_txt and mes > ate_txt[:7])):
                        continue
                    ev = (d.tipo_evento or _tipo_evento(d.xml) or "").upper()
                    situacao = ("cancelada" if ev in EVENTOS_CANCELAMENTO
                                else "substituida" if ev in EVENTOS_SUBSTITUICAO else None)
                    eventos += 1
                    contagem[2] += 1
                    yield _linha({"t": "evento", "cnpj": cnpj, "nsu": d.nsu, "chave": d.chave, "evento": ev,
                                  "situacao": situacao, "xml": _b64(d.xml)}), False
            fim = lote.status == "NENHUM_DOCUMENTO_LOCALIZADO" or len(lote.documentos) < adn.TAMANHO_LOTE
            if parar_depois and any((periodo.data_doc(d) or "") > parar_depois for d in lote.documentos):
                fim = True
            yield _linha({"t": "pagina", "cnpj": cnpj, "pagina": paginas, "nsu": ultimo,
                          "documentos": len(lote.documentos), "notas": notas, "eventos": eventos}), False
            if fim or paginas >= config.MAX_PAGINAS:
                yield _linha({"t": "fim", "cnpj": cnpj, "motivo": "fim" if fim else "limite", "nsu": ultimo,
                              "notas": notas, "eventos": eventos}), False
                return
            await asyncio.sleep(config.PAUSA_PAGINAS)
    except adn.AdnError as exc:
        yield _linha({"t": "erro", "cnpj": cnpj, "nsu": ultimo, "erro": exc.as_dict()}), exc.tipo != "rejeicao"
    except Exception:  # noqa: BLE001
        log.exception("falha inesperada na consulta")
        yield _linha({"t": "erro", "cnpj": cnpj, "nsu": ultimo, "erro": {"tipo": "interno",
                      "resumo": "Erro inesperado no servidor. O que já chegou está salvo no seu navegador; "
                      "retome a consulta.", "mensagens": []}}), True


_tarefas: set[asyncio.Task] = set()


def _somar_metricas(consultas: int, notas: int) -> None:
    """Soma no contador público, sem esperar e sem atrapalhar a consulta se o contador falhar."""
    if not config.METRICAS_TOKEN or app.state.transport is not None:
        return

    async def enviar() -> None:
        try:
            async with httpx.AsyncClient(timeout=10) as http:
                await http.post(config.METRICAS_URL, json={"consultas": consultas, "notas": notas},
                                headers={"Authorization": f"Bearer {config.METRICAS_TOKEN}"})
        except httpx.HTTPError:
            log.warning("contador público indisponível")

    t = asyncio.create_task(enviar())
    _tarefas.add(t)
    t.add_done_callback(_tarefas.discard)


def _tipo_evento(xml: bytes | None) -> str | None:
    if not xml:
        return None
    m = re.search(rb"<e(\d{6})[\s>]", xml)
    return m.group(1).decode() if m else None


class PedidoDanfse(BaseModel):
    xml: str  # base64
    marca: str | None = None  # "cancelada" | "substituida"


@app.post("/api/danfse")
async def danfse(p: PedidoDanfse) -> Response:
    if len(p.xml) > 2_000_000:
        return _erro(413, "XML grande demais.")
    try:
        xml = base64.b64decode(p.xml)
        pdf = await asyncio.to_thread(gerar_danfse, xml, cancelada=p.marca == "cancelada",
                                      substituida=p.marca == "substituida")
    except (ValueError, NfseXmlError) as exc:
        return _erro(400, f"Não foi possível gerar o PDF: {exc}")
    return Response(pdf, media_type="application/pdf", headers={"Cache-Control": "no-store"})


# --- site estático (web/dist) ---------------------------------------------------------------------
if config.WEB_DIST and Path(config.WEB_DIST).is_dir():
    _dist = Path(config.WEB_DIST).resolve()

    @app.get("/{caminho:path}", include_in_schema=False)
    async def site(caminho: str) -> Response:
        alvo = (_dist / caminho).resolve()
        if caminho and alvo.is_file() and _dist in alvo.parents:
            cache = "public, max-age=31536000, immutable" if caminho.startswith("assets/") else "public, max-age=300"
            return FileResponse(alvo, headers={"Cache-Control": cache})
        if caminho.startswith("api/"):
            return JSONResponse({"erro": "não encontrado"}, status_code=404)
        # O site é uma página só: outro caminho mostra a página, mas com 404 (sem "soft 404" no Google).
        status = 200 if caminho in ("", "index.html") else 404
        return FileResponse(_dist / "index.html", status_code=status, headers={"Cache-Control": "no-cache"})


def main() -> None:
    import uvicorn

    uvicorn.run("baixar.app:app", host="0.0.0.0", port=8080, access_log=False, proxy_headers=True,
                forwarded_allow_ips="*")
