import PDFDocument from "pdfkit";
import { descreverPeriodo, formatarData, formatarDataHora, formatarMoeda, formatarPercentual } from "../../compartilhado/formatacao.js";
import { agruparMaiores, caminhosDaFatia, fatiasDaRosca } from "./geometria.js";

const PAGINA = Object.freeze({ largura: 595.28, altura: 841.89, margem: 40 });
const AREA = PAGINA.largura - PAGINA.margem * 2;
const LIMITE_INFERIOR = PAGINA.altura - PAGINA.margem - 14;

const COR = Object.freeze({ azul: "#111C30", azul2: "#315B96", dourado: "#c9a24a", cinza: "#6b7686", borda: "#D9DEE7", fundo: "#F3F5F9", verde: "#1d6b3a", vermelho: "#b32222", trilho: "#E4E7EC" });
const PALETA = Object.freeze(["#315B96", "#c9a24a", "#2f8f5b", "#c0392b", "#7b5ea7", "#16a3a3", "#e07b39", "#8a6d3b"]);
const COR_DE_OUTROS = "#9aa3b2";

const NEGRITO = "Helvetica-Bold";
const NORMAL = "Helvetica";

const corDoSaldo = (saldo) => (saldo < 0 ? COR.vermelho : COR.verde);

const ajustar = (doc, texto, largura) => {
  let resultado = String(texto);
  if (doc.widthOfString(resultado) <= largura) return resultado;
  while (resultado.length > 1 && doc.widthOfString(`${resultado}…`) > largura) resultado = resultado.slice(0, -1);
  return `${resultado.trimEnd()}…`;
};

const escrever = (doc, texto, x, y, { fonte = NORMAL, tamanho = 8, cor = COR.azul, largura, alinhamento = "left" } = {}) => {
  doc.font(fonte).fontSize(tamanho).fillColor(cor);
  const conteudo = largura ? ajustar(doc, texto, largura) : String(texto);
  doc.text(conteudo, x, y, { width: largura, align: alinhamento, lineBreak: false });
};

const garantirEspaco = (doc, y, altura) => {
  if (y + altura <= LIMITE_INFERIOR) return y;
  doc.addPage();
  return PAGINA.margem;
};

const subtitulo = (doc, texto, y) => {
  escrever(doc, texto, PAGINA.margem, y, { fonte: NEGRITO, tamanho: 12 });
  doc.moveTo(PAGINA.margem, y + 17).lineTo(PAGINA.margem + AREA, y + 17).lineWidth(1.2).strokeColor(COR.dourado).stroke();
  return y + 26;
};

const cabecalho = (doc, relatorio) => {
  doc.rect(0, 0, PAGINA.largura, 72).fill(COR.azul);
  doc.rect(0, 72, PAGINA.largura, 3).fill(COR.dourado);
  escrever(doc, "RELATÓRIO FINANCEIRO", PAGINA.margem, 20, { fonte: NEGRITO, tamanho: 19, cor: "#ffffff" });
  escrever(doc, "Roseno, Morais & Sexto Advogados", PAGINA.margem, 47, { tamanho: 10, cor: COR.dourado });
  escrever(doc, `Período: ${descreverPeriodo(relatorio.periodo)}`, PAGINA.margem, 88, { fonte: NEGRITO, tamanho: 9 });
  escrever(doc, `Gerado em ${formatarDataHora(relatorio.geradoEm)}`, PAGINA.margem, 88, { tamanho: 8, cor: COR.cinza, largura: AREA, alinhamento: "right" });
  return 108;
};

const indicadores = ({ totais }) => [
  { rotulo: "Valor contratado", valor: formatarMoeda(totais.contratado), cor: COR.azul },
  { rotulo: "Despesas", valor: formatarMoeda(totais.despesas), cor: COR.azul },
  { rotulo: "Saldo (contratado - despesas)", valor: formatarMoeda(totais.saldo), cor: corDoSaldo(totais.saldo) },
  { rotulo: "Consumo do valor contratado", valor: formatarPercentual(totais.percentualConsumido), cor: COR.azul },
  { rotulo: "Despesas pagas", valor: formatarMoeda(totais.pagas), cor: COR.verde },
  { rotulo: "Despesas pendentes", valor: formatarMoeda(totais.pendentes), cor: totais.pendentes > 0 ? COR.vermelho : COR.azul },
];

