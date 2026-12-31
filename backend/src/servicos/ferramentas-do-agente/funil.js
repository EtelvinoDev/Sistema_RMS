import { randomUUID } from "node:crypto";
import { AREAS_DE_ATUACAO, ETAPAS_VALIDAS } from "../../dominio/oportunidade.js";
import { contem, lista, esquema } from "./ajudantes.js";

export const ferramentasDeFunil = ({ servicos, hoje }) => [
    {
      nome: "listar_oportunidades",
      segmento: "funil",
      descricao: "Lista as oportunidades do funil de atendimento (CRM), com cliente, área, etapa e valor estimado.",
      esquema: esquema({ etapa: { type: "string", enum: ETAPAS_VALIDAS }, area: { type: "string", enum: AREAS_DE_ATUACAO }, busca: { type: "string" } }),
      async executar({ etapa, area, busca }) {
        const itens = (await servicos.oportunidades.listar())
          .filter((o) => (!etapa || o.etapa === etapa) && (!area || o.area === area) && contem([o.titulo, o.clienteNome, o.responsavel], busca))
          .map((o) => ({ id: o.id, titulo: o.titulo, cliente: o.clienteNome, clienteId: o.clienteId, area: o.area, etapa: o.etapa, valor_estimado_reais: o.valorEstimadoCentavos === null ? null : o.valorEstimadoCentavos / 100, responsavel: o.responsavel, origem: o.origem }));
        return lista(itens);
      },
    },
    {
      nome: "propor_criar_oportunidade",
      segmento: "funil",
      descricao: "Prepara a criação de uma oportunidade no funil. NÃO cria nada: a pessoa precisa confirmar na tela. O cliente precisa existir (use buscar_clientes para achar o clienteId).",
      esquema: esquema(
        { clienteId: { type: "integer" }, titulo: { type: "string" }, area: { type: "string", enum: AREAS_DE_ATUACAO }, etapa: { type: "string", enum: ETAPAS_VALIDAS }, valorEstimado: { type: "string", description: "Em reais, ex.: 1500.50" }, responsavel: { type: "string" }, origem: { type: "string" }, observacoes: { type: "string" } },
        ["clienteId", "titulo", "area"]
      ),
      async executar(entrada, contexto) {
        const oportunidade = await servicos.oportunidades.validarEntrada(entrada);
        const cliente = await servicos.clientes.obter(oportunidade.clienteId);
        const dados = { clienteId: oportunidade.clienteId, titulo: oportunidade.titulo, area: oportunidade.area, etapa: oportunidade.etapa, valorEstimado: oportunidade.valorEstimado, responsavel: oportunidade.responsavel, origem: oportunidade.origem, observacoes: oportunidade.observacoes };
        contexto.propostas.push({ id: randomUUID(), tipo: "criar_oportunidade", rotulo: `Criar oportunidade: ${dados.titulo} (${cliente.nome})`, dados });
        return { situacao: "aguardando_confirmacao", aviso: "A oportunidade ainda NÃO foi criada. A pessoa precisa confirmar na tela." };
      },
    },
];
