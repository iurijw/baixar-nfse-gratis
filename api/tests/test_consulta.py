from __future__ import annotations

import base64
import gzip
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from baixar import app as app_mod
from baixar import adn, config
from baixar.app import app

from .conftest import CNPJ, SENHA, gerar_pfx


def _item(nsu: int, xml: bytes, tipo: str = "NFSE", evento: str | None = None) -> dict:
    return {"NSU": nsu, "ChaveAcesso": f"CHAVE{nsu}", "TipoDocumento": tipo, "TipoEvento": evento,
            "ArquivoXml": base64.b64encode(gzip.compress(xml)).decode(), "DataHoraGeracao": "2026-08-07T17:24:23"}


class AdnSimulado:
    def __init__(self, paginas: dict[int, list[dict]] | None = None, rejeicao: dict | None = None):
        self.paginas = paginas or {}
        self.rejeicao = rejeicao
        self.chamadas: list[httpx.Request] = []

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.chamadas.append(req)
        if self.rejeicao:
            return httpx.Response(400, json={"StatusProcessamento": "REJEICAO", "Erros": [self.rejeicao]})
        nsu = int(req.url.path.rsplit("/", 1)[1])
        lote = self.paginas.get(nsu)
        if not lote:
            return httpx.Response(404, json={"StatusProcessamento": "NENHUM_DOCUMENTO_LOCALIZADO", "LoteDFe": []})
        return httpx.Response(200, json={"StatusProcessamento": "DOCUMENTOS_LOCALIZADOS", "LoteDFe": lote})


@pytest.fixture
def cliente(monkeypatch):
    monkeypatch.setattr(config, "PAUSA_PAGINAS", 0)
    monkeypatch.setattr(config, "INTERVALO_MESMO_CNPJ", 0)
    monkeypatch.setattr(adn, "ESPERAS_RETENTATIVA", (0, 0, 0))
    app_mod._ultimas.clear()
    yield TestClient(app)
    app.state.transport = None


def _consultar(cliente, pfx, **extra):
    dados = {"senha": SENHA, "cnpj": CNPJ, "nsu": "0", **extra}
    r = cliente.post("/api/consultas", data=dados, files={"certificado": ("c.pfx", pfx)})
    linhas = [json.loads(x) for x in r.text.splitlines() if x.strip()] if r.status_code == 200 else []
    return r, linhas


def test_baixa_notas_e_eventos_em_varias_paginas(cliente, pfx, nfse_xml):
    pagina1 = [_item(i, nfse_xml) for i in range(1, 51)]
    pagina2 = [_item(51, nfse_xml), _item(52, b"<evento><e101101></e101101></evento>", "EVENTO", "CANCELAMENTO")]
    sim = AdnSimulado({0: pagina1, 50: pagina2})
    app.state.transport = httpx.MockTransport(sim)
    r, linhas = _consultar(cliente, pfx)
    assert r.status_code == 200
    tipos = [x["t"] for x in linhas]
    assert tipos[0] == "inicio" and tipos[-1] == "fim"
    docs = [x for x in linhas if x["t"] == "doc"]
    assert len(docs) == 51
    assert docs[0]["resumo"]["papel"] == "emitida"
    assert docs[0]["resumo"]["valor_servico"] == 490.0
    assert "pdf" not in docs[0]
    ev = [x for x in linhas if x["t"] == "evento"][0]
    assert ev["situacao"] == "cancelada"
    assert linhas[-1] == {"t": "fim", "cnpj": CNPJ, "motivo": "fim", "nsu": 52, "notas": 51, "eventos": 1}
    assert sim.chamadas[0].url.params["cnpjConsulta"] == CNPJ
    assert [c.url.path.rsplit("/", 1)[1] for c in sim.chamadas] == ["0", "50"]


def test_sem_pdf(cliente, pfx, nfse_xml):
    app.state.transport = httpx.MockTransport(AdnSimulado({0: [_item(1, nfse_xml)]}))
    _, linhas = _consultar(cliente, pfx, pdf="false")
    doc = [x for x in linhas if x["t"] == "doc"][0]
    assert "pdf" not in doc and doc["xml"]


