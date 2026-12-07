from __future__ import annotations

from pathlib import Path

from baixar.nfse.xml_reader import NFSeDoc
from baixar.resumo import resumir

XML = (Path(__file__).parent / "nfse_exemplo.xml").read_text()
CNPJ = "11444777000161"


def _resumo(xml: str) -> dict:
    return resumir(NFSeDoc.from_bytes(xml.encode()), CNPJ)


def test_vtotalret_com_iss_proprio_nao_vira_retencao():
    # Como nas notas de Campinas: vTotalRet com o ISS próprio, mas líquido igual ao bruto e ISS não retido.
    r = _resumo(XML.replace("<vLiq>490.00</vLiq>", "<vTotalRet>14.70</vTotalRet><vLiq>490.00</vLiq>"))
    assert r["iss_retido"] is False
    assert r["total_retido"] == 0
    assert r["total_retido_nota"] == 14.70
    assert r["valor_liquido"] == r["valor_servico"] == 490.00


def test_retencao_de_verdade_sai_do_liquido():
    r = _resumo(XML.replace("<vLiq>490.00</vLiq>", "<vTotalRet>7.35</vTotalRet><vLiq>482.65</vLiq>"))
    assert r["total_retido"] == 7.35
