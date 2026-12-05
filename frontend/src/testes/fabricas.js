/** Fábrica de protocolos para testes: só informe o que importa para o caso. */
export const protocolo = (extra = {}) => ({
  id: 1,
  numero: "100/2026",
  titulo: "Ação de teste",
  partes: "",
  descricao: "",
  status: "em aberto",
  dataMovimentacao: "",
  prazo: "2026-12-20",
  criadoEm: "2026-12-01T10:00:00.000Z",
  salvoEm: "2026-12-01T10:00:00.000Z",
  ultimoAcesso: null,
  editadoPor: "admin",
  responsaveis: [],
  ...extra,
});
