import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { beforeEach, describe, it } from "node:test";
import { criarServicos } from "../../src/servicos/index.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

const config = lerConfiguracao({});
const entrada = (extra = {}) => ({ numero: "100/2026", titulo: "Ação", status: "em aberto", prazo: "2026-12-20", dataMovimentacao: "", responsaveis: ["Ana"], ...extra });

let banco, armazenamento, relogio, servicos;
beforeEach(() => {
  banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("segredo", 4) }] });
  armazenamento = criarArmazenamentoFalso();
  relogio = criarRelogioControlado("2026-12-04T12:00:00");
  servicos = criarServicos({ banco, armazenamento, config, relogio });
});

describe("serviço de protocolos", () => {
  it("cria, valida e registra histórico", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    const p = await servicos.protocolos.obter(id, { registrarAcesso: false });
    assert.equal(p.editadoPor, "admin");
    assert.deepEqual(p.historico.map((h) => h.acao), ["Criação"]);
  });

  it("recusa dados inválidos com todos os erros e número duplicado", async () => {
    await assert.rejects(servicos.protocolos.criar({}, "admin"), (e) => e.status === 400 && e.erros.length === 4);
    await servicos.protocolos.criar(entrada(), "admin");
    await assert.rejects(servicos.protocolos.criar(entrada(), "admin"), /Já existe/);
  });

  it("registra o acesso, exceto quando solicitado o contrário", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    assert.equal((await servicos.protocolos.obter(id, { registrarAcesso: false })).ultimoAcesso, null);
    assert.deepEqual((await servicos.protocolos.obter(id)).ultimoAcesso, relogio.agora());
  });

  it("devolve 404 para protocolo inexistente em todas as operações", async () => {
    for (const operacao of [
      () => servicos.protocolos.obter(9),
      () => servicos.protocolos.editar(9, entrada(), "admin"),
      () => servicos.protocolos.mudarStatus(9, "arquivado", "admin"),
      () => servicos.protocolos.excluir(9),
    ]) await assert.rejects(operacao(), { status: 404 });
  });

  it("edita registrando só os campos alterados", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    await servicos.protocolos.editar(id, entrada({ titulo: "Novo", responsaveis: ["Ana", "Zé"] }), "admin");
    const { historico } = await servicos.protocolos.obter(id, { registrarAcesso: false });
    assert.equal(historico.at(-1).campos, "Título, Responsáveis");
    await servicos.protocolos.editar(id, entrada({ titulo: "Novo", responsaveis: ["Ana", "Zé"] }), "admin");
    assert.equal((await servicos.protocolos.obter(id, { registrarAcesso: false })).historico.at(-1).campos, "Nenhum campo alterado");
  });

  it("permite manter o número ao editar, mas não usar o de outro protocolo", async () => {
    const a = await servicos.protocolos.criar(entrada({ numero: "A" }), "admin");
    await servicos.protocolos.criar(entrada({ numero: "B" }), "admin");
    await assert.doesNotReject(servicos.protocolos.editar(a, entrada({ numero: "A" }), "admin"));
    await assert.rejects(servicos.protocolos.editar(a, entrada({ numero: "B" }), "admin"), /Já existe/);
  });

  it("aplica a máquina de estados ao encerrar/arquivar", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    await assert.rejects(servicos.protocolos.mudarStatus(id, "em aberto", "admin"), { status: 400 });
    await servicos.protocolos.mudarStatus(id, "deferido", "admin");
    await assert.rejects(servicos.protocolos.mudarStatus(id, "arquivado", "admin"), { status: 409 });
    const p = await servicos.protocolos.obter(id, { registrarAcesso: false });
    assert.equal(p.status, "deferido");
    assert.equal(p.historico.at(-1).acao, "Encerramento");
  });

  it("não deixa a operação pela metade quando a transação falha", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    const original = banco.repos.historico.registrar;
    banco.repos.historico.registrar = async () => {
      throw new Error("falha simulada");
    };
    await assert.rejects(servicos.protocolos.mudarStatus(id, "arquivado", "admin"), /falha simulada/);
    banco.repos.historico.registrar = original;
    assert.equal((await servicos.protocolos.obter(id, { registrarAcesso: false })).status, "em aberto");
  });

  it("exclui o protocolo e apaga seus arquivos do disco", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    await servicos.documentos.anexar(id, { nomeOriginal: "a.txt", tipo: "text/plain", arquivoArmazenado: "uuid1.txt" });
    await servicos.protocolos.excluir(id);
    assert.deepEqual(armazenamento.apagados, ["uuid1.txt"]);
    assert.equal((await servicos.protocolos.listar()).length, 0);
  });
});

