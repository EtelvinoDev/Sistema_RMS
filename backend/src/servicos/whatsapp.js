import { ErroDeRequisicao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { chaveDoTelefone, classificarComando, extrairMensagens, mensagensFixas } from "../dominio/whatsapp.js";
import { responderComIa } from "./whatsapp-ia.js";

const HISTORICO_PARA_A_IA = 12;
const MENSAGENS_POR_HORA = 30;
const UMA_HORA_MS = 3_600_000;
const VINTE_E_QUATRO_HORAS_MS = 86_400_000;
const DIAS_DE_RETENCAO = 180;
const MENSAGENS_NA_TELA = 200;

export const criarServicoDoWhatsapp = ({ repos, relogio, whatsapp, claude, servicos, busca, emailer, nomeDoEscritorio }) => {
  const texto = mensagensFixas(nomeDoEscritorio);

  const identificarCliente = async (telefone) => {
    const chave = chaveDoTelefone(telefone);
    if (!chave) return null;
    const candidatos = (await repos.clientes.listar()).filter((c) => chaveDoTelefone(c.telefone) === chave);
    return candidatos.length === 1 ? candidatos[0] : null;
  };

  const avisarEquipe = async (conversa, motivo) => {
    if (!emailer.configurado) return;
    const quem = conversa.clienteNome ?? conversa.nomePerfil ?? conversa.telefone;
    await emailer.enviar({ assunto: `WhatsApp: ${quem} aguarda atendimento`, texto: `Motivo: ${motivo}\nTelefone: ${conversa.telefone}\nAbra o Sistema RMS, tela WhatsApp, para responder.` }).catch(() => {});
  };

  const enviar = async (conversa, mensagem, autor) => {
    const wamid = await whatsapp.enviarTexto(conversa.telefone, mensagem);
    await repos.whatsapp.registrarMensagem({ conversaId: conversa.id, wamid, direcao: "saida", autor, texto: mensagem }, relogio.agora());
  };

  const encaminhar = async (conversa, motivo) => {
    await repos.whatsapp.atualizarConversa(conversa.id, { aguardandoAtendente: true, motivo }, relogio.agora());
    await avisarEquipe(conversa, motivo);
  };

  const comAviso = async (conversa, resposta) => {
    const ultima = await repos.whatsapp.ultimaSaidaDaIa(conversa.id);
    return !ultima || relogio.agora() - new Date(ultima) > VINTE_E_QUATRO_HORAS_MS ? `${texto.aviso}\n\n${resposta}` : resposta;
  };

  const tratarMensagem = async (m) => {
    if (await repos.whatsapp.existeMensagem(m.wamid)) return;
    const agora = relogio.agora();
    const cliente = await identificarCliente(m.de);
    let conversa = await repos.whatsapp.buscarConversaPorTelefone(m.de);
    if (!conversa) {
      const id = await repos.whatsapp.criarConversa({ telefone: m.de, clienteId: cliente?.id, nomePerfil: m.nome }, agora);
      conversa = await repos.whatsapp.buscarConversaPorId(id);
    } else if (conversa.clienteId !== (cliente?.id ?? null)) {
      await repos.whatsapp.atualizarConversa(conversa.id, { clienteId: cliente?.id ?? null }, agora);
      conversa = { ...conversa, clienteId: cliente?.id ?? null };
    }
    await repos.whatsapp.registrarMensagem({ conversaId: conversa.id, wamid: m.wamid, direcao: "entrada", autor: "cliente", texto: m.tipo === "text" ? m.texto : `[mensagem do tipo ${m.tipo}]` }, agora);

    const comando = m.tipo === "text" ? classificarComando(m.texto) : null;
    if (comando === "sair") {
      await repos.whatsapp.atualizarConversa(conversa.id, { optout: true }, agora);
      return enviar(conversa, texto.saida, "ia");
    }
    if (comando === "voltar") {
      await repos.whatsapp.atualizarConversa(conversa.id, { optout: false }, agora);
      return enviar(conversa, texto.retorno, "ia");
    }
    if (conversa.optout) return undefined;
    if (conversa.modo === "humano") return repos.whatsapp.atualizarConversa(conversa.id, { aguardandoAtendente: true }, agora);
    if ((await repos.whatsapp.entradasDesde(conversa.id, new Date(agora - UMA_HORA_MS))) > MENSAGENS_POR_HORA) return undefined;
    if (m.tipo !== "text") {
      await encaminhar(conversa, `Cliente enviou ${m.tipo}`);
      return enviar(conversa, texto.naoTexto, "ia");
    }
    if (!cliente) {
      await encaminhar(conversa, "Número sem cadastro de cliente");
      return enviar(conversa, await comAviso(conversa, texto.semCadastro), "ia");
    }
    if (!claude.configurado) {
      await encaminhar(conversa, "IA desligada");
      return enviar(conversa, texto.semIa, "ia");
    }

    let resultado;
    try {
      resultado = await responderComIa({ claude, historico: await repos.whatsapp.mensagensRecentes(conversa.id, HISTORICO_PARA_A_IA), cliente, servicos, busca, nomeDoEscritorio, agora });
    } catch {
      await encaminhar(conversa, "Falha ao gerar a resposta");
      return enviar(conversa, texto.falha, "ia");
    }
    if (resultado.atendente) await encaminhar(conversa, resultado.atendente);
    const resposta = resultado.texto || texto.falha;
    return enviar(conversa, await comAviso(conversa, resposta), "ia");
  };

  const exigirConversa = async (id) => {
    const conversa = await repos.whatsapp.buscarConversaPorId(id);
    if (!conversa) throw new ErroNaoEncontrado("Conversa não encontrada.");
    return conversa;
  };

  return {
    configurado: whatsapp.configurado,
    verificarDesafio: (parametros) => whatsapp.verificarDesafio(parametros),
    assinaturaValida: (corpoBruto, cabecalho) => whatsapp.assinaturaValida(corpoBruto, cabecalho),

    estado: () => ({ configurado: whatsapp.configurado, ia: Boolean(claude.configurado), email: emailer.configurado }),

    async processarWebhook(carga) {
      for (const m of extrairMensagens(carga)) {
        try {
          await tratarMensagem(m);
        } catch (erro) {
          console.warn("WhatsApp: falha ao tratar mensagem:", erro.message);
        }
      }
    },

    listarConversas: () => repos.whatsapp.listarConversas(),

    async obterConversa(id) {
      const conversa = await exigirConversa(id);
      return { ...conversa, mensagens: await repos.whatsapp.mensagensRecentes(id, MENSAGENS_NA_TELA) };
    },

    async responderManual(id, mensagem, login) {
      const conversa = await exigirConversa(id);
      if (!String(mensagem ?? "").trim()) throw new ErroDeRequisicao("Escreva a mensagem.");
      if (conversa.optout) throw new ErroDeRequisicao("O cliente pediu para não receber mensagens.");
      await enviar(conversa, String(mensagem).trim(), login);
      await repos.whatsapp.atualizarConversa(id, { modo: "humano", aguardandoAtendente: false }, relogio.agora());
    },

    async assumir(id) {
      await exigirConversa(id);
      await repos.whatsapp.atualizarConversa(id, { modo: "humano" }, relogio.agora());
    },

    async devolverParaIa(id) {
      await exigirConversa(id);
      await repos.whatsapp.atualizarConversa(id, { modo: "ia", aguardandoAtendente: false }, relogio.agora());
    },

    async marcarAtendida(id) {
      await exigirConversa(id);
      await repos.whatsapp.atualizarConversa(id, { aguardandoAtendente: false }, relogio.agora());
    },

    limparAntigas: () => repos.whatsapp.apagarMensagensAnterioresA(new Date(relogio.agora() - DIAS_DE_RETENCAO * VINTE_E_QUATRO_HORAS_MS)),
  };
};
