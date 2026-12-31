export const PALETA = Object.freeze(["#315B96", "#c9a24a", "#2f8f5b", "#c0392b", "#7b5ea7", "#16a3a3", "#e07b39", "#8a6d3b"]);
export const COR_DE_OUTROS = "#9aa3b2";

const VOLTA_COMPLETA = Math.PI * 2;
const INICIO = -Math.PI / 2;

const ponto = (cx, cy, raio, angulo) => [cx + raio * Math.cos(angulo), cy + raio * Math.sin(angulo)];
const arredondar = (n) => Math.round(n * 100) / 100;
const coordenadas = ([x, y]) => `${arredondar(x)} ${arredondar(y)}`;

export const fatiasDaRosca = (valores) => {
  const total = valores.reduce((soma, v) => soma + Math.max(v, 0), 0);
  if (total <= 0) return [];
  let angulo = INICIO;
  return valores.flatMap((valor, indice) => {
    if (valor <= 0) return [];
    const fatia = { indice, valor, fracao: valor / total, inicio: angulo, fim: angulo + (valor / total) * VOLTA_COMPLETA };
    angulo = fatia.fim;
    return [fatia];
  });
};

const arco = (cx, cy, raioExterno, raioInterno, inicio, fim) => {
  const grande = fim - inicio > Math.PI ? 1 : 0;
  const p1 = coordenadas(ponto(cx, cy, raioExterno, inicio));
  const p2 = coordenadas(ponto(cx, cy, raioExterno, fim));
  const p3 = coordenadas(ponto(cx, cy, raioInterno, fim));
  const p4 = coordenadas(ponto(cx, cy, raioInterno, inicio));
  return `M ${p1} A ${raioExterno} ${raioExterno} 0 ${grande} 1 ${p2} L ${p3} A ${raioInterno} ${raioInterno} 0 ${grande} 0 ${p4} Z`;
};

export const caminhosDaFatia = ({ cx, cy, raioExterno, raioInterno, inicio, fim }) => {
  if (fim - inicio >= VOLTA_COMPLETA - 1e-6) {
    const meio = inicio + Math.PI;
    return [arco(cx, cy, raioExterno, raioInterno, inicio, meio), arco(cx, cy, raioExterno, raioInterno, meio, inicio + VOLTA_COMPLETA - 1e-4)];
  }
  return [arco(cx, cy, raioExterno, raioInterno, inicio, fim)];
};

export const agruparMaiores = (itens, limite, rotuloDoResto = "Outros") => {
  const ordenados = [...itens].sort((a, b) => b.valor - a.valor);
  if (ordenados.length <= limite) return ordenados;
  const resto = ordenados.slice(limite).reduce((soma, item) => soma + item.valor, 0);
  return [...ordenados.slice(0, limite), { rotulo: rotuloDoResto, valor: resto }];
};

export const corDoItem = (item, indice) => item.cor ?? (item.rotulo === "Outros" ? COR_DE_OUTROS : PALETA[indice % PALETA.length]);