const cartoes = (doc, relatorio, y) => {
  const folga = 10;
  const largura = (AREA - folga * 2) / 3;
  indicadores(relatorio).forEach((item, i) => {
    const x = PAGINA.margem + (i % 3) * (largura + folga);
    const topo = y + Math.floor(i / 3) * 54;
    doc.roundedRect(x, topo, largura, 46, 4).fillAndStroke(COR.fundo, COR.borda);
    doc.rect(x, topo, 3, 46).fill(COR.dourado);
    escrever(doc, item.rotulo, x + 12, topo + 9, { tamanho: 7.5, cor: COR.cinza, largura: largura - 18 });
    escrever(doc, item.valor, x + 12, topo + 23, { fonte: NEGRITO, tamanho: 14, cor: item.cor, largura: largura - 18 });
  });
  return y + 2 * 54 + 10;
};

const LARGURA_DO_GRAFICO = (AREA - 15) / 2;
const ALTURA_DO_GRAFICO = 232;

const moldura = (doc, titulo, x, y) => {
  doc.roundedRect(x, y, LARGURA_DO_GRAFICO, ALTURA_DO_GRAFICO, 4).lineWidth(0.8).strokeColor(COR.borda).stroke();
  escrever(doc, titulo, x + 10, y + 9, { fonte: NEGRITO, tamanho: 9, largura: LARGURA_DO_GRAFICO - 20 });
};

const semDados = (doc, mensagem, x, y) => escrever(doc, mensagem, x + 10, y + 90, { tamanho: 9, cor: COR.cinza, largura: LARGURA_DO_GRAFICO - 20, alinhamento: "center" });

const rosca = (doc, { titulo, itens, centro, x, y }) => {
  moldura(doc, titulo, x, y);
  const comValor = itens.filter((i) => i.valor > 0);
  const total = comValor.reduce((soma, i) => soma + i.valor, 0);
  if (total <= 0) return semDados(doc, "Sem dados no período.", x, y);

  const cx = x + LARGURA_DO_GRAFICO / 2;
  const cy = y + 70;
  const colorido = comValor.map((item, i) => ({ ...item, cor: item.cor ?? (item.rotulo === "Outros" ? COR_DE_OUTROS : PALETA[i % PALETA.length]) }));
  for (const fatia of fatiasDaRosca(colorido.map((i) => i.valor))) {
    for (const caminho of caminhosDaFatia({ cx, cy, raioExterno: 46, raioInterno: 28, inicio: fatia.inicio, fim: fatia.fim })) doc.path(caminho).fill(colorido[fatia.indice].cor);
  }
  if (centro) escrever(doc, centro, cx - 26, cy - 6, { fonte: NEGRITO, tamanho: 11, largura: 52, alinhamento: "center" });

  colorido.slice(0, 9).forEach((item, i) => {
    const linha = y + 128 + i * 11;
    doc.rect(x + 12, linha + 1, 6, 6).fill(item.cor);
    escrever(doc, item.rotulo, x + 23, linha, { tamanho: 7.5, largura: 105 });
    escrever(doc, `${formatarMoeda(item.valor)}  (${formatarPercentual((item.valor / total) * 100)})`, x + 128, linha, { tamanho: 7.5, largura: LARGURA_DO_GRAFICO - 138, alinhamento: "right" });
  });
};

const graficoDeConsumo = (doc, { totais }, x, y) => {
  if (totais.contratado <= 0) {
    moldura(doc, "Verba contratada: despesas x saldo", x, y);
    return semDados(doc, "Nenhum valor contratado informado.", x, y);
  }
  const itens = [
    { rotulo: "Despesas", valor: totais.despesas, cor: totais.saldo < 0 ? COR.vermelho : COR.azul2 },
    { rotulo: "Saldo disponível", valor: Math.max(totais.saldo, 0), cor: COR.verde },
  ];
  rosca(doc, { titulo: "Verba contratada: despesas x saldo", itens, centro: formatarPercentual(totais.percentualConsumido), x, y });
  if (totais.saldo < 0) escrever(doc, `Despesas acima do contratado em ${formatarMoeda(-totais.saldo)}`, x + 10, y + ALTURA_DO_GRAFICO - 16, { tamanho: 7.5, cor: COR.vermelho, fonte: NEGRITO, largura: LARGURA_DO_GRAFICO - 20 });
};

const graficoDeBarras = (doc, { porProcesso }, x, y) => {
  moldura(doc, "Despesas x valor contratado, por protocolo", x, y);
  const itens = [...porProcesso].filter((p) => p.despesas > 0 || p.contratado > 0).sort((a, b) => b.despesas - a.despesas).slice(0, 8);
  if (!itens.length) return semDados(doc, "Sem dados no período.", x, y);

  const larguraDaBarra = LARGURA_DO_GRAFICO - 24;
  itens.forEach((p, i) => {
    const topo = y + 30 + i * 24;
    const proporcao = p.contratado > 0 ? Math.min(p.despesas / p.contratado, 1) : p.despesas > 0 ? 1 : 0;
    escrever(doc, p.numero, x + 12, topo, { fonte: NEGRITO, tamanho: 7.5, largura: 80 });
    escrever(doc, `${formatarMoeda(p.despesas)} de ${formatarMoeda(p.contratado)} (${formatarPercentual(p.percentualConsumido)})`, x + 12, topo, { tamanho: 7, cor: COR.cinza, largura: larguraDaBarra, alinhamento: "right" });
    doc.roundedRect(x + 12, topo + 11, larguraDaBarra, 6, 3).fill(COR.trilho);
    if (proporcao > 0) doc.roundedRect(x + 12, topo + 11, Math.max(larguraDaBarra * proporcao, 4), 6, 3).fill(p.saldo < 0 ? COR.vermelho : COR.azul2);
  });
};

