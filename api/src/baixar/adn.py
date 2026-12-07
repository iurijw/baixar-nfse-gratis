"""Distribuição de documentos do ADN (Ambiente de Dados Nacional) por NSU, com mTLS.

``GET {adn}/contribuintes/DFe/{NSU}?lote=true&cnpjConsulta={CNPJ}`` devolve até 50 documentos depois do NSU
(NFS-e e eventos em que o CNPJ aparece). Respostas em PascalCase; 404 **com corpo** = nada encontrado; 400 com corpo
= rejeição. Sem ``StatusProcessamento`` a resposta não veio do serviço. Baseado no cliente do Emissor em Planilha.
"""

from __future__ import annotations

import asyncio
import base64
import gzip
import logging
import ssl
from dataclasses import dataclass, field
from typing import Any

import httpx

from baixar import config
from baixar.nfse.constants import Ambiente
from baixar.nfse.errors import MensagemSefin, extrair_mensagens

log = logging.getLogger(__name__)

TAMANHO_LOTE = 50

DICAS = {
    "E2245": "Este certificado não tem procuração para consultar este CNPJ. A empresa precisa cadastrar a procuração "
    "para o CNPJ ou CPF do certificado no Emissor Nacional (nfse.gov.br) ou no e-CAC, com acesso à NFS-e.",
    "E2220": "Não há documentos depois deste NSU.",
}


class AdnError(Exception):
    """Falha da consulta com mensagem pronta para o usuário."""

    def __init__(self, resumo: str, mensagens: list[MensagemSefin] | None = None, *, tipo: str = "rejeicao",
                 causa: str = ""):
        super().__init__(resumo)
        self.resumo = resumo
        self.mensagens = mensagens or []
        self.tipo = tipo
        self.causa = causa or tipo

    def as_dict(self) -> dict[str, Any]:
        return {
            "tipo": self.tipo,
            "resumo": self.resumo,
            "mensagens": [
                {"codigo": m.codigo, "descricao": m.descricao, "complemento": m.complemento, "dica": m.dica}
                for m in self.mensagens
            ],
        }


@dataclass
class Documento:
    nsu: int | None
    chave: str | None
    tipo: str  # NFSE | EVENTO | DPS | PEDIDO_REGISTRO_EVENTO | CNC ...
    tipo_evento: str | None
    xml: bytes | None
    data_geracao: str | None


@dataclass
class Lote:
    status: str  # DOCUMENTOS_LOCALIZADOS | NENHUM_DOCUMENTO_LOCALIZADO
    documentos: list[Documento] = field(default_factory=list)


