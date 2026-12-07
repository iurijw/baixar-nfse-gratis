"""Consulta por período: achar o NSU de onde começar sem percorrer a história toda da empresa.

O ADN não diz o NSU de uma nota (nem pela chave). Mas cada página da distribuição traz o NSU e a data de geração
de cada documento, e os dois crescem juntos. Então dá para achar o ponto de início com uma busca exponencial seguida
de busca binária: umas 2 × log2(documentos) sondagens em vez de documentos / 50 páginas.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable
from datetime import date, timedelta

from baixar import adn

# A data de geração no ADN nunca é anterior à emissão, mas o fuso (UTC × Brasília) pode mudar o dia.
FOLGA_INICIO = timedelta(days=1)
# Notas de municípios conveniados podem chegar ao ADN alguns dias depois da emissão: seguimos um pouco além do fim.
FOLGA_FIM = timedelta(days=7)
MAX_SONDAGENS = 80

_DATA_XML = re.compile(rb"<dhProc>(\d{4}-\d{2}-\d{2})")


def data_doc(d: adn.Documento) -> str | None:
    """Dia (AAAA-MM-DD) em que o documento entrou no ADN."""
    if d.data_geracao and re.match(r"\d{4}-\d{2}-\d{2}", d.data_geracao):
        return d.data_geracao[:10]
    if d.xml:
        m = _DATA_XML.search(d.xml)
        if m:
            return m.group(1).decode()
    return None


def mes_da_chave(chave: str | None) -> str | None:
    """AAAA-MM de emissão gravado na chave de acesso da NFS-e (50 dígitos: posições 37 a 40, AAMM)."""
    if not chave or len(chave) != 50 or not chave.isdigit():
        return None
    return f"20{chave[36:38]}-{chave[38:40]}"


class Sondagem:
    def __init__(self, lote: adn.Lote):
        self.docs = [(d.nsu, data_doc(d)) for d in lote.documentos if d.nsu is not None]

    @property
    def vazia(self) -> bool:
        return not self.docs

    def primeira(self) -> str:
        return next((dt for _, dt in self.docs if dt), "9999-12-31")

    def ultima(self) -> str:
        return next((dt for _, dt in reversed(self.docs) if dt), "0000-01-01")

    def ultimo_antes(self, alvo: str) -> int | None:
        nsus = [n for n, dt in self.docs if dt and dt < alvo]
        return max(nsus) if nsus else None


async def achar_inicio(sondar: Callable[[int], Awaitable[adn.Lote]], de: date,
                       ao_sondar: Callable[[int], None] | None = None) -> int:
    """Maior NSU cujos documentos (e todos os anteriores) são de antes de ``de``. Começar dali não perde nada."""
    alvo = (de - FOLGA_INICIO).isoformat()
    feitas = 0

    async def olhar(nsu: int) -> Sondagem:
        nonlocal feitas
        feitas += 1
        if ao_sondar:
            ao_sondar(feitas)
        return Sondagem(await sondar(nsu))

    s = await olhar(0)
    if s.vazia or s.primeira() >= alvo:
        return 0
    lo = s.ultimo_antes(alvo) or 0
    if s.ultima() >= alvo:
        return lo

    # Exponencial: dobra o salto até passar do alvo (ou do fim da história).
    salto = adn.TAMANHO_LOTE * 2
    hi: int | None = None
    while hi is None:
        if feitas >= MAX_SONDAGENS:
            return lo
        k = lo + salto
        s = await olhar(k)
        if s.vazia or s.primeira() >= alvo:
            hi = k
        else:
            lo = max(lo, s.ultimo_antes(alvo) or lo)
            if s.ultima() >= alvo:
                return lo
            salto *= 2

    # Binária entre lo (antes do alvo) e hi (depois dele): para quando sobra menos de uma página.
    while hi - lo > adn.TAMANHO_LOTE and feitas < MAX_SONDAGENS:
        meio = (lo + hi) // 2
        s = await olhar(meio)
        if s.vazia or s.primeira() >= alvo:
            hi = meio
        else:
            lo = max(lo, s.ultimo_antes(alvo) or lo)
            if s.ultima() >= alvo:
                return lo
    return lo