const graficos = (doc, relatorio, y) => {
  const xEsquerda = PAGINA.margem;
  const xDireita = PAGINA.margem + LARGURA_DO_GRAFICO + 15;
  const porCategoria = relatorio.porCategoria.map((c) => ({ rotulo: c.categoria, valor: c.valor }));
  const porProtocolo = agruparMaiores(relatorio.porProcesso.map((p) => ({ rotulo: p.numero, valor: p.despesas })), 5);

  graficoDeConsumo(doc, relatorio, xEsquerda, y);
  rosca(doc, { titulo: "Despesas por categoria", itens: porCategoria, x: xDireita, y });
  const segundaLinha = y + ALTURA_DO_GRAFICO + 12;
  rosca(doc, { titulo: "Participação de cada protocolo nas despesas", itens: porProtocolo, x: xEsquerda, y: segundaLinha });
  graficoDeBarras(doc, relatorio, xDireita, segundaLinha);
  return segundaLinha + ALTURA_DO_GRAFICO + 14;
};

const ALTURA_DA_LINHA = 16;

const tabela = (doc, colunas, linhas, yInicial) => {
  const cabecalhoDaTabela = (y) => {
    doc.rect(PAGINA.margem, y, AREA, ALTURA_DA_LINHA + 2).fill(COR.azul);
    let x = PAGINA.margem;
    for (const coluna of colunas) {
      escrever(doc, coluna.rotulo, x + 4, y + 5, { fonte: NEGRITO, tamanho: 7, cor: "#ffffff", largura: coluna.largura - 8, alinhamento: coluna.alinhamento });
      x += coluna.largura;
    }
    return y + ALTURA_DA_LINHA + 2;
  };

  let y = garantirEspaco(doc, yInicial, ALTURA_DA_LINHA * 3);
  y = cabecalhoDaTabela(y);
  linhas.forEach((linha, indice) => {
    if (y + ALTURA_DA_LINHA > LIMITE_INFERIOR) {
      doc.addPage();
      y = cabecalhoDaTabela(PAGINA.margem);
    }
    if (linha.negrito) doc.rect(PAGINA.margem, y, AREA, ALTURA_DA_LINHA).fill(COR.borda);
    else if (indice % 2 === 1) doc.rect(PAGINA.margem, y, AREA, ALTURA_DA_LINHA).fill(COR.fundo);
    let x = PAGINA.margem;
    colunas.forEach((coluna, i) => {
      escrever(doc, linha.celulas[i], x + 4, y + 5, { fonte: linha.negrito ? NEGRITO : NORMAL, tamanho: 7.5, cor: linha.cores?.[i] ?? COR.azul, largura: coluna.largura - 8, alinhamento: coluna.alinhamento });
      x += coluna.largura;
    });
    y += ALTURA_DA_LINHA;
  });
  return y + 12;
};

const resumoPorProtocolo = (doc, { porProcesso, totais }, y) => {
  const colunas = [
    { rotulo: "Protocolo", largura: 58, alinhamento: "left" },
    { rotulo: "Título", largura: 105, alinhamento: "left" },
    { rotulo: "Contratado", largura: 62, alinhamento: "right" },
    { rotulo: "Despesas", largura: 62, alinhamento: "right" },
    { rotulo: "Pendentes", largura: 58, alinhamento: "right" },
    { rotulo: "Saldo", largura: 62, alinhamento: "right" },
    { rotulo: "% consumo", largura: 54, alinhamento: "right" },
    { rotulo: "% do total", largura: 54.28, alinhamento: "right" },
  ];
  const linhas = porProcesso.map((p) => ({
    celulas: [p.numero, p.titulo, formatarMoeda(p.contratado), formatarMoeda(p.despesas), formatarMoeda(p.pendentes), formatarMoeda(p.saldo), formatarPercentual(p.percentualConsumido), formatarPercentual(p.participacao)],
    cores: [undefined, undefined, undefined, undefined, undefined, corDoSaldo(p.saldo)],
  }));
  linhas.push({
    negrito: true,
    celulas: ["TOTAL", `${totais.quantidadeDeProtocolos} protocolos`, formatarMoeda(totais.contratado), formatarMoeda(totais.despesas), formatarMoeda(totais.pendentes), formatarMoeda(totais.saldo), formatarPercentual(totais.percentualConsumido), porProcesso.length ? "100%" : "—"],
  });
  return tabela(doc, colunas, linhas, y);
};

