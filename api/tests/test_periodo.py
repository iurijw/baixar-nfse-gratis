from __future__ import annotations

import asyncio
from datetime import date, timedelta

from baixar import adn, periodo


def _historia(total: int, inicio: date = date(2024, 1, 1), por_dia: int = 20) -> list[adn.Documento]:
    return [adn.Documento(nsu=n, chave=None, tipo="NFSE", tipo_evento=None, xml=None,
                          data_geracao=f"{inicio + timedelta(days=(n - 1) // por_dia)}T10:00:00")
            for n in range(1, total + 1)]


def _sondador(docs: list[adn.Documento]):
    chamadas: list[int] = []

    async def sondar(nsu: int) -> adn.Lote:
        chamadas.append(nsu)
        lote = [d for d in docs if d.nsu > nsu][: adn.TAMANHO_LOTE]
        return adn.Lote("DOCUMENTOS_LOCALIZADOS" if lote else "NENHUM_DOCUMENTO_LOCALIZADO", lote)

    return sondar, chamadas


def _conferir(total: int, de: date) -> int:
    docs = _historia(total)
    sondar, chamadas = _sondador(docs)
    inicio = asyncio.run(periodo.achar_inicio(sondar, de))
    alvo = (de - periodo.FOLGA_INICIO).isoformat()
    # nada a partir do alvo fica para trás, e o início não fica longe demais (no máximo ~2 páginas antes)
    assert all(d.data_geracao[:10] < alvo for d in docs if d.nsu <= inicio)
    primeiro_no_alvo = next((d.nsu for d in docs if d.data_geracao[:10] >= alvo), total + 1)
    assert primeiro_no_alvo - inicio <= 2 * adn.TAMANHO_LOTE + 1
    return len(chamadas)


def test_acha_o_inicio_com_poucas_sondagens():
    sondagens = _conferir(100_000, date(2036, 6, 10))  # 20 por dia desde 2024: ~5.000 dias
    assert sondagens <= 30  # em vez de 2.000 páginas


def test_periodo_antes_de_tudo_comeca_do_zero():
    assert _conferir(5_000, date(2020, 1, 1)) == 1


def test_periodo_depois_de_tudo():
    _conferir(5_000, date(2030, 1, 1))


def test_varios_tamanhos():
    for total in (1, 49, 50, 51, 120, 999, 12_345):
        for dias in (0, 1, 3, 30, 200, 700):
            _conferir(total, date(2024, 1, 2) + timedelta(days=dias))


def test_mes_da_chave():
    chave = "3550308" + "2" + "2" + "11444777000161" + "0000000000123" + "2608" + "123456789" + "0"
    assert len(chave) == 50
    assert periodo.mes_da_chave(chave) == "2026-08"
    assert periodo.mes_da_chave("CHAVE1") is None
