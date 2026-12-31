import { contem, lista, esquema } from "./ajudantes.js";

export const ferramentasDeClientes = ({ servicos, hoje }) => [
    {
      nome: "buscar_clientes",
      segmento: "clientes",
      descricao: "Busca clientes por nome, CPF/CNPJ, telefone ou e-mail. Sem busca, lista os primeiros.",
      esquema: esquema({ busca: { type: "string" } }),
      async executar({ busca }) {
        const digitos = String(busca ?? "").replace(/\D/g, "");
        const itens = (await servicos.clientes.listar())
          .filter((c) => contem([c.nome, c.email], busca) || (digitos && ((c.documento ?? "").includes(digitos) || (c.telefone ?? "").includes(digitos))))
          .map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo, documento: c.documento, telefone: c.telefone, email: c.email, oportunidades: c.totalDeOportunidades, processos_monitorados: c.totalDeProcessos }));
        return lista(itens);
      },
    },
    {
      nome: "processos_do_cliente",
      segmento: "clientes",
      descricao: "Processos ligados a um cliente: os cadastrados no sistema e os achados no DJEN pelo nome (últimos 365 dias) ou pelo CPF/CNPJ no texto. Só é 'confirmado' quando o CPF/CNPJ aparece no texto da publicação ou o processo foi ligado ao cliente no cadastro; nome igual pode ser homônimo. Use o id obtido em buscar_clientes. Faz consulta externa ao DJEN e pode demorar.",
      esquema: esquema({ clienteId: { type: "integer" } }, ["clienteId"]),
      async executar({ clienteId }) {
        const r = await servicos.clientes.processosDoCliente(clienteId);
        return { cliente: r.cliente.nome, avisos: r.avisos, ...lista(r.processos.map((p) => ({ numero_cnj: p.numeroCnj, tribunal: p.tribunal, orgao: p.orgao, confirmado: p.confirmado, confirmado_por: p.confirmadoPor, nome_igual_nas_partes: p.parteConfere, ultima_publicacao: p.ultimaPublicacao, origens: p.origens }))) };
      },
    },
    {
      nome: "modelos_de_documentos",
      segmento: "clientes",
      descricao: "Modelos de documentos que o sistema gera em Word e PDF (procuração, contrato de honorários, declarações) e os campos de cada um. Serve para orientar o usuário; quem gera é a tela Clientes, botão Documentos.",
      esquema: esquema({}),
      async executar() {
        return lista(servicos.documentosGerados.modelos().map((m) => ({ id: m.id, nome: m.nome, campos: m.campos.map((c) => c.rotulo) })));
      },
    },
];
