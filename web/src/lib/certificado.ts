/**
 * Leitura do certificado A1 (.pfx/.p12) no próprio navegador, antes de qualquer envio:
 * confere a senha e mostra titular, CNPJ/CPF e validade. A chave privada não é usada aqui.
 */
import forge from 'node-forge';

export interface InfoCertificado {
  titular: string;
  cnpj: string | null;
  cpf: string | null;
  emissor: string;
  validoAte: Date;
  diasParaVencer: number;
  vencido: boolean;
}

export class ErroCertificado extends Error {
  constructor(
    msg: string,
    public tipo: 'senha' | 'arquivo',
  ) {
    super(msg);
  }
}

const OID_CNPJ = '2.16.76.1.3.3';
const OID_CPF = '2.16.76.1.3.1';

export function lerCertificado(bytes: ArrayBuffer, senha: string): InfoCertificado {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const der = forge.util.binary.raw.encode(new Uint8Array(bytes));
    const asn1 = forge.asn1.fromDer(der);
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, senha);
  } catch (e) {
    const msg = String((e as Error)?.message || e).toLowerCase();
    if (msg.includes('mac') || msg.includes('password') || msg.includes('invalid password')) {
      throw new ErroCertificado('Senha incorreta para este certificado.', 'senha');
    }
    throw new ErroCertificado('Este arquivo não parece um certificado A1 (.pfx ou .p12).', 'arquivo');
  }
  const bags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  const certs = bags.map((b) => b.cert).filter((c): c is forge.pki.Certificate => !!c);
  if (!certs.length) throw new ErroCertificado('O arquivo não tem certificado dentro.', 'arquivo');
  // O certificado do titular é o que não é de autoridade certificadora.
  const cert =
    certs.find((c) => {
      const bc = c.getExtension('basicConstraints') as { cA?: boolean } | null;
      return !bc || !bc.cA;
    }) || certs[0];

  const cn = String(cert.subject.getField('CN')?.value ?? '');
  const emissor = String(cert.issuer.getField('CN')?.value ?? '');
  let cnpj: string | null = null;
  let cpf: string | null = null;
  const san = cert.getExtension('subjectAltName') as { altNames?: Array<{ type: number; value: unknown }> } | null;
  for (const alt of san?.altNames ?? []) {
    if (alt.type !== 0 || !Array.isArray(alt.value)) continue;
    try {
      const partes = alt.value as forge.asn1.Asn1[];
      const oid = forge.asn1.derToOid(partes[0].value as string);
      const texto = textoDe(partes[1]);
      if (oid === OID_CNPJ) {
        const m = texto.match(/[0-9A-Z]{12}[0-9]{2}/);
        if (m) cnpj = m[0];
      } else if (oid === OID_CPF) {
        const d = texto.replace(/\D/g, '');
        if (d.length >= 19) cpf = d.slice(8, 19);
      }
    } catch {
      /* campo fora do padrão: segue sem ele */
    }
  }
  if (!cnpj) {
    const m = cn.match(/:([0-9A-Z]{12}[0-9]{2})\b/);
    if (m) cnpj = m[1];
  }
  if (!cnpj && !cpf) {
    const m = cn.match(/:(\d{11})\b/);
    if (m) cpf = m[1];
  }
  const validoAte = cert.validity.notAfter;
  const dias = Math.floor((validoAte.getTime() - Date.now()) / 86400000);
  return {
    titular: cn.split(':')[0].trim() || cn,
    cnpj,
    cpf,
    emissor,
    validoAte,
    diasParaVencer: dias,
    vencido: dias < 0,
  };
}

function textoDe(n: forge.asn1.Asn1): string {
  if (typeof n.value === 'string') return n.value;
  return (n.value as forge.asn1.Asn1[]).map(textoDe).join('');
}
