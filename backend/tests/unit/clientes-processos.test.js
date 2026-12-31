import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { ErroDeIntegracao } from "../../src/compartilhado/erros.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

const publicacao = (numeroCnj, extra = {}) => ({
  numeroCnj,
  assinatura: `${numeroCnj}-${extra.dataDisponibilizacao ?? "2026-08-17"}`,
  dataDisponibilizacao: "2026-08-17",
  tipo: "Intimação",
  tribunal: "TJPB",
  orgao: "1º Juizado Especial Misto de Patos",
  partes: ["MARIA DA SILVA"],
  texto: "Intime-se a parte para manifestação. Prazo: 05 (cinco) dias.",
  ...extra,
});

describe("processos do cliente", () => {
  let servicos;
  let resposta;
  let consultas;
  let respostaPorTexto;

  beforeEach(() => {
    consultas = [];
    respostaPorTexto = async () => ({ publicacoes: [] });
    resposta = async () => ({ publicacoes: [publicacao("08088689420228150251"), publicacao("08088689420228150251", { dataDisponibilizacao: "2026-08-10" }), publicacao("00008323520184013202", { dataDisponibilizacao: "2026-07-01", partes: ["OUTRA PESSOA"], texto: "Despacho." })] });
    const djen = { consultarPorOab: async () => ({ publicacoes: [], ignoradas: 0 }), consultarPorNomeDaParte: async (p) => (consultas.push(p), resposta()), consultarPorTexto: async (p) => (consultas.push(p), respostaPorTexto(p)) };
    servicos = criarServicos({ banco: criarBancoEmMemoria(), armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio: criarRelogioControlado("2026-12-08T15:00:00Z"), djen });
  });

  const novoCliente = () => servicos.clientes.criar({ nome: "Maria da Silva", tipo: "pessoa fisica", documento: "52998224725" });

  it("busca no DJEN pelo nome, agrupa por processo e calcula o prazo", async () => {
    const id = await novoCliente();
    const r = await servicos.clientes.processosDoCliente(id);
    assert.ok(consultas.some((c) => c.nomeParte === "Maria da Silva"));
    assert.deepEqual(r.processos.map((p) => p.numeroCnj), ["08088689420228150251", "00008323520184013202"]);
    const [primeiro, segundo] = r.processos;
    assert.deepEqual([primeiro.origens, primeiro.publicacoes.length, primeiro.parteConfere, primeiro.confirmado, primeiro.ultimaPublicacao], [["djen"], 2, true, false, "2026-08-17"]);
    assert.equal(primeiro.publicacoes[0].prazo.prazoFinal, "2026-08-25");
    assert.equal(segundo.parteConfere, false);
  });

  it("devolve o aviso quando o DJEN está fora do ar", async () => {
    const id = await novoCliente();
    resposta = async () => {
      throw new ErroDeIntegracao("O DJEN demorou demais para responder.");
    };
    const r = await servicos.clientes.processosDoCliente(id);
    assert.deepEqual(r.processos, []);
    assert.match(r.avisos[0], /DJEN indisponível/);
  });

  it("confirma pelo CPF no texto e busca o CPF no teor da publicação", async () => {
    const id = await novoCliente();
    respostaPorTexto = async ({ texto }) => ({ publicacoes: texto.includes(".") ? [publicacao("00008323520184013202", { partes: ["M. S."], texto: "Intimação de MARIA, CPF 529.982.247-25, para pagar." })] : [] });
    const r = await servicos.clientes.processosDoCliente(id);
    const confirmado = r.processos.find((p) => p.numeroCnj === "00008323520184013202");
    assert.deepEqual([confirmado.confirmado, confirmado.confirmadoPor], [true, "cpf"]);
    assert.equal(r.processos[0].numeroCnj, "00008323520184013202");
    assert.ok(consultas.some((c) => c.texto === "529.982.247-25") && consultas.some((c) => c.texto === "52998224725"));
  });

  it("não confirma quando o número do CPF é só parte de outro número", async () => {
    const id = await novoCliente();
    respostaPorTexto = async () => ({ publicacoes: [publicacao("00008323520184013202", { texto: "Protocolo 99529982247251 registrado." })] });
    const r = await servicos.clientes.processosDoCliente(id);
    assert.equal(r.processos.some((p) => p.confirmado), false);
  });
});
