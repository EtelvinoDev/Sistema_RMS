export const linhaFinanceira = (extra = {}) => ({ processoId: 1, numero: "100/2026", titulo: "Ação de despejo", status: "em aberto", contratado: 1000, despesas: 400, pagas: 300, pendentes: 100, saldo: 600, percentualConsumido: 40, participacao: 100, ...extra });

export const resumoFinanceiro = (extra = {}) => {
  const porProcesso = extra.porProcesso ?? [linhaFinanceira(), linhaFinanceira({ processoId: 2, numero: "200/2026", titulo: "Inventário", contratado: 0, despesas: 0, pagas: 0, pendentes: 0, saldo: 0, percentualConsumido: null, participacao: 0 })];
  return {
    periodo: { de: null, ate: null },
    totais: { contratado: 1000, despesas: 400, pagas: 300, pendentes: 100, saldo: 600, percentualConsumido: 40, quantidadeDeDespesas: 3, quantidadeDeProtocolos: porProcesso.length, ...extra.totais },
    porCategoria: [{ categoria: "Perícia", valor: 300, quantidade: 1, percentual: 75 }, { categoria: "Custas judiciais", valor: 100, quantidade: 2, percentual: 25 }],
    porProcesso,
    ...(extra.porCategoria ? { porCategoria: extra.porCategoria } : {}),
  };
};

export const detalheFinanceiro = (extra = {}) => ({
  processo: { id: 1, numero: "100/2026", titulo: "Ação de despejo", status: "em aberto" },
  valorContratado: 1000,
  resumo: linhaFinanceira(),
  porCategoria: [{ categoria: "Perícia", valor: 300, quantidade: 1, percentual: 75 }, { categoria: "Custas judiciais", valor: 100, quantidade: 1, percentual: 25 }],
  despesas: [
    { id: 11, processoId: 1, descricao: "Perícia técnica", categoria: "Perícia", valor: 300, data: "2026-12-01", situacao: "paga" },
    { id: 12, processoId: 1, descricao: "Custas iniciais", categoria: "Custas judiciais", valor: 100, data: "2026-12-02", situacao: "pendente" },
  ],
  ...extra,
});
