import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cnpjValido, cpfValido, normalizarCliente, validarCliente } from "../../src/dominio/cliente.js";
import { classificacaoValida, normalizarMovimento, validarResumo } from "../../src/dominio/movimentacao.js";
import { normalizarMonitorado, validarMonitorado } from "../../src/dominio/monitoramento.js";
import { centavosDaOportunidade, normalizarOportunidade, validarOportunidade } from "../../src/dominio/oportunidade.js";
import { aliasDoTribunal, formatarNumeroCnj, normalizarNumeroCnj, numeroCnjValido } from "../../src/dominio/processo-judicial.js";

const CPF = "529.982.247-25";
const CNPJ = "11.222.333/0001-81";
const NUMERO = "0000832-35.2018.4.01.3202";

describe("domínio: cliente", () => {
  it("valida CPF e CNPJ pelos dígitos verificadores", () => {
    assert.ok(cpfValido(CPF) && cnpjValido(CNPJ));
    assert.ok(!cpfValido("529.982.247-24") && !cpfValido("111.111.111-11") && !cpfValido("123"));
    assert.ok(!cnpjValido("11.222.333/0001-82") && !cnpjValido("00000000000000"));
  });

  it("normaliza documento e telefone para dígitos e e-mail para minúsculas", () => {
    const c = normalizarCliente({ nome: "  Maria ", documento: CPF, telefone: "(83) 99999-1234", email: " MARIA@Exemplo.com " });
    assert.deepEqual([c.nome, c.documento, c.telefone, c.email, c.tipo], ["Maria", "52998224725", "83999991234", "maria@exemplo.com", "pessoa fisica"]);
  });

  it("aceita cliente só com nome e apresenta todos os erros de uma vez", () => {
    assert.deepEqual(validarCliente(normalizarCliente({ nome: "Ana" })), []);
    const erros = validarCliente(normalizarCliente({ nome: "", documento: "123", email: "x", telefone: "12", tipo: "outro" }));
    assert.equal(erros.length, 5);
  });

  it("exige CNPJ para pessoa jurídica e CPF para pessoa física", () => {
    assert.deepEqual(validarCliente(normalizarCliente({ nome: "Empresa", tipo: "pessoa juridica", documento: CNPJ })), []);
    assert.deepEqual(validarCliente(normalizarCliente({ nome: "Empresa", tipo: "pessoa juridica", documento: CPF })), ["CNPJ inválido."]);
    assert.deepEqual(validarCliente(normalizarCliente({ nome: "Ana", documento: CNPJ })), ["CPF inválido."]);
  });
});

describe("domínio: oportunidade", () => {
  const base = { clienteId: 1, titulo: "Aposentadoria", area: "Previdenciário" };

  it("começa em 'novo contato' e converte o valor para centavos", () => {
    const o = normalizarOportunidade({ ...base, valorEstimado: "1500.50" });
    assert.equal(o.etapa, "novo contato");
    assert.equal(centavosDaOportunidade(o), 150050);
    assert.deepEqual(validarOportunidade(o), []);
  });

  it("valor é opcional", () => {
    assert.equal(centavosDaOportunidade(normalizarOportunidade(base)), null);
  });

  it("recusa cliente, título, área, etapa e valor inválidos", () => {
    const erros = validarOportunidade(normalizarOportunidade({ clienteId: "", titulo: "", area: "Espacial", etapa: "x", valorEstimado: "-3" }));
    assert.equal(erros.length, 5);
  });
});

