# Imagem única: o site (React, compilado) e a API (Python) no mesmo processo.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv \
    BAIXAR_WEB_DIST=/app/web
RUN apt-get update && apt-get install -y --no-install-recommends fonts-liberation \
    && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
WORKDIR /app
COPY api/pyproject.toml api/uv.lock api/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY api/src ./src
RUN uv sync --frozen --no-dev
COPY --from=web /web/dist /app/web
ARG BAIXAR_COMMIT=""
ENV BAIXAR_COMMIT=$BAIXAR_COMMIT
# Sem volume e sem gravação em disco: o certificado só existe na memória (e em /dev/shm, durante a conexão).
USER nobody
EXPOSE 8080
CMD ["/app/.venv/bin/baixar-nfse-gratis"]
