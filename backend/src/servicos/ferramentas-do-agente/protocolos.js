import { semAcento, contem, lista, esquema } from "./ajudantes.js";

export const ferramentasDeProtocolos = ({ servicos, hoje }) => [
    {
      nome: "buscar_protocolos",
      segmento: "protocolos",
      descricao: "Busca protocolos (processos do escritório) por número, título, partes ou responsável.",
      esquema: esquema({ busca: { type: "string" }, status: { type: "string" } }),
      async executar({ busca, status }) {
        const itens = (await servicos.protocolos.listar())
          .filter((p) => (!status || semAcento(p.status) === semAcento(status)) && contem([p.numero, p.titulo, p.partes, ...p.responsaveis], busca))
          .map((p) => ({ id: p.id, numero: p.numero, titulo: p.titulo, status: p.status, prazo: p.prazo, partes: p.partes, responsaveis: p.responsaveis }));
        return lista(itens);
      },
    },
];
