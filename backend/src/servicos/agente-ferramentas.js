import { ErroProibido } from "../compartilhado/erros.js";
import { temAcesso } from "../dominio/usuario.js";
import { LIMITE_DO_RESULTADO_EM_CARACTERES, hojeDo } from "./ferramentas-do-agente/ajudantes.js";
import { ferramentasDeAgenda } from "./ferramentas-do-agente/agenda.js";
import { ferramentasDeClientes } from "./ferramentas-do-agente/clientes.js";
import { ferramentasDeFinanceiro } from "./ferramentas-do-agente/financeiro.js";
import { ferramentasDeFunil } from "./ferramentas-do-agente/funil.js";
import { ferramentasDeMonitoramento } from "./ferramentas-do-agente/monitoramento.js";
import { ferramentasDeProtocolos } from "./ferramentas-do-agente/protocolos.js";
import { ferramentasDePublicacoes } from "./ferramentas-do-agente/publicacoes.js";
import { ferramentasDeTarefas } from "./ferramentas-do-agente/tarefas.js";

const MODULOS_DE_FERRAMENTAS = Object.freeze([ferramentasDeTarefas, ferramentasDeFunil, ferramentasDeClientes, ferramentasDeProtocolos, ferramentasDeMonitoramento, ferramentasDePublicacoes, ferramentasDeFinanceiro, ferramentasDeAgenda]);

export const criarFerramentas = ({ servicos, relogio, acesso }) => {
  const hoje = hojeDo(relogio);
  const todas = MODULOS_DE_FERRAMENTAS.flatMap((criar) => criar({ servicos, hoje }));
  const permitidas = todas.filter((f) => temAcesso(acesso, [f.segmento]));
  const existentes = new Set(todas.map((f) => f.nome));
  const porNome = new Map(permitidas.map((f) => [f.nome, f]));

  return {
    definicoes: permitidas.map(({ nome, descricao, esquema: schema }) => ({ name: nome, description: descricao, input_schema: schema })),

    async executar(nome, entrada, contexto) {
      const ferramenta = porNome.get(nome);
      if (!ferramenta) throw existentes.has(nome) ? new ErroProibido("Você não tem acesso a esta informação.") : new Error(`Ferramenta desconhecida: ${nome}`);
      const resultado = await ferramenta.executar(entrada ?? {}, { ...contexto, acesso });
      const texto = JSON.stringify(resultado);
      return texto.length > LIMITE_DO_RESULTADO_EM_CARACTERES ? `${texto.slice(0, LIMITE_DO_RESULTADO_EM_CARACTERES)}… (resultado cortado; refine a busca)` : texto;
    },
  };
};
