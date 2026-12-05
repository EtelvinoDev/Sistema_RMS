import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agruparPor } from "../../src/compartilhado/colecoes.js";
import { dataValida, formatarDiaLocal } from "../../src/compartilhado/datas.js";
import { cabecalhoDeDisposicao, decodificarNomeOriginal, deveForcarDownload, extensaoSegura } from "../../src/dominio/documento.js";
import { camposAlterados, LIMITES, nomesLimpos, normalizarProtocolo, validarProtocolo } from "../../src/dominio/protocolo.js";
import { acaoDeEncerramento, ehDestinoDeEncerramento, podeSerEncerrado } from "../../src/dominio/status.js";

describe("datas", () => {
  it("aceita apenas datas reais AAAA-MM-DD", () => {
    assert.equal(dataValida("2026-12-04"), true);
    assert.equal(dataValida("2024-02-29"), true);
  });

  it("rejeita datas inexistentes, formatos errados e tipos não textuais", () => {
    for (const ruim of ["2026-02-31", "2026-13-01", "04/12/2026", "2026-1-1", "", null, undefined, 20261204, {}]) {
      assert.equal(dataValida(ruim), false, String(ruim));
    }
    assert.equal(dataValida("2025-02-29"), false);
  });

  it("formata o dia local com zeros à esquerda", () => {
    assert.equal(formatarDiaLocal(new Date(2026, 0, 5)), "2026-01-05");
    assert.equal(formatarDiaLocal(new Date(2026, 11, 31)), "2026-12-31");
  });
});

describe("colecoes.agruparPor", () => {
  it("agrupa preservando a ordem", () => {
    const grupos = agruparPor([{ k: "a", v: 1 }, { k: "b", v: 2 }, { k: "a", v: 3 }], (x) => x.k);
    assert.deepEqual(grupos.get("a").map((x) => x.v), [1, 3]);
    assert.equal(grupos.get("c"), undefined);
  });
});

describe("status", () => {
  it("só permite encerrar para deferido/arquivado, vindo de em aberto", () => {
    assert.equal(ehDestinoDeEncerramento("deferido"), true);
    assert.equal(ehDestinoDeEncerramento("arquivado"), true);
    assert.equal(ehDestinoDeEncerramento("em aberto"), false);
    assert.equal(ehDestinoDeEncerramento("constructor"), false);
    assert.equal(podeSerEncerrado("em aberto"), true);
    assert.equal(podeSerEncerrado("deferido"), false);
  });

  it("mapeia cada destino à ação do histórico", () => {
    assert.equal(acaoDeEncerramento("deferido"), "Encerramento");
    assert.equal(acaoDeEncerramento("arquivado"), "Arquivamento");
  });
});

describe("protocolo", () => {
  const valido = { numero: "1/2026", titulo: "Ação", status: "em aberto", prazo: "2026-12-10", responsaveis: ["Ana"] };

  it("normaliza espaços, ausências e responsáveis", () => {
    const p = normalizarProtocolo({ numero: "  X ", titulo: " T ", partes: null, status: "arquivado", prazo: "2026-01-01", responsaveis: [" A ", "A", "", "B"] });
    assert.deepEqual({ ...p, responsaveis: [...p.responsaveis] }, { numero: "X", titulo: "T", partes: "", descricao: "", status: "arquivado", dataMovimentacao: "", prazo: "2026-01-01", responsaveis: ["A", "B"] });
  });

  it("devolve objeto imutável", () => {
    assert.throws(() => {
      "use strict";
      normalizarProtocolo(valido).titulo = "outro";
    }, TypeError);
  });

  it("nomesLimpos tolera entradas que não são lista", () => {
    assert.deepEqual(nomesLimpos("texto"), []);
    assert.deepEqual(nomesLimpos(undefined), []);
  });

  it("aceita protocolo válido, inclusive com prazo no passado", () => {
    assert.deepEqual(validarProtocolo(normalizarProtocolo(valido)), []);
    assert.deepEqual(validarProtocolo(normalizarProtocolo({ ...valido, prazo: "1999-01-01", status: "arquivado" })), []);
  });

  it("acumula todos os erros", () => {
    const erros = validarProtocolo(normalizarProtocolo({ status: "x", prazo: "2026-02-31", dataMovimentacao: "ontem" }));
    assert.equal(erros.length, 5);
  });

  it("sinaliza número já existente apenas quando informado", () => {
    assert.deepEqual(validarProtocolo(normalizarProtocolo(valido), { numeroJaExiste: true }), ["Já existe um protocolo com este número."]);
  });

  it("respeita os limites de tamanho das colunas", () => {
    assert.equal(validarProtocolo(normalizarProtocolo({ ...valido, numero: "n".repeat(LIMITES.numero + 1) })).length, 1);
    assert.equal(validarProtocolo(normalizarProtocolo({ ...valido, titulo: "t".repeat(LIMITES.titulo + 1) })).length, 1);
    assert.equal(validarProtocolo(normalizarProtocolo({ ...valido, responsaveis: ["r".repeat(LIMITES.responsavel + 1)] })).length, 1);
    assert.deepEqual(validarProtocolo(normalizarProtocolo({ ...valido, numero: "n".repeat(LIMITES.numero) })), []);
  });

  it("lista apenas os campos alterados, na ordem de exibição", () => {
    const antes = { ...normalizarProtocolo(valido), responsaveis: ["Ana", "Bia"] };
    const depois = { ...antes, titulo: "Outro", responsaveis: ["Bia", "Ana"], prazo: "2026-12-11" };
    assert.deepEqual(camposAlterados(antes, depois), ["Título", "Prazo de entrega"]);
    assert.deepEqual(camposAlterados(antes, antes), []);
  });

  it("trata ausência e vazio como equivalentes ao comparar", () => {
    assert.deepEqual(camposAlterados({ partes: null, responsaveis: [] }, { partes: "", responsaveis: [] }), []);
  });
});

describe("documento", () => {
  it("força download de tipos que o navegador executaria", () => {
    for (const tipo of ["text/html", "image/svg+xml", "application/xml", "text/javascript"]) assert.equal(deveForcarDownload(tipo), true, tipo);
    for (const tipo of ["application/pdf", "image/png", "", undefined]) assert.equal(deveForcarDownload(tipo), false, String(tipo));
  });

  it("monta o cabeçalho Content-Disposition com nome codificado", () => {
    assert.equal(cabecalhoDeDisposicao("petição.pdf", "application/pdf"), "inline; filename*=UTF-8''peti%C3%A7%C3%A3o.pdf");
    assert.match(cabecalhoDeDisposicao("a.html", "text/html"), /^attachment/);
  });

  it("recupera acentos do nome enviado em latin1", () => {
    assert.equal(decodificarNomeOriginal(Buffer.from("petição.pdf", "utf8").toString("latin1")), "petição.pdf");
  });

  it("limita e higieniza a extensão", () => {
    assert.equal(extensaoSegura("a.pdf"), ".pdf");
    assert.equal(extensaoSegura("a.p$d@f"), ".pdf");
    assert.equal(extensaoSegura("a.abcdefghijklmnop").length, 10);
    assert.equal(extensaoSegura("semextensao"), "");
  });
});