def test_procuracao_recusada_vira_erro_com_dica(cliente, pfx):
    app.state.transport = httpx.MockTransport(AdnSimulado(rejeicao={"Codigo": "E2245", "Descricao": "Sem procuração"}))
    _, linhas = _consultar(cliente, pfx, cnpj="11222333000181")
    erro = linhas[-1]
    assert erro["t"] == "erro"
    assert erro["erro"]["mensagens"][0]["codigo"] == "E2245"
    assert "procuração" in erro["erro"]["mensagens"][0]["dica"]


def test_nada_encontrado(cliente, pfx):
    app.state.transport = httpx.MockTransport(AdnSimulado())
    _, linhas = _consultar(cliente, pfx, nsu="999")
    assert linhas[-1]["t"] == "fim" and linhas[-1]["nsu"] == 999 and linhas[-1]["notas"] == 0


def test_senha_errada(cliente, pfx):
    r = cliente.post("/api/consultas", data={"senha": "x", "cnpj": CNPJ}, files={"certificado": ("c.pfx", pfx)})
    assert r.status_code == 400
    assert "Senha" in r.json()["erro"]["resumo"]


def test_certificado_vencido(cliente):
    velho = gerar_pfx(dias=-1)
    r = cliente.post("/api/consultas", data={"senha": SENHA, "cnpj": CNPJ}, files={"certificado": ("c.pfx", velho)})
    assert r.status_code == 400 and "vencido" in r.json()["erro"]["resumo"]


def test_cnpj_invalido(cliente, pfx):
    r = cliente.post("/api/consultas", data={"senha": SENHA, "cnpj": "123"}, files={"certificado": ("c.pfx", pfx)})
    assert r.status_code == 400


def test_mesma_consulta_em_sequencia_espera(cliente, pfx, monkeypatch):
    monkeypatch.setattr(config, "INTERVALO_MESMO_CNPJ", 60)
    app.state.transport = httpx.MockTransport(AdnSimulado())
    assert _consultar(cliente, pfx)[0].status_code == 200
    r, _ = _consultar(cliente, pfx)
    assert r.status_code == 429


def test_saude(cliente):
    assert cliente.get("/api/saude").json()["ok"] is True


class AdnPorCnpj(AdnSimulado):
    """Responde notas para um CNPJ e rejeita (sem procuração) os outros."""

    def __init__(self, xml: bytes, com_procuracao: set[str]):
        super().__init__()
        self.xml = xml
        self.ok = com_procuracao

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.chamadas.append(req)
        if req.url.params["cnpjConsulta"] not in self.ok:
            return httpx.Response(400, json={"StatusProcessamento": "REJEICAO",
                                             "Erros": [{"Codigo": "E2245", "Descricao": "Sem procuração"}]})
        nsu = int(req.url.path.rsplit("/", 1)[1])
        if nsu == 0:
            return httpx.Response(200, json={"StatusProcessamento": "DOCUMENTOS_LOCALIZADOS",
                                             "LoteDFe": [_item(1, self.xml)]})
        return httpx.Response(404, json={"StatusProcessamento": "NENHUM_DOCUMENTO_LOCALIZADO", "LoteDFe": []})


def test_lote_de_cnpjs_continua_depois_de_rejeicao(cliente, pfx, nfse_xml):
    outro, terceiro = "11222333000181", "45987654000102"
    sim = AdnPorCnpj(nfse_xml, {CNPJ, terceiro})
    app.state.transport = httpx.MockTransport(sim)
    r, linhas = _consultar(cliente, pfx, cnpj=f"{CNPJ},{outro},{terceiro}", nsu="0,0,0")
    assert r.status_code == 200
    empresas = [x for x in linhas if x["t"] == "empresa"]
    assert [e["cnpj"] for e in empresas] == [CNPJ, outro, terceiro] and empresas[0]["total"] == 3
    fins = {x["cnpj"]: x for x in linhas if x["t"] in ("fim", "erro")}
    assert fins[CNPJ]["t"] == "fim" and fins[terceiro]["t"] == "fim"
    assert fins[outro]["t"] == "erro" and fins[outro]["erro"]["mensagens"][0]["codigo"] == "E2245"
    assert {x["cnpj"] for x in linhas if x["t"] == "doc"} == {CNPJ, terceiro}


