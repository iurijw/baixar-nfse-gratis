"""Resumo de uma NFS-e para a tabela e a planilha (o navegador monta a planilha com estes campos)."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any

from baixar.nfse import codes
from baixar.nfse.constants import NS_NFSE
from baixar.nfse.xml_reader import NFSeDoc

_NS = {"n": NS_NFSE}

# Eventos que tiram a nota de circulação (mesma regra do emissor).
EVENTOS_CANCELAMENTO = {"101101", "105104", "305101", "CANCELAMENTO", "CANCELAMENTO_POR_DECISAO_JUDICIAL",
                        "CANCELAMENTO_POR_OFICIO"}
EVENTOS_SUBSTITUICAO = {"105102", "CANCELAMENTO_POR_SUBSTITUICAO"}


def _num(v: str | None) -> float | None:
    if v in (None, ""):
        return None
    try:
        return float(Decimal(v))
    except InvalidOperation:
        return None


def _qualquer(doc: NFSeDoc, nome: str) -> str | None:
    """Primeiro elemento com esse nome em qualquer lugar da NFS-e (grupos que mudam de lugar entre leiautes)."""
    res = doc.root.xpath(f".//n:{nome}", namespaces=_NS)
    return res[0].text.strip() if res and res[0].text else None


def _municipio(cod: str | None) -> str | None:
    if not cod:
        return None
    return codes.municipio_uf(cod) or cod


def papel(prestador: str | None, tomador: str | None, intermediario: str | None, cnpj: str) -> str:
    if prestador == cnpj:
        return "emitida"
    if tomador == cnpj:
        return "recebida"
    if intermediario == cnpj:
        return "intermediada"
    raiz = cnpj[:8]
    if prestador and len(prestador) == 14 and prestador[:8] == raiz:
        return "emitida"
    if tomador and len(tomador) == 14 and tomador[:8] == raiz:
        return "recebida"
    return "outra"


def resumir(doc: NFSeDoc, cnpj_consulta: str) -> dict[str, Any]:
    d = doc.dps
    prest = d("prest/CNPJ") or d("prest/CPF") or d("prest/NIF")
    toma = d("toma/CNPJ") or d("toma/CPF") or d("toma/NIF")
    interm = d("interm/CNPJ") or d("interm/CPF") or d("interm/NIF")
    ret_iss = d("valores/trib/tribMun/tpRetISSQN")
    return {
        "chave": doc.chave,
        "numero": doc.numero,
        "papel": papel(prest, toma, interm, cnpj_consulta),
        "emissao": d("dhEmi"),
        "processamento": doc.t("dhProc"),
        "competencia": d("dCompet"),
        "ambiente": "producao" if d("tpAmb") == "1" else "homologacao",
        "prestador_doc": prest,
        "prestador_nome": doc.t("emit/xNome") or d("prest/xNome"),
        "prestador_municipio": doc.t("xLocEmi"),
        "tomador_doc": toma,
        "tomador_nome": d("toma/xNome"),
        "intermediario_doc": interm,
        "municipio_incidencia": doc.t("xLocIncid") or _municipio(doc.t("cLocIncid")),
        "codigo_servico": d("serv/cServ/cTribNac"),
        "codigo_municipal": d("serv/cServ/cTribMun"),
        "nbs": d("serv/cServ/cNBS"),
        "servico": doc.t("xTribNac"),
        "descricao": d("serv/cServ/xDescServ"),
        "valor_servico": _num(d("valores/vServPrest/vServ")),
        "desconto_incondicionado": _num(d("valores/vDescCondIncond/vDescIncond")),
        "base_calculo": _num(doc.t("valores/vBC")),
        "aliquota_iss": _num(doc.t("valores/pAliqAplic")),
        "valor_iss": _num(doc.t("valores/vISSQN")),
        "iss_retido": ret_iss in ("2", "3"),
        "retencao_irrf": _num(d("valores/trib/tribFed/vRetIRRF")),
        "retencao_csll": _num(d("valores/trib/tribFed/vRetCSLL")),
        "retencao_inss": _num(d("valores/trib/tribFed/vRetCP")),
        "valor_pis": _num(d("valores/trib/tribFed/piscofins/vPis")),
        "valor_cofins": _num(d("valores/trib/tribFed/piscofins/vCofins")),
        "total_retido": _retido_efetivo(doc),
        "total_retido_nota": _num(doc.t("valores/vTotalRet")),
        "valor_liquido": _num(doc.t("valores/vLiq")),
        "valor_ibs": _num(_qualquer(doc, "vIBSTot")),
        "valor_cbs": _num(_qualquer(doc, "vCBS")),
        "simples_nacional": d("prest/regTrib/opSimpNac") in ("2", "3"),
        "situacao": "autorizada",
    }


def _retido_efetivo(doc: NFSeDoc) -> float | None:
    """Retenções que de fato saem do valor: serviço − descontos − líquido.

    O ``vTotalRet`` da nota nem sempre bate com isso: há prefeituras (ex.: notas de Campinas que chegam pelo
    convênio) que preenchem ali o ISS próprio, não retido, e o líquido continua igual ao bruto. O ``vLiq`` é o
    que o tomador paga, então é a referência. Sem ``vLiq``, fica o ``vTotalRet``.
    """
    d = doc.dps
    serv = _num(d("valores/vServPrest/vServ"))
    liq = _num(doc.t("valores/vLiq"))
    if serv is None or liq is None:
        return _num(doc.t("valores/vTotalRet"))
    desc = (_num(d("valores/vDescCondIncond/vDescIncond")) or 0) + (_num(d("valores/vDescCondIncond/vDescCond")) or 0)
    return max(0.0, round(serv - desc - liq, 2))
