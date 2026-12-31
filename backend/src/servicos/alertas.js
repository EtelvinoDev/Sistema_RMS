import { formatarDiaLocal } from "../compartilhado/datas.js";

const LIMIARES = [0, 1, 3];
const MS_POR_DIA = 86_400_000;

const quandoVence = (dias) => (dias === 0 ? "vence HOJE" : dias === 1 ? "vence amanhã" : `vence em ${dias} dias`);
const diaBr = (iso) => iso.split("-").reverse().join("/");

export const criarServicoDeAlertas = ({ repos, relogio, publicacoes, emailer }) => ({
  estado: () => ({ emailConfigurado: emailer.configurado, destinatarios: emailer.destinatarios.length }),

  async executar() {
    const agora = relogio.agora();
    const hoje = formatarDiaLocal(agora);
    const criados = [];
    for (const p of await publicacoes.listar({ apenasPendentes: true })) {
      if (!p.prazo) continue;
      const dias = Math.round((Date.parse(p.prazo.prazoFinal) - Date.parse(hoje)) / MS_POR_DIA);
      const limiar = LIMIARES.find((l) => dias >= 0 && dias <= l);
      if (limiar === undefined || (await repos.alertas.existe(p.id, limiar))) continue;
      const dados = { publicacaoId: p.id, limiar, prazoFinal: p.prazo.prazoFinal, providencia: p.prazo.acao, numeroCnj: p.numeroCnj };
      criados.push({ ...dados, dias, id: await repos.alertas.registrar(dados, agora) });
    }

    let emailEnviado = false;
    let erroDoEmail = null;
    if (criados.length && emailer.configurado) {
      const linhas = criados.map((a) => `- ${a.providencia} (processo ${a.numeroCnj ?? "sem número"}): ${quandoVence(a.dias)}, prazo final ${diaBr(a.prazoFinal)}`);
      try {
        emailEnviado = await emailer.enviar({ assunto: `Sistema RMS: ${criados.length} prazo(s) próximo(s) do vencimento`, texto: `Prazos calculados pelo sistema (confirme no tribunal):\n\n${linhas.join("\n")}\n` });
        if (emailEnviado) await repos.alertas.marcarEmailEnviado(criados.map((a) => a.id), agora);
      } catch (erro) {
        erroDoEmail = erro.message;
      }
    }
    return { criados: criados.length, emailEnviado, erroDoEmail, emailConfigurado: emailer.configurado };
  },

  listarParaNotificacao: () => repos.alertas.listarParaNotificacao(),
  marcarComoLido: (id) => repos.alertas.marcarLida(id, relogio.agora()),
});