def test_lote_com_cnpj_repetido_e_recusado(cliente, pfx):
    r, _ = _consultar(cliente, pfx, cnpj=f"{CNPJ},{CNPJ}")
    assert r.status_code == 400


class AdnQueDerruba(AdnSimulado):
    """Derruba a conexão nas primeiras `falhas` chamadas, depois responde normalmente."""

    def __init__(self, paginas, falhas: int):
        super().__init__(paginas)
        self.falhas = falhas

    def __call__(self, req: httpx.Request) -> httpx.Response:
        if self.falhas:
            self.falhas -= 1
            raise httpx.ReadError("Connection reset by peer", request=req)
        return super().__call__(req)


def test_conexao_derrubada_e_repetida(cliente, pfx, nfse_xml):
    sim = AdnQueDerruba({0: [_item(1, nfse_xml)]}, falhas=2)
    app.state.transport = httpx.MockTransport(sim)
    _, linhas = _consultar(cliente, pfx, pdf="false")
    assert linhas[-1]["t"] == "fim" and linhas[-1]["notas"] == 1


def test_conexao_que_cai_sempre_vira_erro_para_retomar(cliente, pfx, nfse_xml):
    app.state.transport = httpx.MockTransport(AdnQueDerruba({0: [_item(1, nfse_xml)]}, falhas=99))
    _, linhas = _consultar(cliente, pfx, pdf="false")
    assert linhas[-1]["t"] == "erro" and linhas[-1]["erro"]["tipo"] == "indisponivel"


def test_numeros_guarda_por_um_minuto(cliente, monkeypatch):
    from baixar import app as modulo

    chamadas = []
    real = httpx.AsyncClient

    def falso(*a, **kw):
        def resp(req):
            chamadas.append(req.url)
            return httpx.Response(200, json={"consultas": 3, "notas": 40})
        return real(transport=httpx.MockTransport(resp))

    monkeypatch.setattr(modulo.httpx, "AsyncClient", falso)
    monkeypatch.setitem(modulo._numeros, "dados", None)
    for _ in range(3):
        r = cliente.get("/api/numeros")
        assert r.json() == {"consultas": 3, "notas": 40}
    assert len(chamadas) == 1


def test_periodo_filtra_pela_emissao(cliente, pfx, nfse_xml):
    emissao = app_mod.resumir(app_mod.NFSeDoc.from_bytes(nfse_xml), CNPJ)["emissao"][:10]
    app.state.transport = httpx.MockTransport(AdnSimulado({0: [_item(1, nfse_xml), _item(2, nfse_xml)]}))
    _, linhas = _consultar(cliente, pfx, de=emissao, ate=emissao)
    assert any(x["t"] == "busca" and x.get("pronto") for x in linhas)
    assert len([x for x in linhas if x["t"] == "doc"]) == 2
    app_mod._ultimas.clear()
    _, linhas = _consultar(cliente, pfx, de="2000-01-01", ate="2000-01-31")
    assert not [x for x in linhas if x["t"] == "doc"]
    assert linhas[-1]["t"] == "fim"


def test_periodo_invertido(cliente, pfx):
    r, _ = _consultar(cliente, pfx, de="2026-02-01", ate="2026-01-01")
    assert r.status_code == 400


def test_periodo_por_competencia_e_processamento(cliente, pfx, nfse_xml):
    res = app_mod.resumir(app_mod.NFSeDoc.from_bytes(nfse_xml), CNPJ)
    app.state.transport = httpx.MockTransport(AdnSimulado({0: [_item(1, nfse_xml)]}))
    for criterio, campo in (("competencia", "competencia"), ("processamento", "processamento")):
        app_mod._ultimas.clear()
        dia = res[campo][:10]
        _, linhas = _consultar(cliente, pfx, de=dia, ate=dia, criterio=criterio)
        assert len([x for x in linhas if x["t"] == "doc"]) == 1, criterio
    r, _ = _consultar(cliente, pfx, de="2026-01-01", criterio="vencimento")
    assert r.status_code == 400
