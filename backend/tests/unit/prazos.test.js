import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calcularPrazo, ehDiaUtil, proximoDiaUtil } from "../../src/dominio/prazos.js";

describe("prazos processuais", () => {
  it("conta 5 dias úteis a partir do dia seguinte à publicação (exemplo real)", () => {
    const p = calcularPrazo({ dataDisponibilizacao: "2026-08-17", tipo: "Intimação", texto: 'INTIMADO do teor do DESPACHO: "Intime-se as partes. Prazo: 05 (cinco) dias para manifestação."' });
    assert.deepEqual([p.publicadoEm, p.inicioDoPrazo, p.dias, p.prazoFinal, p.confianca, p.acao], ["2026-08-18", "2026-08-19", 5, "2026-08-25", "alta", "Manifestar-se sobre o despacho"]);
  });

  it("pula fins de semana, feriados nacionais e móveis", () => {
    assert.equal(ehDiaUtil("2026-09-07"), false);
    assert.equal(ehDiaUtil("2026-04-03"), false);
    assert.equal(ehDiaUtil("2026-02-17"), false);
    assert.equal(proximoDiaUtil("2026-09-04"), "2026-09-08");
  });

  it("não conta o recesso forense (20/12 a 20/01) e aceita feriados extras", () => {
    assert.equal(proximoDiaUtil("2026-12-18"), "2027-01-21");
    assert.equal(proximoDiaUtil("2026-08-04", ["2026-08-05"]), "2026-08-06");
  });

  it("lê número por extenso, dias corridos e devolve null sem prazo", () => {
    const p = calcularPrazo({ dataDisponibilizacao: "2026-08-17", texto: "Intime-se a parte para recolher as custas no prazo de dez dias corridos." });
    assert.deepEqual([p.dias, p.tipoDeDias, p.prazoFinal, p.acao], [10, "corridos", "2026-08-28", "Recolher custas"]);
    assert.equal(calcularPrazo({ dataDisponibilizacao: "2026-08-17", texto: "Vistos. Aguarde-se." }), null);
  });
});