def cliente(ctx: ssl.SSLContext | None, *, transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
    kw: dict[str, Any] = {
        "timeout": httpx.Timeout(60.0, connect=15.0),
        # não reaproveitar conexão parada há mais de alguns segundos: o ADN costuma fechá-las do lado dele
        "limits": httpx.Limits(max_connections=2, keepalive_expiry=4.0),
        "headers": {"Accept": "application/json", "User-Agent": config.VER_APLIC},
    }
    if transport is not None:
        kw["transport"] = transport
    else:
        kw["verify"] = ctx
    return httpx.AsyncClient(**kw)


# Esperas antes de cada nova tentativa quando a falha é passageira (conexão derrubada, 5xx, 429).
ESPERAS_RETENTATIVA: tuple[float, ...] = (2.0, 5.0, 12.0)


async def distribuicao(http: httpx.AsyncClient, ambiente: Ambiente, nsu: int, cnpj_consulta: str) -> Lote:
    """Uma página da distribuição. Falhas de rede e do servidor do ADN são repetidas algumas vezes antes de virar erro:
    o ADN às vezes derruba a conexão reaproveitada entre uma página e outra."""
    for tentativa, espera in enumerate((*ESPERAS_RETENTATIVA, None)):
        try:
            return await _pagina(http, ambiente, nsu, cnpj_consulta)
        except AdnError as exc:
            if exc.tipo != "indisponivel" or espera is None:
                raise
            log.info("adn instável (%s); tentativa %d de novo em %.0f s", exc.causa, tentativa + 2, espera)
            await asyncio.sleep(espera)
    raise AssertionError("inalcançável")


async def _pagina(http: httpx.AsyncClient, ambiente: Ambiente, nsu: int, cnpj_consulta: str) -> Lote:
    url = f"{ambiente.adn_url}/contribuintes/DFe/{nsu}"
    try:
        resp = await http.get(url, params={"lote": "true", "cnpjConsulta": cnpj_consulta})
    except httpx.ConnectError as exc:
        if _alerta_certificado(exc):
            raise _recusa_certificado() from exc
        raise AdnError("Não foi possível conectar ao Ambiente Nacional. Tente de novo em alguns minutos.",
                       tipo="indisponivel", causa="conexao") from exc
    except (httpx.ReadError, httpx.WriteError, httpx.RemoteProtocolError) as exc:
        if _alerta_certificado(exc):
            raise _recusa_certificado() from exc
        raise AdnError("A conexão com o Ambiente Nacional caiu várias vezes seguidas. Retome a consulta em alguns minutos.",
                       tipo="indisponivel", causa=type(exc).__name__) from exc
    except httpx.TimeoutException as exc:
        raise AdnError("O Ambiente Nacional demorou demais para responder. Retome a consulta.",
                       tipo="indisponivel", causa="timeout") from exc
    return _lote(resp)


def _lote(resp: httpx.Response) -> Lote:
    try:
        dados = resp.json()
    except ValueError:
        dados = None
    status = _get(dados, "StatusProcessamento")
    if not isinstance(status, str):
        if resp.status_code in (401, 403, 495, 496):
            raise _recusa_certificado()
        if resp.status_code == 429:
            raise AdnError("O Ambiente Nacional pediu para esperar (muitas consultas). Tente de novo mais tarde.", tipo="indisponivel", causa="429")
        if resp.status_code >= 500:
            raise AdnError(f"O Ambiente Nacional está fora do ar (HTTP {resp.status_code}). Tente de novo mais tarde.", tipo="indisponivel",
                           causa=str(resp.status_code))
        raise AdnError(f"Resposta inesperada do Ambiente Nacional (HTTP {resp.status_code}).", extrair_mensagens(resp.text[:2000]))
    status = status.upper()
    if status == "REJEICAO":
        mensagens = extrair_mensagens(_get(dados, "Erros") or [])
        for m in mensagens:
            m.dica = DICAS.get((m.codigo or "").upper()) or m.dica
        if any((m.codigo or "").upper() == "E2220" for m in mensagens):
            return Lote("NENHUM_DOCUMENTO_LOCALIZADO")
        if not mensagens:
            mensagens = [MensagemSefin(None, f"O ADN recusou a consulta sem dizer o motivo (HTTP {resp.status_code}).",
                                       dica="Confira se o CNPJ está certo e se o certificado é dele ou tem procuração.")]
        raise AdnError("O Ambiente Nacional recusou a consulta", mensagens)
    docs = []
    for item in _get(dados, "LoteDFe") or []:
        nsu = _get(item, "NSU")
        docs.append(
            Documento(
                nsu=int(nsu) if nsu is not None else None,
                chave=_get(item, "ChaveAcesso"),
                tipo=str(_get(item, "TipoDocumento") or "").upper(),
                tipo_evento=str(_get(item, "TipoEvento")).upper() if _get(item, "TipoEvento") else None,
                xml=_decodificar(_get(item, "ArquivoXml")),
                data_geracao=_get(item, "DataHoraGeracao"),
            )
        )
    return Lote(status, docs)


def _recusa_certificado() -> AdnError:
    return AdnError(
        "O Ambiente Nacional recusou o certificado",
        [MensagemSefin(None, "A conexão foi recusada na verificação do certificado digital.",
                       dica="Use um certificado A1 ICP-Brasil válido (e-CNPJ ou e-CPF). Certificados de teste ou "
                       "vencidos são recusados.")],
        tipo="autenticacao",
    )


def _alerta_certificado(exc: Exception) -> bool:
    t = str(exc).lower()
    return any(k in t for k in ("certificate", "handshake", "alert", "tlsv1"))


def _decodificar(valor: Any) -> bytes | None:
    """``ArquivoXml``: gzip+base64 (documentado); tolera base64 puro ou XML em texto."""
    if not valor or not isinstance(valor, str):
        return None
    if valor.lstrip().startswith("<"):
        return valor.encode("utf-8")
    try:
        bruto = base64.b64decode(valor)
    except ValueError:
        return None
    if bruto[:2] == b"\x1f\x8b":
        try:
            return gzip.decompress(bruto)
        except OSError:
            return None
    return bruto if bruto.lstrip().startswith(b"<") else None


def _get(d: Any, chave: str) -> Any:
    if not isinstance(d, dict):
        return None
    if chave in d:
        return d[chave]
    low = chave.lower()
    for k, v in d.items():
        if k.lower() == low:
            return v
    return None
