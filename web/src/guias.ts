/**
 * Páginas de guia (SEO): uma por intenção de busca. Fonte única, como o conteudo.ts: o React mostra a página e o
 * vite.config.ts gera, no build, o HTML estático de cada uma (dist/<slug>/index.html), o JSON-LD, o sitemap e o
 * trecho do /llms.txt. Ao mudar o que o site faz, revise estes textos também.
 */

export interface Secao {
  titulo: string;
  paragrafos?: string[];
  lista?: string[];
}

export interface Guia {
  slug: string;
  /** <title> da página. */
  titulo: string;
  /** Nome curto, usado em links e no menu. */
  curto: string;
  h1: string;
  sobretitulo: string;
  descricao: string;
  /** Resposta direta, no primeiro parágrafo. */
  resumo: string;
  /** O que fica no topo: a consulta ao Ambiente Nacional ou o conversor de XML em PDF. */
  ferramenta: 'consulta' | 'pdf';
  tituloPassos: string;
  passos: Array<[string, string]>;
  secoes: Secao[];
  perguntas: Array<[string, string]>;
}

export const GUIAS_ATUALIZADO = '2026-12-08';

export const GUIAS: Guia[] = [
  {
    slug: 'baixar-xml-nfse-em-lote',
    titulo: 'Como baixar o XML das NFS-e em lote (Emissor Nacional) | Baixar NFS-e Grátis',
    curto: 'Baixar o XML das NFS-e em lote',
    h1: 'Como baixar o XML de todas as NFS-e de uma vez',
    sobretitulo: 'Guia · Emissor Nacional e Ambiente Nacional',
    descricao: 'O Emissor Nacional baixa o XML nota a nota. Veja como baixar de uma vez o XML, o PDF e uma planilha de todas as NFS-e de um CNPJ com o certificado A1, de graça.',
    resumo:
      'O Emissor Nacional da NFS-e (nfse.gov.br) mostra as notas numa lista e baixa o XML de uma por vez. Para baixar o XML ' +
      'de todas as notas de um CNPJ de uma vez, use a consulta desta página com o certificado A1: ela lê o Ambiente de Dados ' +
      'Nacional (ADN), a mesma base do Emissor, e entrega um ZIP com o XML oficial, o PDF e uma planilha de cada nota, de graça.',
    ferramenta: 'consulta',
    tituloPassos: 'Passo a passo para baixar o XML em lote',
    passos: [
      ['Escolha o certificado A1', 'Selecione o arquivo .pfx ou .p12 da empresa e digite a senha. O navegador confere a senha e mostra o titular e a validade.'],
      ['Confirme o CNPJ', 'O da empresa do certificado já vem marcado. Se você é o contador, marque "De outra empresa, como procurador" e informe os CNPJs dos clientes.'],
      ['Escolha quais notas', 'Todas desde a primeira, só as novas desde a última consulta, ou um período por data de emissão, competência ou processamento.'],
      ['Busque e baixe o ZIP', 'Clique em "Buscar notas". As notas chegam aos poucos, 50 por página do Ambiente Nacional; no fim, um clique monta o ZIP com XML, PDF e planilha.'],
    ],
    secoes: [
      {
        titulo: 'Por que o Emissor Nacional não resolve',
        paragrafos: [
          'No Emissor Nacional, as notas emitidas e recebidas aparecem em listas com filtro por data, e o XML e o PDF são baixados nota a nota. Quem emite dezenas de notas por mês, ou cuida de várias empresas, passa horas clicando, e o fechamento do mês atrasa.',
          'Todas as notas do padrão nacional, porém, ficam no Ambiente de Dados Nacional (ADN), que tem uma API de distribuição: com o certificado digital da empresa, ela entrega os documentos em ordem, 50 por vez, cada um com um número de sequência (NSU). É essa API, oficial e pública, que o Baixar NFS-e Grátis usa.',
        ],
      },
      {
        titulo: 'O que vem no ZIP',
        lista: [
          'O XML oficial de cada NFS-e, como o Ambiente Nacional distribui, pronto para importar no sistema contábil ou fiscal.',
          'O PDF (DANFSe) de cada nota, no modelo da NT 008/2026, gerado no seu navegador.',
          'Os XML dos eventos de cancelamento e substituição, com o PDF da nota marcado como cancelado ou substituído.',
          'Uma planilha Excel com valores, ISS, retenções, IBS e CBS de cada nota, e um resumo por mês de competência.',
          'Pastas do jeito que você escolher: por tipo e mês, por mês, por cliente ou fornecedor, ou tudo junto.',
        ],
      },
      {
        titulo: 'Antes de começar',
        lista: [
          'Você precisa do certificado A1 (arquivo .pfx ou .p12) e da senha. O A3, em token ou cartão, não funciona.',
          'Aparecem as notas do padrão nacional. Notas de prefeituras que ainda usam sistema próprio e não enviam ao Ambiente Nacional ficam de fora.',
          'Cada consulta traz até 10.000 documentos por empresa. Se houver mais, o botão "Buscar as próximas" continua de onde parou.',
          'Nada fica salvo no servidor: o certificado e as notas existem só durante a consulta.',
        ],
      },
    ],
    perguntas: [
      ['Dá para baixar o XML em lote direto no Emissor Nacional?', 'Na data desta página, o Emissor Nacional na web baixa o XML e o PDF nota a nota. O download de todas de uma vez é feito pela API de distribuição do Ambiente de Dados Nacional, que é o que este site usa com o seu certificado.'],
      ['O XML baixado aqui é o mesmo do Emissor Nacional?', 'Sim. É o XML da NFS-e exatamente como o Ambiente de Dados Nacional o distribui, com a assinatura original, e serve para importar em sistemas contábeis e fiscais.'],
      ['Preciso de certificado digital?', 'Sim, o A1 (.pfx ou .p12) da própria empresa ou de um procurador dela. O Ambiente Nacional só entrega documentos numa conexão autenticada com certificado ICP-Brasil.'],
      ['Dá para baixar só as notas de um mês?', 'Sim. Na opção "Por período", escolha as datas e se o período é pela emissão, pela competência ou pelo processamento. O site acha sozinho onde o período começa, sem percorrer o histórico inteiro.'],
      ['Quanto custa?', 'Nada. O site é gratuito, sem cadastro e sem anúncios, e o código é aberto. Quem quiser ajudar a pagar o servidor pode doar via Pix.'],
    ],
  },
  {
    slug: 'nfse-recebidas',
    titulo: 'Como baixar as NFS-e recebidas (serviços tomados) em lote | Baixar NFS-e Grátis',
    curto: 'Baixar as NFS-e recebidas',
    h1: 'Como baixar as NFS-e recebidas pela empresa',
    sobretitulo: 'Guia · Notas de serviços tomados',
    descricao: 'Baixe de uma vez o XML, o PDF e a planilha das NFS-e que a sua empresa recebeu como tomadora, direto do Ambiente Nacional, para escriturar e conferir as retenções. Grátis.',
    resumo:
      'As NFS-e que a empresa recebe como tomadora de serviço também ficam no Ambiente de Dados Nacional (ADN). Com o ' +
      'certificado A1 do CNPJ tomador, a consulta desta página baixa de uma vez o XML, o PDF e uma planilha de todas as notas ' +
      'recebidas, separadas das emitidas, para a escrituração e a conferência das retenções.',
    ferramenta: 'consulta',
    tituloPassos: 'Passo a passo para baixar as notas recebidas',
    passos: [
      ['Escolha o certificado A1 do tomador', 'O da própria empresa ou o do contador que tem procuração dela. Não é preciso nada do fornecedor.'],
      ['Escolha o período', 'Todas as notas, só as novas desde a última consulta, ou um período por emissão, competência ou processamento.'],
      ['Busque as notas', 'O Ambiente Nacional entrega emitidas e recebidas na mesma sequência. No resultado, a aba "Recebidas" mostra só as notas de serviços tomados.'],
      ['Baixe o ZIP', 'Na organização padrão, as recebidas ficam numa pasta própria, por mês. Dá para trocar para uma pasta por fornecedor.'],
    ],
    secoes: [
      {
        titulo: 'Onde ficam as notas recebidas',
        paragrafos: [
          'Quando um prestador emite uma NFS-e do padrão nacional e informa o CNPJ da sua empresa como tomador, a nota passa a ser distribuída também para esse CNPJ pelo Ambiente de Dados Nacional. Não importa a cidade do prestador: se a prefeitura dele usa o padrão nacional ou envia as notas ao Ambiente Nacional, a nota chega.',
          'O mesmo vale para as notas em que a empresa aparece como intermediária do serviço, que vêm marcadas como "Intermediada".',
        ],
      },
      {
        titulo: 'Para que servem',
        lista: [
          'Escriturar as notas de serviços tomados no sistema contábil ou fiscal, importando o XML.',
          'Conferir o ISS retido e as retenções federais (IRRF, PIS, Cofins, CSLL e INSS): a planilha traz uma coluna para cada uma.',
          'Conferir o IBS e a CBS informados nas notas desde 2026.',
          'Bater as notas com os pagamentos aos fornecedores e cobrar as que faltam.',
        ],
      },
      {
        titulo: 'O que não aparece',
        lista: [
          'Notas de prefeituras que ainda usam sistema próprio e não enviam ao Ambiente Nacional.',
          'Notas em que o prestador não informou o CNPJ da sua empresa como tomador, por exemplo, emitidas para um CPF ou sem tomador identificado.',
        ],
      },
    ],
    perguntas: [
      ['Preciso de procuração do fornecedor?', 'Não. A nota em que a sua empresa é tomadora é distribuída para o CNPJ da sua empresa, então basta o certificado dela, ou o do seu contador com procuração da sua empresa.'],
      ['Notas recebidas de outros municípios aparecem?', 'Sim, desde que sejam NFS-e do padrão nacional, ou de uma prefeitura que envia as notas ao Ambiente Nacional. A cidade do prestador não importa.'],
      ['Dá para buscar só as recebidas?', 'O Ambiente Nacional entrega emitidas e recebidas juntas, na mesma sequência, então a consulta traz as duas. No resultado, a aba "Recebidas" separa as notas tomadas, e no ZIP elas ficam numa pasta própria.'],
      ['A planilha mostra as retenções?', 'Sim. Ela tem colunas para ISS retido, IRRF, PIS, Cofins, CSLL, INSS, IBS e CBS, além dos valores do serviço, e uma aba de resumo por mês de competência.'],
    ],
  },
  {
    slug: 'procuracao-contador-nfse',
    titulo: 'Contador: como baixar as NFS-e dos clientes com procuração | Baixar NFS-e Grátis',
    curto: 'Contador: NFS-e dos clientes com procuração',
    h1: 'Como o contador baixa as NFS-e de todos os clientes',
    sobretitulo: 'Guia · Para escritórios de contabilidade',
    descricao: 'Com a procuração eletrônica de cada cliente, o contador usa o próprio certificado A1 para baixar as NFS-e de até 30 CNPJs de uma vez: XML, PDF e planilha, com uma pasta por empresa. Grátis.',
    resumo:
      'Com uma procuração eletrônica de cada cliente para o CNPJ do escritório (ou o CPF do contador), o contador usa o próprio ' +
      'certificado A1 para baixar as NFS-e dos clientes no Ambiente de Dados Nacional. Na consulta desta página dá para colar até ' +
      '30 CNPJs de uma vez e receber um ZIP só, com uma pasta por empresa e uma planilha com todas as notas.',
    ferramenta: 'consulta',
    tituloPassos: 'Passo a passo para o escritório',
    passos: [
      ['Peça a procuração a cada cliente', 'O cliente cadastra, com o certificado dele, uma procuração eletrônica para o CNPJ do escritório ou o CPF do contador, com acesso aos serviços da NFS-e.'],
      ['Escolha o certificado do escritório', 'O A1 (.pfx ou .p12) do CNPJ ou do CPF que recebeu as procurações.'],
      ['Cole a lista de CNPJs', 'Marque "De outra empresa, como procurador" e cole os CNPJs dos clientes, até 30 por consulta. O site lembra das empresas já consultadas neste navegador.'],
      ['Baixe um ZIP para todos', 'O site consulta uma empresa por vez e mostra o andamento de cada uma. O ZIP sai com uma pasta por empresa, e a planilha tem a coluna da empresa.'],
    ],
    secoes: [
      {
        titulo: 'Por que precisa de procuração',
        paragrafos: [
          'O Ambiente Nacional só entrega as notas de um CNPJ para o certificado da própria empresa ou de quem ela autorizou. Ser o contador responsável não basta: a autorização é uma procuração eletrônica que o cliente cadastra para o escritório.',
          'A procuração pode ser feita na área de procurações do e-CAC, marcando os serviços da NFS-e, ou no próprio Emissor Nacional, que desde novembro de 2026 aceita o acesso por representação. Confira os poderes e a validade: quando a procuração vence, a consulta daquele cliente volta a ser recusada.',
        ],
      },
      {
        titulo: 'Quando um cliente é recusado',
        paragrafos: [
          'Se a procuração não existe, venceu ou não inclui a NFS-e, o Ambiente Nacional responde com o código E2245. O site mostra o aviso ao lado daquele CNPJ, explica o que o cliente precisa fazer e segue com os outros, sem perder o que já foi baixado.',
        ],
      },
      {
        titulo: 'Rotina mensal sem retrabalho',
        lista: [
          'Na primeira vez, busque tudo desde o início. Nas próximas, escolha "Só as novas": o site guarda neste navegador o último NSU de cada cliente.',
          'Para fechar um mês, use "Por período" pela competência, que traz as notas daquele mês mesmo que tenham sido emitidas depois.',
          'O ZIP leva um arquivo consulta.json que, arrastado para o site em outro computador, continua de onde parou.',
          'Exporte o histórico das empresas (botão na seção de segurança) para levar a lista a outro navegador.',
        ],
      },
    ],
    perguntas: [
      ['O certificado pode ser do CPF do contador?', 'Sim, desde que a procuração do cliente tenha sido feita para esse CPF. Vale o certificado (e-CNPJ ou e-CPF) de quem recebeu a procuração.'],
      ['Quantos clientes dá para consultar de uma vez?', 'Até 30 CNPJs por consulta, cada um com até 10.000 documentos. Para mais clientes, faça outra consulta com a lista seguinte.'],
      ['O que significa o erro E2245?', 'Que o certificado usado não tem procuração válida para aquele CNPJ. O cliente precisa cadastrar ou renovar a procuração para o escritório, com acesso à NFS-e.'],
      ['Os dados dos meus clientes ficam no site?', 'Não. O servidor não grava certificado, CNPJ nem notas. A lista de empresas e o último NSU de cada uma ficam só no seu navegador, e o botão "Esquecer tudo" apaga.'],
    ],
  },
  {
    slug: 'xml-para-pdf-danfse',
    titulo: 'Converter XML da NFS-e em PDF (DANFSe) grátis e online | Baixar NFS-e Grátis',
    curto: 'Converter XML da NFS-e em PDF',
    h1: 'Gerar o PDF (DANFSe) a partir do XML da NFS-e',
    sobretitulo: 'Ferramenta · XML para PDF',
    descricao: 'Arraste o XML de uma ou várias NFS-e do padrão nacional, ou um ZIP com eles, e baixe o DANFSe em PDF no modelo da NT 008/2026. Grátis, sem cadastro e sem enviar os arquivos a nenhum servidor.',
    resumo:
      'Arraste aqui o XML de uma ou de várias NFS-e do padrão nacional, ou um ZIP com eles, e baixe o DANFSe em PDF, no modelo ' +
      'da NT 008/2026. Tudo acontece no seu navegador: os arquivos não são enviados a nenhum servidor, e não precisa de ' +
      'certificado nem de cadastro.',
    ferramenta: 'pdf',
    tituloPassos: 'Como converter',
    passos: [
      ['Escolha os arquivos', 'Arraste para o quadro, ou clique para escolher, um ou vários XML de NFS-e, ou um ZIP com eles.'],
      ['Junte os cancelamentos, se tiver', 'Se no meio dos arquivos estiver o XML do evento de cancelamento ou de substituição, o PDF daquela nota sai com a marca d\'água.'],
      ['Baixe', 'Com uma nota, baixa o PDF; com várias, um ZIP com um PDF para cada nota.'],
    ],
    secoes: [
      {
        titulo: 'Quando usar',
        lista: [
          'Você tem os XML (do sistema, do cliente, de um e-mail) e precisa do PDF para enviar ou arquivar.',
          'A geração do DANFSe pela API do Ambiente Nacional foi suspensa em agosto de 2026, e muitos sistemas ficaram sem o PDF.',
          'Você baixou os XML em lote e quer os PDFs de uma vez, sem abrir nota por nota.',
        ],
      },
      {
        titulo: 'Quais XML funcionam',
        paragrafos: [
          'NFS-e do padrão nacional, com o layout NFSe/infNFSe: as do Emissor Nacional, as distribuídas pelo Ambiente Nacional e as de sistemas que seguem o padrão. XML de notas municipais antigas (ABRASF e outros layouts próprios) não funciona, nem o XML da DPS, que é o pedido de emissão, antes de virar nota.',
        ],
      },
      {
        titulo: 'Privacidade',
        paragrafos: [
          'O PDF é desenhado pelo próprio navegador, em segundo plano. Os XML não saem do seu computador e nada é guardado: ao fechar a página, não sobra nada.',
        ],
      },
    ],
    perguntas: [
      ['O XML é enviado a algum servidor?', 'Não. A conversão acontece inteira no seu navegador; dá até para desligar a internet depois de abrir a página.'],
      ['Quantos XML posso converter de uma vez?', 'Não há limite fixo. O navegador gera vários PDFs em paralelo, e centenas de notas ficam prontas em poucos segundos num computador comum.'],
      ['O PDF tem o QR Code da nota?', 'Sim. O DANFSe traz a chave de acesso e o QR Code que leva à consulta pública da NFS-e, onde qualquer pessoa confere a nota.'],
      ['O PDF substitui o XML?', 'Não. O documento fiscal é o XML; o DANFSe é a representação dele em PDF, útil para enviar ao cliente e arquivar. Guarde sempre o XML.'],
      ['Funciona com nota de prefeitura que não usa o padrão nacional?', 'Não. O layout dessas notas muda de cidade para cidade. A ferramenta lê só o XML da NFS-e do padrão nacional.'],
    ],
  },
];

export const guiaDoCaminho = (caminho: string) => GUIAS.find((g) => caminho.replace(/^\/+|\/+$/g, '') === g.slug) ?? null;
