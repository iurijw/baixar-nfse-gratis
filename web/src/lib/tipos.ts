export type Papel = 'emitida' | 'recebida' | 'intermediada' | 'outra';
export type Situacao = 'autorizada' | 'cancelada' | 'substituida';
export type Ambiente = 'producao' | 'homologacao';

export interface Resumo {
  chave: string;
  numero: string | null;
  papel: Papel;
  emissao: string | null;
  processamento: string | null;
  competencia: string | null;
  ambiente: Ambiente;
  prestador_doc: string | null;
  prestador_nome: string | null;
  prestador_municipio: string | null;
  tomador_doc: string | null;
  tomador_nome: string | null;
  intermediario_doc: string | null;
  municipio_incidencia: string | null;
  codigo_servico: string | null;
  codigo_municipal: string | null;
  nbs: string | null;
  servico: string | null;
  descricao: string | null;
  valor_servico: number | null;
  desconto_incondicionado: number | null;
  base_calculo: number | null;
  aliquota_iss: number | null;
  valor_iss: number | null;
  iss_retido: boolean;
  retencao_irrf: number | null;
  retencao_csll: number | null;
  retencao_inss: number | null;
  valor_pis: number | null;
  valor_cofins: number | null;
  /** Retido de fato: serviço − descontos − líquido. */
  total_retido: number | null;
  /** vTotalRet como veio na nota (algumas prefeituras põem o ISS próprio aqui). */
  total_retido_nota: number | null;
  valor_liquido: number | null;
  valor_ibs: number | null;
  valor_cbs: number | null;
  simples_nacional: boolean;
  situacao: Situacao;
}

export interface Nota {
  /** Empresa consultada (o CNPJ da consulta, não o do prestador). */
  cnpj: string;
  nsu: number | null;
  chave: string;
  resumo: Resumo;
  xml: Uint8Array;
  pdf: Uint8Array | null;
}

export interface Evento {
  cnpj: string;
  nsu: number | null;
  chave: string | null;
  evento: string;
  situacao: Situacao | null;
  xml: Uint8Array | null;
}

export interface MensagemErro {
  codigo?: string | null;
  descricao: string;
  complemento?: string | null;
  dica?: string | null;
}

export interface ErroApi {
  tipo: string;
  resumo: string;
  mensagens: MensagemErro[];
}
