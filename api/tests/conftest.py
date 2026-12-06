from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

CNPJ = "11444777000161"
SENHA = "segredo"


def gerar_pfx(cnpj: str = CNPJ, senha: str = SENHA, dias: int = 365) -> bytes:
    """e-CNPJ falso (mesmo formato dos reais: CNPJ no otherName 2.16.76.1.3.3)."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    nome = x509.Name([x509.NameAttribute(NameOID.COUNTRY_NAME, "BR"),
                      x509.NameAttribute(NameOID.COMMON_NAME, f"EMPRESA TESTE LTDA:{cnpj}")])
    other = x509.OtherName(x509.ObjectIdentifier("2.16.76.1.3.3"), b"\x04\x0e" + cnpj.encode())
    agora = datetime.now(UTC)
    cert = (
        x509.CertificateBuilder().subject_name(nome).issuer_name(nome).public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(agora - timedelta(days=2)).not_valid_after(agora + timedelta(days=dias))
        .add_extension(x509.SubjectAlternativeName([other]), critical=False)
        .sign(key, hashes.SHA256())
    )
    return pkcs12.serialize_key_and_certificates(b"t", key, cert, None,
                                                  serialization.BestAvailableEncryption(senha.encode()))


@pytest.fixture(scope="session")
def pfx() -> bytes:
    return gerar_pfx()


@pytest.fixture(scope="session")
def nfse_xml() -> bytes:
    return (Path(__file__).parent / "nfse_exemplo.xml").read_bytes()
