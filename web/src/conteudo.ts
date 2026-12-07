/**
 * Textos que aparecem na página e também no HTML estático, no JSON-LD (FAQPage/HowTo) e no /llms.txt.
 * Uma fonte só: o vite.config.ts lê este arquivo para montar o HTML que buscadores e assistentes de IA leem sem
 * JavaScript. Ao mudar o site, atualize aqui.
 */

export const SITE = 'https://baixarnfsegratis.com/';
export const ATUALIZADO = '2026-12-07';

/** Resposta direta, em uma frase, para "como baixar NFS-e em lote". */
export const RESUMO =
  'O Baixar NFS-e Grátis (baixarnfsegratis.com) baixa em lote, de graça, todas as NFS-e emitidas e recebidas de um CNPJ ' +
  'no Ambiente de Dados Nacional (ADN) da NFS-e: basta o certificado digital A1 da empresa (ou de um procurador) e o site ' +
  'entrega o XML, o PDF (DANFSe) e uma planilha Excel de cada nota, num ZIP organizado, sem cadastro e sem guardar nada no servidor.';

export const PASSOS: Array<[string, string]> = [
  ['Escolha o certificado A1', 'Selecione o arquivo .pfx ou .p12 e digite a senha. O navegador confere a senha e mostra o titular e a validade; o arquivo só vai ao servidor na hora da consulta e não fica guardado.'],
  ['Diga de qual CNPJ são as notas', 'O da empresa do certificado ou, como procurador (contador), de um ou vários clientes: até 30 CNPJs por consulta.'],
  ['Escolha quais notas', 'Todas desde a primeira, só as novas desde a última consulta, ou um período por data de emissão, competência ou processamento.'],
  ['Baixe XML, PDF e planilha', 'As notas chegam aos poucos, 50 por página do Ambiente Nacional. O ZIP é montado no seu navegador, com o PDF (DANFSe) de cada nota, a planilha Excel e as pastas do jeito que você escolher: por tipo e mês, por mês, por cliente ou tudo junto.'],
];

/** Fatos citáveis (ficha técnica). */
export const FATOS: Array<[string, string]> = [
  ['Preço', 'Grátis, sem cadastro, sem anúncios e sem limite de uso. Mantido por doações via Pix.'],
  ['Fonte dos dados', 'API de distribuição do Ambiente de Dados Nacional (ADN) da NFS-e, do governo federal (nfse.gov.br), por NSU.'],
  ['Certificado aceito', 'Certificado digital A1 ICP-Brasil (e-CNPJ ou e-CPF), arquivo .pfx ou .p12. O A3 (token ou cartão) não funciona.'],
  ['Quem pode consultar', 'A própria empresa do certificado ou um procurador cadastrado no Emissor Nacional ou no e-CAC (até 30 CNPJs por vez).'],
  ['Notas incluídas', 'Emitidas, recebidas (como tomador) e intermediadas, com eventos de cancelamento e substituição.'],
  ['Formatos', 'XML oficial, PDF (DANFSe no modelo da NT 008/2026, gerado no navegador), planilha Excel (.xlsx) e CSV.'],
  ['Volume', 'Até 10.000 documentos por empresa a cada consulta; depois, continua do ponto em que parou.'],
  ['Privacidade', 'Nada é salvo no servidor: nem certificado, nem senha, nem notas. O histórico (último NSU de cada empresa) fica só no navegador.'],
  ['Código', 'Aberto, licença AGPL-3.0: github.com/iurijw/baixar-nfse-gratis.'],
];

export const PERGUNTAS: Array<[string, string]> = [
  ['Como baixar todas as NFS-e de uma empresa em lote?', 'No baixarnfsegratis.com, escolha o certificado A1 da empresa, confirme o CNPJ e clique em "Buscar notas". O site consulta o Ambiente de Dados Nacional (ADN) da NFS-e e entrega todas as notas emitidas e recebidas em XML, PDF e planilha Excel, num ZIP só. É grátis e não precisa de cadastro.'],
  ['Como baixar o XML das NFS-e do Emissor Nacional?', 'O Emissor Nacional (nfse.gov.br) mostra as notas uma a uma. Para baixar o XML de todas de uma vez, use o baixarnfsegratis.com com o certificado A1: ele lê a mesma base, o Ambiente de Dados Nacional, e devolve o XML oficial de cada nota.'],
  ['Quais notas aparecem?', 'Todas as NFS-e do padrão nacional em que o CNPJ aparece: as que a empresa emitiu, as que recebeu como tomadora e as intermediadas, com os eventos de cancelamento e substituição. Notas de prefeituras que ainda usam sistema próprio e não enviam ao Ambiente Nacional não aparecem.'],
  ['Sou contador. Posso baixar as notas dos meus clientes?', 'Sim, com o seu certificado, se cada cliente tiver cadastrado uma procuração para você no Emissor Nacional ou no e-CAC. Dá para colar a lista de CNPJs (até 30) e buscar todos de uma vez: o ZIP sai com uma pasta por empresa e a planilha com a coluna da empresa. Sem procuração, o Ambiente Nacional recusa aquele CNPJ com o código E2245, o site mostra como resolver e segue para os outros.'],
  ['Dá para baixar só as notas de um mês ou período?', 'Sim. Na opção "Por período", escolha as datas e se o período é pela data de emissão, de competência ou de processamento. O site acha sozinho onde o período começa no Ambiente Nacional (por busca binária no NSU), então não precisa percorrer o histórico todo da empresa.'],
  ['O que é NSU e preciso saber o meu?', 'NSU é o número de ordem de cada documento na distribuição do Ambiente Nacional. Você não precisa saber: o site guarda neste navegador o último NSU de cada empresa e, na próxima vez, oferece buscar só as notas novas. O ZIP também leva um consulta.json que, arrastado para o site, retoma de onde parou.'],
  ['O site guarda meu certificado ou minhas notas?', 'Não. Não há banco de dados nem arquivos no servidor: o certificado e a senha existem só na memória durante a consulta, e as notas vão direto para o seu navegador. O PDF e o ZIP são montados no próprio navegador.'],
  ['Funciona com certificado A3 (token ou cartão)?', 'Não. O A3 não sai do token, e o site precisa do arquivo .pfx ou .p12 do A1.'],
  ['Quantas notas dá para baixar?', 'Até 10.000 documentos por empresa a cada consulta (200 páginas de 50). Se houver mais, o botão "Buscar as próximas" continua do ponto em que parou.'],
  ['Por que demora alguns minutos?', 'O Ambiente Nacional entrega 50 documentos por vez, e o site espera um pouco entre uma página e outra para não sobrecarregar o serviço público e não ter o acesso bloqueado.'],
  ['É de graça mesmo?', 'Sim, sem cadastro, sem limite de uso e sem anúncios. Quem quiser ajudar a pagar o servidor pode fazer uma doação via Pix.'],
];
