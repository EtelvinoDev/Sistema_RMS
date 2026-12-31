export const UFS = Object.freeze(["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SE", "SP", "TO"]);

export const formatarDia = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso ?? "")) ? String(iso).slice(0, 10).split("-").reverse().join("/") : String(iso ?? ""));

export const formatarOab = (advogado) => `OAB ${advogado.numeroOab}/${advogado.ufOab}`;

export const advogadoVazio = () => ({ nome: "", numeroOab: "", ufOab: "", ativo: true });

export const camposDoAdvogado = (advogado) => ({ nome: advogado.nome, numeroOab: advogado.numeroOab, ufOab: advogado.ufOab, ativo: advogado.ativo });

export const validarFormularioDeAdvogado = (campos) => {
  const erros = [];
  if (!campos.nome.trim()) erros.push("Informe o nome do advogado.");
  if (!campos.numeroOab.trim()) erros.push("Informe o número da OAB.");
  if (!campos.ufOab) erros.push("Selecione a UF da OAB.");
  return erros;
};

export const situacaoDoAdvogado = (advogado) => {
  if (!advogado.ativo) return { tipo: "pausado", rotulo: "Pausado" };
  if (advogado.ultimoErro) return { tipo: "erro", rotulo: "Falha na consulta" };
  if (!advogado.ultimaConsultaEm) return { tipo: "aguardando", rotulo: "Aguardando 1ª consulta" };
  return { tipo: "emdia", rotulo: "Em dia" };
};

export const linkSeguro = (link) => (/^https?:\/\//i.test(String(link ?? "")) ? link : null);

export const trechoDaPublicacao = (texto, tamanho = 400) => {
  const limpo = String(texto ?? "").replace(/\s+/g, " ").trim();
  return limpo.length > tamanho ? { texto: `${limpo.slice(0, tamanho - 1)}…`, cortado: true } : { texto: limpo, cortado: false };
};

export const resumoDaBuscaDePublicacoes = (resumo) => {
  if (!resumo) return "";
  if (resumo.resultados && resumo.verificados === 0) return "Nenhum advogado ativo para consultar.";
  const partes = [];
  if (resumo.resultados) partes.push(`${resumo.verificados} advogado(s) consultado(s)`);
  partes.push(resumo.novas ? `${resumo.novas} publicação(ões) nova(s)` : "nenhuma publicação nova");
  if (resumo.falhas) partes.push(`${resumo.falhas} com falha`);
  if (resumo.erro) partes.push(resumo.erro);
  if (resumo.ignoradas) partes.push(`${resumo.ignoradas} item(ns) fora do formato esperado foram ignorados`);
  return `${partes.join(", ")}.`;
};

const MARCAS_DE_PEDIDO = /(intime-?se|intimem-?se|intimad[oa]s?|manifest|cite-?se|cumpra-?se|junte|apresent|comprov|especifi|recolh|emend|contrarraz|impugn|no prazo de|prazo de \d+|sob pena)/i;

export const oQueEstaSendoPedido = (texto) =>
  String(texto ?? "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
    .map((frase) => frase.trim())
    .filter((frase) => frase.length > 15 && MARCAS_DE_PEDIDO.test(frase))
    .slice(0, 3)
    .map((frase) => (frase.length > 350 ? `${frase.slice(0, 349)}…` : frase));

export const linkDaTramitacao = (numeroCnj) => {
  const modelo = import.meta.env?.VITE_TRAMITACAO_URL;
  return modelo ? linkSeguro(modelo.replace("{numero}", String(numeroCnj ?? "").replace(/\D/g, ""))) : null;
};

export const linkDoDjen = (numeroCnj) => `https://comunica.pje.jus.br/consulta?numeroProcesso=${String(numeroCnj ?? "").replace(/\D/g, "")}`;
