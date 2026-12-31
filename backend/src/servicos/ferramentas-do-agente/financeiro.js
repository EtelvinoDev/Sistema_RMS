import { randomUUID } from "node:crypto";
import { LIMITE_DE_ITENS, MAIORES_DESPESAS, lista, esquema } from "./ajudantes.js";

export const ferramentasDeFinanceiro = ({ servicos, hoje }) => [
    {
      nome: "financeiro_do_processo",
      segmento: "financeiro",
      descricao: "Situação financeira de um protocolo: valor contratado, total de despesas, saldo e a lista de despesas. Use o id obtido em buscar_protocolos.",
      esquema: esquema({ processoId: { type: "integer" } }, ["processoId"]),
      async executar({ processoId }) {
        const d = await servicos.financeiro.detalheDoProcesso(processoId);
        return { protocolo: d.processo?.numero, titulo: d.processo?.titulo, valor_contratado: d.valorContratado, resumo: d.resumo, despesas: d.despesas.slice(0, LIMITE_DE_ITENS).map((x) => ({ id: x.id, descricao: x.descricao, categoria: x.categoria, valor: x.valor, data: x.data, situacao: x.situacao })) };
      },
    },
    {
      nome: "resumo_financeiro",
      segmento: "financeiro",
      descricao: "Totais do financeiro (contratado, despesas, saldo) e os protocolos com maiores despesas.",
      esquema: esquema(),
      async executar() {
        const resumo = await servicos.financeiro.resumo({});
        const maiores = [...resumo.porProcesso].sort((a, b) => b.despesas - a.despesas).slice(0, MAIORES_DESPESAS);
        return { totais_em_reais: resumo.totais, maiores_despesas: maiores.map((p) => ({ numero: p.numero, titulo: p.titulo, contratado: p.contratado, despesas: p.despesas, saldo: p.saldo })) };
      },
    },
    {
      nome: "propor_lancar_despesa",
      segmento: "financeiro",
      descricao: "Prepara o lançamento de uma despesa em um protocolo. NÃO grava nada: a pessoa precisa confirmar na tela. Pergunte o que faltar (valor, categoria, data).",
      esquema: esquema(
        { processoId: { type: "integer", description: "id do protocolo (buscar_protocolos)" }, descricao: { type: "string" }, categoria: { type: "string", enum: servicos.financeiro.categorias() }, valor: { type: "string", description: "Em reais, ex.: 350.00" }, data: { type: "string", description: "AAAA-MM-DD" }, situacao: { type: "string", enum: ["pendente", "paga"] } },
        ["processoId", "descricao", "categoria", "valor", "data"]
      ),
      async executar(entrada, contexto) {
        const despesa = await servicos.financeiro.validarDespesa(entrada.processoId, entrada);
        const protocolo = (await servicos.financeiro.detalheDoProcesso(entrada.processoId)).processo;
        const dados = { processoId: entrada.processoId, descricao: despesa.descricao, categoria: despesa.categoria, valor: despesa.valorCentavos / 100, data: despesa.data, situacao: despesa.situacao };
        contexto.propostas.push({ id: randomUUID(), tipo: "lancar_despesa", rotulo: `Lançar despesa: ${dados.descricao} (protocolo ${protocolo?.numero ?? dados.processoId})`, dados });
        return { situacao: "aguardando_confirmacao", aviso: "A despesa ainda NÃO foi lançada. A pessoa precisa confirmar na tela." };
      },
    },
];