describe("domínio: número CNJ e tribunais", () => {
  it("aceita número formatado ou só com dígitos e confere o verificador", () => {
    assert.equal(normalizarNumeroCnj(NUMERO), "00008323520184013202");
    assert.ok(numeroCnjValido(NUMERO) && numeroCnjValido("00008323520184013202"));
    assert.ok(!numeroCnjValido("0000832-36.2018.4.01.3202") && !numeroCnjValido("123") && !numeroCnjValido(null));
    assert.equal(formatarNumeroCnj("00008323520184013202"), NUMERO);
  });

  it("descobre o tribunal pelos campos J e TR", () => {
    const comTribunal = (j, tr) => `0000832${"35"}2018${j}${String(tr).padStart(2, "0")}3202`;
    assert.equal(aliasDoTribunal(comTribunal(4, 1)), "trf1");
    assert.equal(aliasDoTribunal(comTribunal(8, 15)), "tjpb");
    assert.equal(aliasDoTribunal(comTribunal(8, 20)), "tjrn");
    assert.equal(aliasDoTribunal(comTribunal(8, 26)), "tjsp");
    assert.equal(aliasDoTribunal(comTribunal(8, 7)), "tjdft");
    assert.equal(aliasDoTribunal(comTribunal(5, 13)), "trt13");
    assert.equal(aliasDoTribunal(comTribunal(5, 0)), "tst");
    assert.equal(aliasDoTribunal(comTribunal(3, 0)), "stj");
    assert.equal(aliasDoTribunal(comTribunal(6, 15)), "tre-pb");
    assert.equal(aliasDoTribunal(comTribunal(9, 26)), "tjmsp");
  });

  it("devolve null para tribunal não coberto", () => {
    const comTribunal = (j, tr) => `0000832${"35"}2018${j}${String(tr).padStart(2, "0")}3202`;
    assert.equal(aliasDoTribunal(comTribunal(1, 0)), null);
    assert.equal(aliasDoTribunal(comTribunal(8, 99)), null);
    assert.equal(aliasDoTribunal(comTribunal(4, 9)), null);
    assert.equal(aliasDoTribunal("abc"), null);
  });
});

describe("domínio: monitoramento", () => {
  it("normaliza o número e aplica as regras", () => {
    const m = normalizarMonitorado({ numeroCnj: NUMERO, apelido: " Caso Maria ", clienteId: "3" });
    assert.deepEqual([m.numeroCnj, m.apelido, m.clienteId, m.ativo], ["00008323520184013202", "Caso Maria", 3, true]);
    assert.deepEqual(validarMonitorado(m, {}), []);
  });

  it("recusa número inválido, duplicado e vínculos inexistentes", () => {
    assert.match(validarMonitorado(normalizarMonitorado({ numeroCnj: "123" }))[0], /inválido/);
    assert.deepEqual(validarMonitorado(normalizarMonitorado({ numeroCnj: NUMERO }), { numeroJaExiste: true }), ["Este processo já está sendo monitorado."]);
    const erros = validarMonitorado(normalizarMonitorado({ numeroCnj: NUMERO, clienteId: 9, processoId: 8 }), { clienteExiste: false, processoExiste: false });
    assert.deepEqual(erros, ["Cliente não encontrado.", "Protocolo não encontrado."]);
  });
});

describe("domínio: movimentação", () => {
  const bruto = { codigo: 26, nome: "Distribuição", dataHora: "2026-12-01T13:30:00.000Z", complementosTabelados: [{ nome: "tipo_de_distribuicao_redistribuicao", descricao: "Sorteio" }] };

  it("converte o movimento do DataJud e gera assinatura estável", () => {
    const a = normalizarMovimento(bruto, "G1");
    assert.deepEqual([a.codigo, a.nome, a.grau, a.complementos], [26, "Distribuição", "G1", "Tipo de distribuicao redistribuicao: Sorteio"]);
    assert.equal(a.assinatura, normalizarMovimento({ ...bruto }, "G1").assinatura);
    assert.notEqual(a.assinatura, normalizarMovimento(bruto, "G2").assinatura);
  });

  it("descarta movimento sem nome ou com data inválida", () => {
    assert.equal(normalizarMovimento({ ...bruto, nome: "" }, "G1"), null);
    assert.equal(normalizarMovimento({ ...bruto, dataHora: "ontem" }, "G1"), null);
  });

  it("valida o resumo e normaliza a classificação da IA", () => {
    assert.equal(validarResumo("ok"), null);
    assert.ok(validarResumo(" ") && validarResumo("x".repeat(2001)));
    assert.equal(classificacaoValida(" Sentenca "), "sentenca");
    assert.equal(classificacaoValida("qualquer coisa"), "outros");
  });
});
