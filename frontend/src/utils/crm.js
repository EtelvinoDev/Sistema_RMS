import { formatarMoeda } from "./dinheiro.js";

const apenasDigitos = (valor) => String(valor ?? "").replace(/\D/g, "");

export const formatarDocumento = (valor) => {
  const d = apenasDigitos(valor);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return valor ?? "";
};

export const formatarTelefone = (valor) => {
  const d = apenasDigitos(valor);
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return valor ?? "";
};

export const formatarNumeroCnj = (valor) => {
  const d = apenasDigitos(valor);
  return d.length === 20 ? `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}` : String(valor ?? "");
};

const semAcento = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const filtrarClientes = (clientes, busca) => {
  const termo = semAcento(busca).trim();
  if (!termo) return clientes;
  const digitos = apenasDigitos(termo);
  return clientes.filter((c) => semAcento(c.nome).includes(termo) || semAcento(c.email).includes(termo) || (digitos && ((c.documento ?? "").includes(digitos) || (c.telefone ?? "").includes(digitos))));
};

export const clienteVazio = () => ({ nome: "", tipo: "pessoa fisica", documento: "", telefone: "", email: "", observacoes: "" });

export const camposDoCliente = (cliente) => ({
  nome: cliente.nome,
  tipo: cliente.tipo,
  documento: formatarDocumento(cliente.documento),
  telefone: formatarTelefone(cliente.telefone),
  email: cliente.email ?? "",
  observacoes: cliente.observacoes ?? "",
});

export const validarFormularioDeCliente = (campos) => (campos.nome.trim() ? [] : ["Informe o nome do cliente."]);

export const ETAPAS = Object.freeze([
  { valor: "novo contato", titulo: "Novo contato" },
  { valor: "em atendimento", titulo: "Em atendimento" },
  { valor: "proposta enviada", titulo: "Proposta enviada" },
  { valor: "contratado", titulo: "Contratado" },
  { valor: "perdido", titulo: "Perdido" },
]);

export const agruparPorEtapa = (oportunidades) => Object.fromEntries(ETAPAS.map(({ valor }) => [valor, oportunidades.filter((o) => o.etapa === valor)]));

export const etapaVizinha = (etapa, direcao) => ETAPAS[ETAPAS.findIndex((e) => e.valor === etapa) + direcao]?.valor ?? null;

export const totalEstimado = (oportunidades) => oportunidades.reduce((soma, o) => soma + (o.valorEstimadoCentavos ?? 0), 0) / 100;

export const rotuloDoTotal = (oportunidades) => (oportunidades.some((o) => o.valorEstimadoCentavos !== null) ? formatarMoeda(totalEstimado(oportunidades)) : "");

export const filtrarOportunidades = (oportunidades, { busca = "", area = "" } = {}) => {
  const termo = semAcento(busca).trim();
  return oportunidades.filter((o) => (!area || o.area === area) && (!termo || semAcento(`${o.titulo} ${o.clienteNome} ${o.responsavel ?? ""}`).includes(termo)));
};

export const oportunidadeVazia = (etapa = "novo contato") => ({ clienteId: "", titulo: "", area: "", etapa, origem: "", valorEstimado: "", responsavel: "", observacoes: "" });

export const camposDaOportunidade = (o) => ({
  clienteId: String(o.clienteId),
  titulo: o.titulo,
  area: o.area,
  etapa: o.etapa,
  origem: o.origem ?? "",
  valorEstimado: o.valorEstimadoCentavos === null ? "" : (o.valorEstimadoCentavos / 100).toFixed(2).replace(".", ","),
  responsavel: o.responsavel ?? "",
  observacoes: o.observacoes ?? "",
});

export const valorParaEnvio = (texto) => {
  const limpo = String(texto ?? "").replace(/R\$|\s/g, "");
  if (!limpo) return "";
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  return /^\d+(\.\d{1,2})?$/.test(normalizado) ? normalizado : null;
};

export const validarFormularioDeOportunidade = (campos) => {
  const erros = [];
  if (!campos.clienteId) erros.push("Selecione o cliente.");
  if (!campos.titulo.trim()) erros.push("Informe o título da oportunidade.");
  if (!campos.area) erros.push("Selecione a área de atuação.");
  if (valorParaEnvio(campos.valorEstimado) === null) erros.push("Valor estimado inválido: use, por exemplo, 1.500,00.");
  return erros;
};

export const paraEnvioDeOportunidade = (campos) => ({ ...campos, clienteId: Number(campos.clienteId), valorEstimado: valorParaEnvio(campos.valorEstimado) });

export const monitoradoVazio = () => ({ numeroCnj: "", apelido: "", clienteId: "", processoId: "", responsavel: "", ativo: true });

export const camposDoMonitorado = (m) => ({
  numeroCnj: formatarNumeroCnj(m.numeroCnj),
  apelido: m.apelido ?? "",
  clienteId: m.clienteId ? String(m.clienteId) : "",
  processoId: m.processoId ? String(m.processoId) : "",
  responsavel: m.responsavel ?? "",
  ativo: m.ativo,
});

export const validarFormularioDeMonitorado = (campos) => (campos.numeroCnj.trim() ? [] : ["Informe o número do processo."]);

export const paraEnvioDeMonitorado = (campos) => ({ ...campos, clienteId: campos.clienteId ? Number(campos.clienteId) : null, processoId: campos.processoId ? Number(campos.processoId) : null });

export const situacaoDoMonitorado = (m) => {
  if (!m.ativo) return { tipo: "pausado", rotulo: "Pausado" };
  if (m.ultimoErro) return { tipo: "erro", rotulo: "Falha na consulta" };
  if (m.pendentes > 0) return { tipo: "novidade", rotulo: m.pendentes === 1 ? "1 movimentação nova" : `${m.pendentes} movimentações novas` };
  if (!m.ultimaConsultaEm) return { tipo: "aguardando", rotulo: "Aguardando 1ª consulta" };
  return { tipo: "emdia", rotulo: "Em dia" };
};

export const resumoDaVerificacao = (resumo) => {
  if (!resumo) return "";
  if (resumo.resultados && resumo.verificados === 0) return "Nenhum processo ativo para verificar.";
  if (resumo.resultados) {
    const partes = [`${resumo.verificados} processo(s) verificado(s)`, resumo.novas ? `${resumo.novas} movimentação(ões) nova(s)` : "nenhuma novidade"];
    if (resumo.falhas) partes.push(`${resumo.falhas} com falha`);
    return `${partes.join(", ")}.`;
  }
  if (resumo.erro) return resumo.erro;
  return resumo.novas ? `${resumo.novas} movimentação(ões) nova(s).` : resumo.importadas ? `Histórico importado: ${resumo.importadas} movimentação(ões).` : "Nenhuma novidade.";
};

export const ROTULOS_DE_CLASSIFICACAO = Object.freeze({ despacho: "Despacho", decisao: "Decisão", sentenca: "Sentença", intimacao: "Intimação", audiencia: "Audiência", peticao: "Petição", juntada: "Juntada", outros: "Outros" });
