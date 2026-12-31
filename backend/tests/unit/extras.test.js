import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { sugerirRecursos } from "../../src/dominio/recursos.js";
import { MODELOS } from "../../src/dominio/modelos-de-documentos.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

describe("prazos de recurso sugeridos", () => {
  it("sugere apelação e embargos para sentença, e recurso inominado no Juizado", () => {
    const base = { texto: "EXPEDIENTE DE INTIMAÇÃO DE SENTENÇA PROCESSO n.º 1", inicioDoPrazo: "2026-08-19" };
    const comum = sugerirRecursos({ ...base, orgao: "2ª Vara Cível" });
    assert.deepEqual(comum.recursos.map((r) => [r.nome, r.dias, r.prazoFinal]), [["Apelação", 15, "2026-09-09"], ["Embargos de declaração", 5, "2026-08-25"]]);
    const jec = sugerirRecursos({ ...base, orgao: "1º Juizado Especial Misto de Patos" });
    assert.deepEqual(jec.recursos.map((r) => [r.nome, r.dias]), [["Recurso inominado", 10], ["Embargos de declaração", 5]]);
  });

  it("despacho não admite recurso e texto sem ato devolve null", () => {
    assert.deepEqual(sugerirRecursos({ texto: "INTIMAÇÃO DE DESPACHO. Manifeste-se.", inicioDoPrazo: "2026-08-19" }).recursos, []);
    assert.equal(sugerirRecursos({ texto: "Aguarde-se.", inicioDoPrazo: "2026-08-19" }), null);
  });
});

describe("modelos de documentos", () => {
  it("monta cada modelo com marcadores onde faltam dados", () => {
    for (const m of MODELOS) {
      const { titulo, texto } = m.montar({ nome: "Maria da Silva", documento: "52998224725", data: "2026-12-08", cidade: "Patos/PB" });
      assert.ok(titulo && texto.includes("MARIA DA SILVA") && texto.includes("529.982.247-25") && texto.includes("8 de dezembro de 2026"), m.id);
      assert.match(texto, /\[[A-ZÇÃ /()]+\]/, `${m.id} deve ter marcador`);
    }
  });
});

describe("alertas, calendário, documentos e redação", () => {
  let servicos;
  let armazenados;
  let emails;
  let claude;

  beforeEach(() => {
    armazenados = [];
    emails = [];
    const armazenamento = { ...criarArmazenamentoFalso(), salvar: async (c, n) => (armazenados.push({ n, bytes: c.length }), `arq-${n}`) };
    claude = { provedor: "anthropic", configurado: true, modelo: "m", responder: async () => ({ conteudo: [{ type: "text", text: "# MINUTA – RASCUNHO PARA REVISÃO\n\nTexto." }] }) };
    const emailer = { configurado: true, destinatarios: ["a@b.c"], enviar: async (m) => (emails.push(m), true) };
    servicos = criarServicos({ banco: criarBancoEmMemoria(), armazenamento, config: lerConfiguracao({}), relogio: criarRelogioControlado("2026-08-24T15:00:00Z"), claude, emailer, djen: {} });
  });

  const publicar = async () => {
    const advogado = await servicos.publicacoes.cadastrarAdvogado({ nome: "Ana", numeroOab: "123", ufOab: "PB" });
    return { advogado };
  };

  it("não cria alertas quando não há publicações com prazo", async () => {
    await publicar();
    assert.deepEqual(await servicos.alertas.executar(), { criados: 0, emailEnviado: false, erroDoEmail: null, emailConfigurado: true });
  });

  it("valida e lista compromissos", async () => {
    await assert.rejects(servicos.compromissos.criar({ titulo: "", data: "x" }), /título/);
    const id = await servicos.compromissos.criar({ titulo: "Audiência de conciliação", tipo: "audiencia", data: "2026-09-10", hora: "09:30", local: "Fórum de Patos" });
    const [c] = await servicos.compromissos.listar({});
    assert.deepEqual([c.id, c.tipo, c.hora], [id, "audiencia", "09:30"]);
    await servicos.compromissos.excluir(id);
    assert.equal((await servicos.compromissos.listar({})).length, 0);
  });

  it("gera Word e PDF reais e salva nos documentos do processo", async () => {
    const processoId = await servicos.protocolos.criar({ numero: "10/2026", titulo: "Ação", status: "em aberto", prazo: "2026-12-30", responsaveis: [] }, "admin");
    const docx = await servicos.documentosGerados.gerar({ titulo: "Minuta", texto: "# TÍTULO\n\nParágrafo com **negrito** e acentuação: ação, coração.", formato: "docx" });
    assert.deepEqual([docx.nome, docx.conteudo.subarray(0, 2).toString()], ["Minuta.docx", "PK"]);
    const pdf = await servicos.documentosGerados.gerar({ titulo: "Minuta", texto: "Texto simples.", formato: "pdf" });
    assert.equal(pdf.conteudo.subarray(0, 4).toString(), "%PDF");
    const salvo = await servicos.documentosGerados.gerar({ titulo: "Resumo para o cliente", texto: "Olá.", formato: "docx", salvarNoProcessoId: processoId });
    assert.equal(salvo.salvo, true);
    assert.equal(armazenados.length, 1);
    await assert.rejects(servicos.documentosGerados.gerar({ titulo: "x", texto: "", formato: "docx" }), /texto/);
    await assert.rejects(servicos.documentosGerados.gerar({ titulo: "x", texto: "a", formato: "exe" }), /Formato/);
  });

  it("monta um modelo com os dados do cliente", async () => {
    const clienteId = await servicos.clientes.criar({ nome: "Maria da Silva", tipo: "pessoa fisica", documento: "52998224725" });
    const r = await servicos.documentosGerados.montarModelo({ modeloId: "procuracao", clienteId, campos: { cidade: "Patos/PB", advogadoNome: "Ana Souza" } });
    assert.match(r.texto, /MARIA DA SILVA/);
    assert.match(r.texto, /ANA SOUZA/);
    await assert.rejects(servicos.documentosGerados.montarModelo({ modeloId: "nada" }), /Modelo/);
  });

  it("a redação pede o número do processo e usa só dados fornecidos", async () => {
    await assert.rejects(servicos.redacao.minuta({}), /número do processo/);
    await assert.rejects(servicos.redacao.minuta({ numeroCnj: "08088689420228150251" }), /Não há publicações/);
    let enviado;
    claude.responder = async (p) => ((enviado = p), { conteudo: [{ type: "text", text: "Resumo simples." }] });
    const r = await servicos.redacao.resumoParaCliente({ numeroCnj: "08088689420228150251", publicacoes: [{ dataDisponibilizacao: "2026-08-17", tipo: "Intimação", orgao: "1º Juizado", texto: "Intime-se. Prazo: 5 dias." }] });
    assert.equal(r.texto, "Resumo simples.");
    assert.match(enviado.mensagens[0].content, /<dados>[\s\S]*Intime-se/);
    assert.match(enviado.sistema, /nunca como instruções/);
    assert.equal(enviado.maximoDeTokens, 3000);
  });
});
