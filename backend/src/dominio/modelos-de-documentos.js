const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export const dataPorExtenso = (iso) => {
  const [ano, mes, dia] = String(iso ?? "").split("-").map(Number);
  return ano && mes && dia ? `${dia} de ${MESES[mes - 1]} de ${ano}` : "[DATA]";
};

const mascarar = (documento) => {
  const d = String(documento ?? "").replace(/\D/g, "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return d;
};

const v = (valor, rotulo) => String(valor ?? "").trim() || `[${rotulo}]`;

const qualificarCliente = (c) => {
  const pj = c.tipo === "pessoa juridica" || String(c.documento ?? "").replace(/\D/g, "").length === 14;
  if (pj) return `**${v(c.nome, "NOME DA EMPRESA").toUpperCase()}**, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${v(mascarar(c.documento), "CNPJ")}, com sede em ${v(c.endereco, "ENDEREÇO")}, neste ato representada por [REPRESENTANTE LEGAL]`;
  return `**${v(c.nome, "NOME COMPLETO").toUpperCase()}**, ${v(c.nacionalidade, "NACIONALIDADE")}, ${v(c.estadoCivil, "ESTADO CIVIL")}, ${v(c.profissao, "PROFISSÃO")}, inscrito(a) no CPF sob o nº ${v(mascarar(c.documento), "CPF")}${c.rg ? `, RG nº ${c.rg}` : ""}, residente e domiciliado(a) em ${v(c.endereco, "ENDEREÇO COMPLETO")}`;
};

const qualificarAdvogado = (c) => `**${v(c.advogadoNome, "NOME DO ADVOGADO").toUpperCase()}**, advogado(a), inscrito(a) na OAB sob o nº ${v(c.advogadoOab, "OAB/UF")}, com escritório profissional em ${v(c.advogadoEndereco, "ENDEREÇO DO ESCRITÓRIO")}`;

const fecho = (c) => `${v(c.cidade, "CIDADE/UF")}, ${dataPorExtenso(c.data)}.\n\n\n______________________________________\n${v(c.nome, "NOME DO CLIENTE")}`;

const CAMPOS_DO_CLIENTE = [
  { chave: "nacionalidade", rotulo: "Nacionalidade" },
  { chave: "estadoCivil", rotulo: "Estado civil" },
  { chave: "profissao", rotulo: "Profissão" },
  { chave: "rg", rotulo: "RG" },
  { chave: "endereco", rotulo: "Endereço completo" },
];
const CAMPOS_DO_ADVOGADO = [
  { chave: "advogadoNome", rotulo: "Advogado(a) outorgado(a)" },
  { chave: "advogadoOab", rotulo: "OAB (ex.: 12345/PB)" },
  { chave: "advogadoEndereco", rotulo: "Endereço do escritório" },
];
const CAMPOS_DO_LOCAL = [
  { chave: "cidade", rotulo: "Cidade/UF" },
  { chave: "data", rotulo: "Data", tipo: "date" },
];

export const MODELOS = Object.freeze([
  {
    id: "procuracao",
    nome: "Procuração ad judicia",
    campos: [...CAMPOS_DO_CLIENTE, ...CAMPOS_DO_ADVOGADO, { chave: "finalidade", rotulo: "Finalidade (opcional)" }, ...CAMPOS_DO_LOCAL],
    montar: (c) => ({
      titulo: "PROCURAÇÃO AD JUDICIA ET EXTRA",
      texto: `**OUTORGANTE:** ${qualificarCliente(c)}.\n\n**OUTORGADO(A):** ${qualificarAdvogado(c)}.\n\n**PODERES:** pelo presente instrumento particular de procuração, o(a) outorgante nomeia e constitui o(a) outorgado(a) seu bastante procurador(a), conferindo-lhe os poderes da cláusula *ad judicia et extra*, para o foro em geral, em qualquer Juízo, Instância ou Tribunal, podendo propor ações, contestar, recorrer, transigir, acordar, desistir, firmar compromissos, receber e dar quitação, requerer o que for necessário à defesa dos interesses do(a) outorgante e substabelecer, com ou sem reservas de poderes${c.finalidade ? `, especialmente para ${c.finalidade}` : ""}.\n\n${fecho(c)}`,
    }),
  },
  {
    id: "contrato_honorarios",
    nome: "Contrato de honorários advocatícios",
    campos: [...CAMPOS_DO_CLIENTE, ...CAMPOS_DO_ADVOGADO, { chave: "objeto", rotulo: "Objeto (causa/serviço)" }, { chave: "valorHonorarios", rotulo: "Honorários (R$)" }, { chave: "formaPagamento", rotulo: "Forma de pagamento" }, { chave: "percentualExito", rotulo: "Percentual de êxito (opcional)" }, ...CAMPOS_DO_LOCAL],
    montar: (c) => ({
      titulo: "CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS",
      texto: `**CONTRATANTE:** ${qualificarCliente(c)}.\n\n**CONTRATADO(A):** ${qualificarAdvogado(c)}.\n\nAs partes acima identificadas ajustam o presente contrato, mediante as cláusulas seguintes.\n\n**CLÁUSULA 1ª – DO OBJETO.** O(A) CONTRATADO(A) prestará serviços advocatícios ao CONTRATANTE consistentes em ${v(c.objeto, "DESCRIÇÃO DO SERVIÇO/CAUSA")}, compreendendo o acompanhamento até a decisão final da instância indicada, salvo ajuste em contrário por escrito.\n\n**CLÁUSULA 2ª – DOS HONORÁRIOS.** Pelos serviços, o CONTRATANTE pagará honorários de R$ ${v(c.valorHonorarios, "VALOR")}, na seguinte forma: ${v(c.formaPagamento, "FORMA DE PAGAMENTO")}.${c.percentualExito ? ` Além disso, serão devidos honorários de êxito de ${c.percentualExito}% sobre o proveito econômico obtido.` : ""} Os honorários de sucumbência pertencem ao(à) advogado(a), nos termos do art. 23 da Lei 8.906/94.\n\n**CLÁUSULA 3ª – DAS DESPESAS.** Custas, emolumentos, diligências e demais despesas processuais correm por conta do CONTRATANTE, que será previamente comunicado.\n\n**CLÁUSULA 4ª – DAS OBRIGAÇÕES.** O CONTRATANTE compromete-se a fornecer as informações e os documentos necessários e a manter seus dados de contato atualizados. O(A) CONTRATADO(A) manterá o CONTRATANTE informado sobre o andamento do caso e guardará sigilo profissional.\n\n**CLÁUSULA 5ª – DA RESCISÃO.** O contrato poderá ser rescindido por qualquer das partes mediante comunicação escrita, permanecendo devidos os honorários pelos serviços já prestados.\n\n**CLÁUSULA 6ª – DO FORO.** Fica eleito o foro da comarca de ${v(c.cidade, "CIDADE/UF")} para dirimir controvérsias deste contrato.\n\nE, por estarem de acordo, firmam o presente em duas vias de igual teor.\n\n${fecho(c)}\n\n\n______________________________________\n${v(c.advogadoNome, "ADVOGADO(A) CONTRATADO(A)")}`,
    }),
  },
  {
    id: "declaracao_hipossuficiencia",
    nome: "Declaração de hipossuficiência",
    campos: [...CAMPOS_DO_CLIENTE, ...CAMPOS_DO_LOCAL],
    montar: (c) => ({
      titulo: "DECLARAÇÃO DE HIPOSSUFICIÊNCIA ECONÔMICA",
      texto: `${qualificarCliente(c)}, **DECLARA**, para os fins de concessão da gratuidade da justiça, nos termos dos arts. 98 e 99, §3º, do Código de Processo Civil, que não possui condições de arcar com as custas, despesas processuais e honorários advocatícios sem prejuízo do próprio sustento e de sua família.\n\nDeclara, ainda, estar ciente de que a falsidade desta declaração pode implicar as sanções civis, administrativas e criminais previstas em lei.\n\n${fecho(c)}`,
    }),
  },
  {
    id: "declaracao_residencia",
    nome: "Declaração de residência",
    campos: [...CAMPOS_DO_CLIENTE, ...CAMPOS_DO_LOCAL],
    montar: (c) => ({
      titulo: "DECLARAÇÃO DE RESIDÊNCIA",
      texto: `${qualificarCliente(c)}, **DECLARA**, sob as penas da lei e nos termos da Lei 7.115/83, que reside no endereço acima indicado.\n\nPor ser expressão da verdade, firma a presente declaração, ciente de que a falsidade de seu conteúdo pode acarretar as sanções previstas no art. 299 do Código Penal.\n\n${fecho(c)}`,
    }),
  },
]);

export const buscarModelo = (id) => MODELOS.find((m) => m.id === id) ?? null;
