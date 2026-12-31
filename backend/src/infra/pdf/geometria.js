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
    const fracao = valor / total;
    const fatia = { indice, valor, fracao, inicio: angulo, fim: angulo + fracao * VOLTA_COMPLETA };
    angulo = fatia.fim;
    return [fatia];
  });
};

const arco = (cx, cy, raioExterno, raioInterno, inicio, fim) => {
  const grande = fim - inicio > Math.PI ? 1 : 0;
  const [x1, y1] = ponto(cx, cy, raioExterno, inicio);
  const [x2, y2] = ponto(cx, cy, raioExterno, fim);
  const [x3, y3] = ponto(cx, cy, raioInterno, fim);
  const [x4, y4] = ponto(cx, cy, raioInterno, inicio);
  return `M ${coordenadas([x1, y1])} A ${raioExterno} ${raioExterno} 0 ${grande} 1 ${coordenadas([x2, y2])} L ${coordenadas([x3, y3])} A ${raioInterno} ${raioInterno} 0 ${grande} 0 ${coordenadas([x4, y4])} Z`;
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
  const resto = ordenados.slice(limite).reduce((soma, i) => soma + i.valor, 0);
  return [...ordenados.slice(0, limite), { rotulo: rotuloDoResto, valor: resto }];
};
