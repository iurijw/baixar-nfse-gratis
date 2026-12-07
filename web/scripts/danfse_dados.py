"""Gera os dados do DANFSe do navegador (web/src/lib/danfse/dados.ts e municipios.json).

Rodar a partir de api/:  uv run --with pillow --with reportlab python ../web/scripts/danfse_dados.py
Fontes: tabelas de códigos (api/src/baixar/nfse/codes.py), municípios do IBGE, larguras da Helvetica (padrão do PDF,
mesmas métricas da Arial pedida na NT 008) e a logo oficial do DANFSe reduzida e já comprimida para o PDF.
"""
import base64
import csv
import io
import json
import zlib
from pathlib import Path

from PIL import Image
from reportlab.pdfbase import pdfmetrics

from baixar.nfse import codes

SAIDA = Path(__file__).resolve().parents[1] / "src" / "lib" / "danfse"
DADOS = Path(codes.__file__).resolve().parents[1] / "data"
LOGO = Path(__file__).resolve().parent / "logo_nfse_horizontal.png"
LARGURA_LOGO = 480  # 4 cm impressos: 300 dpi

tabelas = {n: getattr(codes, n) for n in (
    "TP_AMB", "AMB_GER", "TP_EMIT", "C_STAT", "FIN_NFSE", "OP_SIMP_NAC", "REG_AP_TRIB_SN", "REG_ESP_TRIB",
    "TRIB_ISSQN", "TP_RET_ISSQN", "TP_IMUNIDADE", "TP_SUSP", "TP_BM", "TP_RET_PIS_COFINS")}


def larguras(nome: str) -> list[int]:
    f = pdfmetrics.getFont(nome)
    return [int(w) for w in f.widths]


img = Image.open(LOGO).convert("RGBA")
alt = round(img.height * LARGURA_LOGO / img.width)
img = img.resize((LARGURA_LOGO, alt), Image.LANCZOS)
rgb = img.convert("RGB").tobytes()
alfa = img.getchannel("A").tobytes()
logo = {
    "largura": LARGURA_LOGO,
    "altura": alt,
    "rgb": base64.b64encode(zlib.compress(rgb, 9)).decode(),
    "alfa": base64.b64encode(zlib.compress(alfa, 9)).decode(),
}

ts = [
    "// Gerado por web/scripts/danfse_dados.py: não editar à mão.",
    f"export const TABELAS: Record<string, Record<string, string>> = {json.dumps(tabelas, ensure_ascii=False)};",
    f"/** Larguras WinAnsi (milésimos do corpo) da Helvetica e da Helvetica-Bold. */",
    f"export const HELVETICA = {json.dumps(larguras('Helvetica'))};",
    f"export const HELVETICA_NEGRITO = {json.dumps(larguras('Helvetica-Bold'))};",
    f"/** Logo do DANFSe: RGB e alfa em Flate, prontos para o PDF. */",
    f"export const LOGO = {json.dumps(logo)};",
]
(SAIDA / "dados.ts").write_text("\n".join(ts) + "\n", encoding="utf-8")

with (DADOS / "municipios_ibge.csv").open(encoding="utf-8", newline="") as fh:
    mun = {r["codigo"]: f"{r['nome']}|{r['uf']}" for r in csv.DictReader(fh, delimiter=";")}
(SAIDA / "municipios.json").write_text(json.dumps(mun, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("logo", len(logo["rgb"]) + len(logo["alfa"]), "bytes b64;", len(mun), "municípios")
