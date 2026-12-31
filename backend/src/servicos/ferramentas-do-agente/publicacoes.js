import { randomUUID } from "node:crypto";
import { ErroNaoEncontrado } from "../../compartilhado/erros.js";
import { trechoDoTexto } from "../../dominio/publicacao.js";
import { TRECHO_DA_PUBLICACAO, PUBLICACOES_POR_PROCESSO, TEXTO_DA_PUBLICACAO_DO_PROCESSO, dadosDoPrazo, contem, lista, esquema } from "./ajudantes.js";

export const ferramentasDePublicacoes = ({ servicos, hoje }) => [
    {
      nome: "listar_publicacoes",
      segmento: "publicacoes",
      descricao: "Lista as publicações e intimações do DJEN recebidas (com o prazo já calculado pelo sistema, quando o texto indica). Por padrão, só as ainda não revisadas.",
      esquema: esquema({ incluir_revisadas: { type: "boolean" }, busca: { type: "string" } }),
      async executar({ incluir_revisadas: revisadas, busca }) {
        const itens = (await servicos.publicacoes.listar({ apenasPendentes: !revisadas }))
          .filter((p) => contem([p.numeroCnj, p.orgao, p.tipo, p.texto], busca))
          .map((p) => ({ id: p.id, data_disponibilizacao: p.dataDisponibilizacao, numero_cnj: p.numeroCnj, tribunal: p.tribunal, orgao: p.orgao, tipo: p.tipo, trecho: trechoDoTexto(p.texto, TRECHO_DA_PUBLICACAO), resumo_ia: p.resumo, classificacao: p.classificacao, revisada: Boolean(p.revisadaEm), advogado: p.advogadoNome, prazo: dadosDoPrazo(p, hoje()) }));
        return lista(itens);
      },
    },
    {
      nome: "prazos_em_aberto",
      segmento: "publicacoes",
      descricao: "Prazos calculados pelo sistema (dias úteis a partir da publicação, com feriados nacionais e recesso) das publicações do DJEN ainda não revisadas, do mais urgente ao mais distante. É a mesma lista do Painel de Prazos. Publicações sem prazo identificado vêm em sem_prazo_identificado.",
      esquema: esquema({ situacao: { type: "string", enum: ["vencido", "vence_hoje", "a_vencer", "no_prazo"], description: "filtra por situação" } }),
      async executar({ situacao }) {
        const pendentes = await servicos.publicacoes.listar({ apenasPendentes: true });
        const itens = pendentes
          .filter((p) => p.prazo)
          .map((p) => ({ publicacao_id: p.id, numero_cnj: p.numeroCnj, orgao: p.orgao, tipo: p.tipo, disponibilizado_em: p.dataDisponibilizacao, ...dadosDoPrazo(p, hoje()) }))
          .filter((p) => !situacao || p.situacao === situacao)
          .sort((a, b) => a.prazo_final.localeCompare(b.prazo_final));
        const contagem = Object.fromEntries(["vencido", "vence_hoje", "a_vencer", "no_prazo"].map((s) => [s, pendentes.filter((p) => p.prazo && dadosDoPrazo(p, hoje()).situacao === s).length]));
        return { aviso: "Prazos calculados pelo sistema; confirme no tribunal.", contagem, ...lista(itens), sem_prazo_identificado: pendentes.filter((p) => !p.prazo).length };
      },
    },
    {
      nome: "publicacoes_do_processo",
      segmento: "publicacoes",
      descricao: "Publicações do DJEN de um processo pelo número CNJ, com texto (cortado), partes, advogados, meio, prazo calculado e recursos sugeridos pelo tipo do ato (prazo legal, não escrito no texto). Use para explicar o que está sendo pedido em uma intimação.",
      esquema: esquema({ numero_cnj: { type: "string", description: "número CNJ, com ou sem pontuação" } }, ["numero_cnj"]),
      async executar({ numero_cnj: numero }) {
        const publicacoes = (await servicos.publicacoes.listar({ numeroCnj: numero })).slice(0, PUBLICACOES_POR_PROCESSO);
        return {
          total: publicacoes.length,
          itens: publicacoes.map((p) => ({ id: p.id, data_disponibilizacao: p.dataDisponibilizacao, orgao: p.orgao, tipo: p.tipo, meio: p.meio, partes: p.partes, advogados: p.advogados, texto: trechoDoTexto(p.texto, TEXTO_DA_PUBLICACAO_DO_PROCESSO), resumo_ia: p.resumo, revisada: Boolean(p.revisadaEm), prazo: dadosDoPrazo(p, hoje()), recursos_sugeridos: p.recursos ? { ato: p.recursos.rotulo, juizado: p.recursos.juizado, recursos: p.recursos.recursos.map((r) => ({ nome: r.nome, dias_uteis: r.dias, prazo_final: r.prazoFinal, base_legal: r.base })), aviso: p.recursos.aviso } : null })),
        };
      },
    },
    {
      nome: "propor_revisar_publicacao",
      segmento: "publicacoes",
      descricao: "Prepara marcar uma publicação do DJEN como revisada (ela sai do Painel de Prazos). NÃO altera nada: a pessoa precisa confirmar na tela.",
      esquema: esquema({ publicacaoId: { type: "integer" } }, ["publicacaoId"]),
      async executar({ publicacaoId }, contexto) {
        const publicacao = (await servicos.publicacoes.listar({ apenasPendentes: true })).find((p) => p.id === publicacaoId);
        if (!publicacao) throw new ErroNaoEncontrado("Publicação pendente não encontrada.");
        contexto.propostas.push({ id: randomUUID(), tipo: "revisar_publicacao", rotulo: `Marcar como revisada: publicação do processo ${publicacao.numeroCnj ?? "sem número"}`, dados: { id: publicacao.id, numeroCnj: publicacao.numeroCnj, tipo: publicacao.tipo, dataDisponibilizacao: publicacao.dataDisponibilizacao } });
        return { situacao: "aguardando_confirmacao", aviso: "A publicação ainda NÃO foi marcada como revisada. A pessoa precisa confirmar na tela." };
      },
    },
];
