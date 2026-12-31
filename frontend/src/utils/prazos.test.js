import { describe, expect, it } from "vitest";
import { formatarPrazoFinal, organizarPrazos, situacaoDoPrazo } from "./prazos.js";

describe("prazos", () => {
  it("formata o dia da semana", () => expect(formatarPrazoFinal("2026-08-25")).toBe("ter 25/08/2026"));

  it("classifica o prazo em relação a hoje", () => {
    expect(situacaoDoPrazo("2026-12-10", "2026-12-11").chave).toBe("vencido");
    expect(situacaoDoPrazo("2026-12-11", "2026-12-11").rotulo).toBe("VENCE HOJE");
    expect(situacaoDoPrazo("2026-12-18", "2026-12-11")).toEqual({ chave: "avencer", rotulo: "A VENCER · em 7 dias" });
    expect(situacaoDoPrazo("2026-12-19", "2026-12-11").chave).toBe("noprazo");
  });

  it("conta, ordena e separa o que não tem prazo ou já foi revisado", () => {
    const p = (id, prazoFinal, extra = {}) => ({ id, revisadaEm: null, prazo: prazoFinal ? { prazoFinal } : null, ...extra });
    const r = organizarPrazos([p(1, "2026-12-20"), p(2, "2026-12-01"), p(3, null), p(4, "2026-12-01", { revisadaEm: "x" })], "2026-12-11");
    expect(r.contadores).toEqual({ vencido: 1, hoje: 0, avencer: 0, noprazo: 1 });
    expect(r.itens.map((i) => i.publicacao.id)).toEqual([2, 1]);
    expect(r.semAnalise.map((s) => s.id)).toEqual([3]);
  });
});
