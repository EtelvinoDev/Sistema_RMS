/** Cor estável por nome: o mesmo responsável sempre recebe a mesma etiqueta. */
export const corDaEtiqueta = (nome) => {
  let matiz = 0;
  for (const caractere of nome) matiz = (matiz * 31 + caractere.charCodeAt(0)) % 360;
  return `hsl(${matiz} 45% 40%)`;
};
