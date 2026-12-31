export const MAXIMO_DE_MENSAGENS_ENVIADAS = 20;

export const SUGESTOES = Object.freeze(["O que está atrasado?", "Quais publicações novas chegaram?", "Resuma o funil de atendimento", "Como cadastro um cliente?"]);

export const montarHistorico = (mensagens) => {
  const recentes = mensagens.slice(-MAXIMO_DE_MENSAGENS_ENVIADAS).map(({ papel, texto }) => ({ papel, texto }));
  const primeira = recentes.findIndex((m) => m.papel === "usuario");
  return primeira === -1 ? [] : recentes.slice(primeira);
};

const ROTULOS_DE_ETAPA = Object.freeze({ "novo contato": "Novo contato", "em atendimento": "Em atendimento", "proposta enviada": "Proposta enviada", contratado: "Contratado", perdido: "Perdido" });

export const detalhesDaProposta = (proposta) => {
  const d = proposta.dados;
  const linhas = [];
  if (proposta.tipo === "criar_tarefa") {
    linhas.push(["Prazo", String(d.prazo).split("-").reverse().join("/")]);
    if (d.responsaveis?.length) linhas.push(["Responsáveis", d.responsaveis.join(", ")]);
    if (d.descricao) linhas.push(["Descrição", d.descricao]);
  } else if (proposta.tipo === "lancar_despesa") {
    linhas.push(["Categoria", d.categoria], ["Valor", `R$ ${Number(d.valor).toFixed(2).replace(".", ",")}`], ["Data", String(d.data).split("-").reverse().join("/")], ["Situação", d.situacao]);
  } else if (proposta.tipo === "criar_compromisso") {
    linhas.push(["Tipo", d.tipo], ["Data", String(d.data).split("-").reverse().join("/")]);
    if (d.hora) linhas.push(["Hora", d.hora]);
    if (d.local) linhas.push(["Local", d.local]);
  } else if (proposta.tipo === "revisar_publicacao") {
    if (d.tipo) linhas.push(["Tipo", d.tipo]);
    linhas.push(["Disponibilização", String(d.dataDisponibilizacao).split("-").reverse().join("/")]);
  } else {
    linhas.push(["Área", d.area], ["Etapa", ROTULOS_DE_ETAPA[d.etapa] ?? d.etapa]);
    if (d.valorEstimado) linhas.push(["Valor estimado", `R$ ${d.valorEstimado}`]);
    if (d.responsavel) linhas.push(["Responsável", d.responsavel]);
    if (d.origem) linhas.push(["Origem", d.origem]);
  }
  return linhas;
};

export const destinoDaProposta = (proposta) => (proposta.tipo === "criar_tarefa" ? "/tarefas" : "/funil");
