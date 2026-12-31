export const LIMITE_DE_NOTIFICACOES = 50;

const comparar = (a, b) => Number(a.lida) - Number(b.lida) || b.prazo.localeCompare(a.prazo) || b.id - a.id;

export const ordenarNotificacoes = (itens, limite = LIMITE_DE_NOTIFICACOES) => [...itens].sort(comparar).slice(0, limite);
