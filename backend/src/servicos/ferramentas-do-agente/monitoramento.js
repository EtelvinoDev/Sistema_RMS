import { MOVIMENTACOES_POR_PROCESSO, lista, esquema } from "./ajudantes.js";

export const ferramentasDeMonitoramento = ({ servicos, hoje }) => [
    {
      nome: "listar_processos_monitorados",
      segmento: "monitoramento",
      descricao: "Lista os processos monitorados pelo DataJud, com tribunal, responsável e quantas movimentações novas aguardam revisão.",
      esquema: esquema({ somente_com_novidades: { type: "boolean" } }),
      async executar({ somente_com_novidades: novidades }) {
        const itens = (await servicos.monitoramento.listar())
          .filter((m) => !novidades || m.pendentes > 0)
          .map((m) => ({ id: m.id, numero_cnj: m.numeroCnj, apelido: m.apelido, tribunal: m.tribunal, cliente: m.clienteNome, responsavel: m.responsavel, ativo: m.ativo, movimentacoes_novas: m.pendentes, ultima_consulta: m.ultimaConsultaEm, aviso: m.ultimoErro }));
        return lista(itens);
      },
    },
    {
      nome: "movimentacoes_do_processo",
      segmento: "monitoramento",
      descricao: "Últimas movimentações de um processo monitorado (use o id de listar_processos_monitorados).",
      esquema: esquema({ id: { type: "integer" } }, ["id"]),
      async executar({ id }) {
        const m = await servicos.monitoramento.obter(Number(id));
        return { numero_cnj: m.numeroCnj, tribunal: m.tribunal, classe: m.classe, movimentacoes: m.movimentacoes.slice(0, MOVIMENTACOES_POR_PROCESSO).map((v) => ({ data: v.dataHora, nome: v.nome, complementos: v.complementos, resumo_ia: v.resumo, classificacao: v.classificacao, revisada: Boolean(v.revisadaEm) })) };
      },
    },
];
