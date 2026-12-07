"""Configuração por variáveis de ambiente. Nada aqui é segredo do usuário: nada do usuário é guardado."""

from __future__ import annotations

import os
from importlib.metadata import PackageNotFoundError, version

try:
    APP_VERSION = version("baixar-nfse-gratis")
except PackageNotFoundError:  # rodando direto do código-fonte
    APP_VERSION = "dev"

VER_APLIC = f"BaixarNFSeGratis_{APP_VERSION}"
COMMIT = os.environ.get("BAIXAR_COMMIT", "")[:12]

# Turnstile (Cloudflare). Sem a chave secreta, a verificação é desligada (desenvolvimento e modo local).
TURNSTILE_SECRET = os.environ.get("TURNSTILE_SECRET", "")
TURNSTILE_SITEKEY = os.environ.get("TURNSTILE_SITEKEY", "")

# Consultas ao ADN ao mesmo tempo nesta máquina; as outras esperam na fila.
MAX_CONSULTAS = int(os.environ.get("BAIXAR_MAX_CONSULTAS", "4"))
# Páginas de 50 documentos por consulta (200 = 10.000 documentos); depois o usuário continua do NSU.
MAX_PAGINAS = int(os.environ.get("BAIXAR_MAX_PAGINAS", "200"))
MAX_CNPJS_LOTE = int(os.environ.get("BAIXAR_MAX_CNPJS", "30"))
# Pausa entre páginas do ADN, em segundos (o ADN não documenta limite; na NF-e há "consumo indevido").
PAUSA_PAGINAS = float(os.environ.get("BAIXAR_PAUSA", "1.0"))
# Pausa entre as sondagens da busca do início de um período (são poucas e espaçadas).
PAUSA_BUSCA = float(os.environ.get("BAIXAR_PAUSA_BUSCA", "0.5"))
# Intervalo mínimo entre consultas que começam do mesmo NSU para o mesmo CNPJ (só em memória).
INTERVALO_MESMO_CNPJ = float(os.environ.get("BAIXAR_INTERVALO_CNPJ", "60"))
# Tamanho máximo do arquivo do certificado.
MAX_PFX_BYTES = 64 * 1024

# Pasta com o site já compilado (web/dist). Vazia = só a API.
WEB_DIST = os.environ.get("BAIXAR_WEB_DIST", "")

# Contador público (Worker no Cloudflare): só o total de consultas e de notas entregues, nada de quem consultou.
METRICAS_URL = os.environ.get("BAIXAR_METRICAS_URL", "https://baixarnfsegratis.com/api/metricas")
METRICAS_TOKEN = os.environ.get("METRICAS_TOKEN", "")