describe("serviço de documentos", () => {
  it("anexa, abre e remove, com histórico e limpeza do arquivo", async () => {
    const id = await servicos.protocolos.criar(entrada(), "admin");
    await servicos.documentos.anexar(id, { nomeOriginal: Buffer.from("petição.pdf").toString("latin1"), tipo: "application/pdf", arquivoArmazenado: "u.pdf" });
    const [doc] = (await servicos.protocolos.obter(id, { registrarAcesso: false })).documentos;
    assert.equal(doc.nome, "petição.pdf");
    assert.deepEqual(await servicos.documentos.abrir(doc.id), { nome: "petição.pdf", tipo: "application/pdf", caminho: "/tmp/rms-teste/u.pdf" });
    await servicos.documentos.remover(doc.id);
    assert.deepEqual(armazenamento.apagados, ["u.pdf"]);
    const { historico } = await servicos.protocolos.obter(id, { registrarAcesso: false });
    assert.deepEqual(historico.map((h) => h.acao), ["Criação", "Documento anexado", "Documento removido"]);
  });

  it("remove o arquivo órfão quando o protocolo não existe", async () => {
    await assert.rejects(servicos.documentos.anexar(99, { nomeOriginal: "a", tipo: "t", arquivoArmazenado: "orfao.bin" }), { status: 404 });
    assert.deepEqual(armazenamento.apagados, ["orfao.bin"]);
  });

  it("devolve 404 para documento inexistente", async () => {
    await assert.rejects(servicos.documentos.abrir(1), { status: 404 });
    await assert.rejects(servicos.documentos.remover(1), { status: 404 });
  });
});

describe("serviço de notificações", () => {
  const criarComPrazo = (prazo, extra) => servicos.protocolos.criar(entrada({ prazo, numero: `N${prazo}${extra?.status ?? ""}`, ...extra }), "admin");

  it("notifica protocolos em aberto vencidos ou que vencem hoje (dia local)", async () => {
    await criarComPrazo("2026-12-03");
    await criarComPrazo("2026-12-04");
    await criarComPrazo("2026-12-05");
    await criarComPrazo("2026-12-01", { status: "arquivado" });
    const { itens, naoLidas } = await servicos.notificacoes.listar();
    assert.deepEqual(itens.map((i) => i.prazo).sort(), ["2026-12-03", "2026-12-04"]);
    assert.equal(naoLidas, 2);
  });

  it("não duplica notificações e controla leitura", async () => {
    await criarComPrazo("2026-12-03");
    await servicos.notificacoes.listar();
    const { itens } = await servicos.notificacoes.listar();
    assert.equal(itens.length, 1);
    await servicos.notificacoes.marcarComoLida(itens[0].id);
    assert.equal((await servicos.notificacoes.listar()).naoLidas, 0);
  });

  it("marca todas como lidas, inclusive as ainda não geradas", async () => {
    await criarComPrazo("2026-12-03");
    await servicos.notificacoes.marcarTodasComoLidas();
    assert.equal((await servicos.notificacoes.listar()).naoLidas, 0);
  });

  it("some quando o protocolo é encerrado", async () => {
    const id = await criarComPrazo("2026-12-03");
    await servicos.notificacoes.listar();
    await servicos.protocolos.mudarStatus(id, "arquivado", "admin");
    assert.equal((await servicos.notificacoes.listar()).itens.length, 0);
  });
});

describe("serviço de autenticação", () => {
  it("autentica e cria sessão consultável", async () => {
    const { token, usuario } = await servicos.autenticacao.entrar({ usuario: "admin", senha: "segredo", origem: "ip" });
    assert.equal(usuario, "admin");
    assert.equal(servicos.autenticacao.usuarioDaSessao(token), "admin");
    servicos.autenticacao.sair(token);
    assert.equal(servicos.autenticacao.usuarioDaSessao(token), null);
  });

  it("usa a mesma mensagem para usuário inexistente e senha errada", async () => {
    const mensagens = [];
    for (const dados of [{ usuario: "x", senha: "y" }, { usuario: "admin", senha: "errada" }, {}]) {
      await assert.rejects(servicos.autenticacao.entrar({ ...dados, origem: "ip" }), (e) => (mensagens.push(e.message), e.status === 401));
    }
    assert.equal(new Set(mensagens).size, 1);
  });

  it("bloqueia após o máximo de falhas, mas só para aquela origem/usuário", async () => {
    for (let i = 0; i < config.login.maxTentativas; i++) await servicos.autenticacao.entrar({ usuario: "admin", senha: "errada", origem: "A" }).catch(() => {});
    await assert.rejects(servicos.autenticacao.entrar({ usuario: "admin", senha: "segredo", origem: "A" }), { status: 429 });
    await assert.doesNotReject(servicos.autenticacao.entrar({ usuario: "admin", senha: "segredo", origem: "B" }));
  });

  it("zera o contador depois de um login bem-sucedido", async () => {
    for (let i = 0; i < config.login.maxTentativas - 1; i++) await servicos.autenticacao.entrar({ usuario: "admin", senha: "errada", origem: "A" }).catch(() => {});
    await servicos.autenticacao.entrar({ usuario: "admin", senha: "segredo", origem: "A" });
    await assert.rejects(servicos.autenticacao.entrar({ usuario: "admin", senha: "errada", origem: "A" }), { status: 401 });
  });
});
