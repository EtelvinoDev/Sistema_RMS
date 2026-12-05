const paraData = (valor) => new Date(valor.length === 10 ? `${valor}T00:00` : valor);

export const formatarData = (valor) => (valor ? paraData(valor).toLocaleDateString("pt-BR") : "—");
export const formatarDataHora = (valor) => (valor ? paraData(valor).toLocaleString("pt-BR") : "—");
