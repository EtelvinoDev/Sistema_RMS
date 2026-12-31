import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { IDS_DOS_SEGMENTOS } from "../../src/dominio/usuario.js";
import { REGRAS_DE_ACESSO } from "../../src/http/regras-de-acesso.js";
import { criarUpload } from "../../src/http/upload.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";

const regraDe = (caminho) => REGRAS_DE_ACESSO.find((r) => r.padrao.test(caminho));

const rotasDaAreaLogada = () => {
  const config = lerConfiguracao({});
  const armazenamento = criarArmazenamentoFalso();
  const app = criarApp({ servicos: criarServicos({ banco: criarBancoEmMemoria(), armazenamento, config }), upload: criarUpload({ armazenamento, limiteBytes: 1024 }), config });
  const pilha = app._router.stack.filter((l) => /api/.test(l.regexp.source));
  const anonimas = pilha.map((l, i) => (l.name === "<anonymous>" ? i : -1)).filter((i) => i >= 0);
  const inicio = anonimas.at(-1);
  const fim = pilha.findIndex((l) => l.name === "apiNaoEncontrada");
  const rotas = [];
  const percorrer = (camadas) => {
    for (const l of camadas) {
      if (l.route) rotas.push(`${Object.keys(l.route.methods)[0].toUpperCase()} ${l.route.path}`);
      else if (l.name === "router") percorrer(l.handle.stack);
    }
  };
  percorrer(pilha.slice(inicio + 1, fim));
  return rotas;
};

describe("regras de acesso por segmento", () => {
  const rotas = rotasDaAreaLogada();

  it("encontra as rotas da área logada (e só elas: login e integrações ficam de fora)", () => {
    assert.ok(rotas.length > 60, `só ${rotas.length} rotas`);
    assert.ok(!rotas.some((r) => r.includes("/login") || r.includes("/integracoes")));
    assert.ok(rotas.includes("GET /sessao") && rotas.includes("POST /usuarios"));
  });

  it("TODA rota da área logada tem uma regra: rota nova não fica aberta por esquecimento", () => {
    const semRegra = rotas.filter((r) => !regraDe(r.split(" ")[1].replace(/:\w+/g, "1")));
    assert.deepEqual(semRegra, []);
  });

  it("toda regra usa só segmentos que existem", () => {
    for (const regra of REGRAS_DE_ACESSO) for (const lista of [regra.segmentos, regra.leitura, regra.escrita]) assert.ok((lista ?? []).every((s) => IDS_DOS_SEGMENTOS.includes(s)), String(regra.padrao));
  });

  it("os caminhos financeiros de um protocolo exigem Financeiro, e o resto do protocolo, Protocolos", () => {
    assert.deepEqual(regraDe("/processos/7/financeiro").segmentos, ["financeiro"]);
    assert.deepEqual(regraDe("/processos/7/despesas/3").segmentos, ["financeiro"]);
    assert.deepEqual(regraDe("/processos/7/documentos").segmentos, ["protocolos"]);
    assert.deepEqual(regraDe("/processos").segmentos, ["protocolos"]);
    assert.deepEqual(regraDe("/documentos/3/arquivo").segmentos, ["protocolos"]);
  });

  it("clientes: Funil e Monitoramento só leem; escrever exige Clientes", () => {
    const regra = regraDe("/clientes");
    assert.deepEqual(regra.leitura, ["clientes", "funil", "monitoramento"]);
    assert.deepEqual(regra.escrita, ["clientes"]);
  });

  it("gestão de usuários é só para administradores e /sessao é livre para quem está logado", () => {
    assert.equal(regraDe("/usuarios/3/senha").administrador, true);
    assert.equal(regraDe("/sessao").livre, true);
  });
});