const COLUNAS_DAS_DESPESAS = Object.freeze([
  { rotulo: "Data", largura: 56, alinhamento: "left" },
  { rotulo: "Categoria", largura: 100, alinhamento: "left" },
  { rotulo: "Descrição", largura: 209, alinhamento: "left" },
  { rotulo: "Situação", largura: 60, alinhamento: "left" },
  { rotulo: "Valor", largura: 90.28, alinhamento: "right" },
]);

const detalhamento = (doc, { detalhes, porProcesso }, y) => {
  const resumoPorId = new Map(porProcesso.map((p) => [p.processoId, p]));
  for (const { processo, despesas } of detalhes) {
    const resumo = resumoPorId.get(processo.id);
    y = garantirEspaco(doc, y, 78);
    doc.roundedRect(PAGINA.margem, y, AREA, 30, 4).fill(COR.fundo);
    doc.rect(PAGINA.margem, y, 3, 30).fill(COR.dourado);
    escrever(doc, `${processo.numero} — ${processo.titulo}`, PAGINA.margem + 12, y + 6, { fonte: NEGRITO, tamanho: 9, largura: AREA - 140 });
    escrever(doc, processo.status, PAGINA.margem + 12, y + 18, { tamanho: 7.5, cor: COR.cinza, largura: 120 });
    escrever(doc, `Contratado ${formatarMoeda(resumo.contratado)}  ·  Despesas ${formatarMoeda(resumo.despesas)}  ·  Saldo ${formatarMoeda(resumo.saldo)}`, PAGINA.margem + 130, y + 18, { tamanho: 7.5, cor: corDoSaldo(resumo.saldo), largura: AREA - 140, alinhamento: "right" });
    y += 36;

    if (!despesas.length) {
      escrever(doc, "Nenhuma despesa no período.", PAGINA.margem + 12, y, { tamanho: 8, cor: COR.cinza });
      y += 22;
      continue;
    }
    const linhas = despesas.map((d) => ({ celulas: [formatarData(d.data), d.categoria, d.descricao, d.situacao === "paga" ? "Paga" : "Pendente", formatarMoeda(d.valor)], cores: [undefined, undefined, undefined, d.situacao === "paga" ? COR.verde : COR.vermelho] }));
    linhas.push({ negrito: true, celulas: ["", "", `Total (${despesas.length} ${despesas.length === 1 ? "despesa" : "despesas"})`, "", formatarMoeda(resumo.despesas)] });
    y = tabela(doc, COLUNAS_DAS_DESPESAS, linhas, y);
  }
  return y;
};

const rodapes = (doc) => {
  const { count, start } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(start + i);
    doc.page.margins.bottom = 0;
    const topo = PAGINA.altura - 28;
    doc.moveTo(PAGINA.margem, topo - 6).lineTo(PAGINA.margem + AREA, topo - 6).lineWidth(0.5).strokeColor(COR.borda).stroke();
    escrever(doc, "Sistema RMS · Relatório financeiro", PAGINA.margem, topo, { tamanho: 7, cor: COR.cinza });
    escrever(doc, `Página ${i + 1} de ${count}`, PAGINA.margem, topo, { tamanho: 7, cor: COR.cinza, largura: AREA, alinhamento: "right" });
  }
};

export const gerarPdfFinanceiro = (relatorio, { comprimir = true } = {}) =>
  new Promise((resolver, rejeitar) => {
    const doc = new PDFDocument({ size: "A4", margin: PAGINA.margem, compress: comprimir, bufferPages: true, info: { Title: "Relatório Financeiro", Author: "Sistema RMS", Subject: descreverPeriodo(relatorio.periodo) } });
    const partes = [];
    doc.on("data", (parte) => partes.push(parte));
    doc.on("end", () => resolver(Buffer.concat(partes)));
    doc.on("error", rejeitar);

    try {
      let y = cabecalho(doc, relatorio);
      y = cartoes(doc, relatorio, y);
      y = subtitulo(doc, "Gráficos", y);
      graficos(doc, relatorio, y);

      doc.addPage();
      y = subtitulo(doc, "Resumo por protocolo", PAGINA.margem);
      y = resumoPorProtocolo(doc, relatorio, y);
      y = garantirEspaco(doc, y, 70);
      y = subtitulo(doc, "Detalhamento das despesas", y);
      detalhamento(doc, relatorio, y);
      rodapes(doc);
      doc.end();
    } catch (erro) {
      rejeitar(erro);
    }
  });
