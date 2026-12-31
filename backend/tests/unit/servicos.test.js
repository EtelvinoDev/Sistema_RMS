import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { beforeEach, describe, it } from "node:test";
import { criarServicos } from "../../src/servicos/index.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { acessoDoUsuario } from "../../src/dominio/usuario.js";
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

const ADMIN = acessoDoUsuario({ login: "admin", papel: "administrador" });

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
    const { itens, naoLidas } = await servicos.notificacoes.listar(ADMIN);
    assert.deepEqual(itens.map((i) => i.prazo).sort(), ["2026-12-03", "2026-12-04"]);
    assert.equal(naoLidas, 2);
  });

  it("não duplica notificações e controla leitura", async () => {
    await criarComPrazo("2026-12-03");
    await servicos.notificacoes.listar(ADMIN);
    const { itens } = await servicos.notificacoes.listar(ADMIN);
    assert.equal(itens.length, 1);
    await servicos.notificacoes.marcarComoLida(itens[0].id);
    assert.equal((await servicos.notificacoes.listar(ADMIN)).naoLidas, 0);
  });

  it("marca todas como lidas, inclusive as ainda não geradas", async () => {
    await criarComPrazo("2026-12-03");
    await servicos.notificacoes.marcarTodasComoLidas(ADMIN);
    assert.equal((await servicos.notificacoes.listar(ADMIN)).naoLidas, 0);
  });

  it("some quando o protocolo é encerrado", async () => {
    const id = await criarComPrazo("2026-12-03");
    await servicos.notificacoes.listar(ADMIN);
    await servicos.protocolos.mudarStatus(id, "arquivado", "admin");
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 0);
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

describe("serviço de tarefas", () => {
  const tarefa = (extra = {}) => ({ titulo: "Redigir recurso", prazo: "2026-12-20", responsaveis: ["Ana"], ...extra });
  const listarIds = async (status) => (await servicos.tarefas.listar()).filter((t) => t.status === status).map((t) => t.titulo);

  it("cria tarefa na coluna 'a fazer', no fim da fila", async () => {
    await servicos.tarefas.criar(tarefa({ titulo: "A" }));
    await servicos.tarefas.criar(tarefa({ titulo: "B" }));
    assert.deepEqual(await listarIds("a fazer"), ["A", "B"]);
  });

  it("permite criar já em outra coluna e marca a data de conclusão", async () => {
    await servicos.tarefas.criar(tarefa({ titulo: "Feita", status: "concluida" }));
    const [t] = await servicos.tarefas.listar();
    assert.deepEqual(t.concluidaEm, relogio.agora());
  });

  it("recusa dados inválidos com todos os erros e protocolo vinculado inexistente", async () => {
    await assert.rejects(servicos.tarefas.criar({}), (e) => e.status === 400 && e.erros.length === 2);
    await assert.rejects(servicos.tarefas.criar(tarefa({ processoId: 77 })), /protocolo vinculado não existe/);
  });

  it("vincula a um protocolo existente e expõe o número", async () => {
    const processoId = await servicos.protocolos.criar(entrada({ numero: "55/2026" }), "admin");
    await servicos.tarefas.criar(tarefa({ processoId }));
    const [t] = await servicos.tarefas.listar();
    assert.equal(t.processoId, processoId);
    assert.equal(t.processoNumero, "55/2026");
  });

  it("mantém a tarefa (sem vínculo) quando o protocolo é excluído", async () => {
    const processoId = await servicos.protocolos.criar(entrada(), "admin");
    await servicos.tarefas.criar(tarefa({ processoId }));
    await servicos.protocolos.excluir(processoId);
    const [t] = await servicos.tarefas.listar();
    assert.equal(t.processoId, null);
  });

  it("edita o conteúdo sem mudar coluna nem posição", async () => {
    const id = await servicos.tarefas.criar(tarefa({ titulo: "Antes" }));
    await servicos.tarefas.editar(id, tarefa({ titulo: "Depois", status: "concluida", responsaveis: ["Bia", "Zé"] }));
    const [t] = await servicos.tarefas.listar();
    assert.equal(t.titulo, "Depois");
    assert.equal(t.status, "a fazer");
    assert.deepEqual(t.responsaveis, ["Bia", "Zé"]);
  });

  it("devolve 404 para tarefa inexistente em todas as operações", async () => {
    for (const operacao of [() => servicos.tarefas.editar(9, tarefa()), () => servicos.tarefas.mover(9, { status: "a fazer" }), () => servicos.tarefas.excluir(9)]) {
      await assert.rejects(operacao(), { status: 404 });
    }
  });

  it("move entre colunas, grava a conclusão e reabre limpando a data", async () => {
    const id = await servicos.tarefas.criar(tarefa());
    await servicos.tarefas.mover(id, { status: "em andamento" });
    assert.deepEqual(await listarIds("em andamento"), ["Redigir recurso"]);
    await servicos.tarefas.mover(id, { status: "concluida" });
    assert.deepEqual((await servicos.tarefas.listar())[0].concluidaEm, relogio.agora());
    await servicos.tarefas.mover(id, { status: "a fazer" });
    assert.equal((await servicos.tarefas.listar())[0].concluidaEm, null);
  });

  it("respeita a posição de destino e reordena dentro da mesma coluna", async () => {
    for (const titulo of ["A", "B", "C"]) await servicos.tarefas.criar(tarefa({ titulo }));
    const [a, b, c] = (await servicos.tarefas.listar()).map((t) => t.id);
    await servicos.tarefas.mover(c, { status: "a fazer", posicao: 0 });
    assert.deepEqual(await listarIds("a fazer"), ["C", "A", "B"]);
    await servicos.tarefas.mover(a, { status: "a fazer", posicao: 2 });
    assert.deepEqual(await listarIds("a fazer"), ["C", "B", "A"]);
    await servicos.tarefas.mover(b, { status: "em andamento", posicao: 5 });
    assert.deepEqual(await listarIds("em andamento"), ["B"]);
    assert.deepEqual(await listarIds("a fazer"), ["C", "A"]);
  });

  it("recusa status ou posição inválidos", async () => {
    const id = await servicos.tarefas.criar(tarefa());
    await assert.rejects(servicos.tarefas.mover(id, { status: "feito" }), { status: 400 });
    await assert.rejects(servicos.tarefas.mover(id, {}), { status: 400 });
    for (const posicao of [-1, 1.5, "1"]) await assert.rejects(servicos.tarefas.mover(id, { status: "a fazer", posicao }), /Posição inválida/);
  });

  it("não deixa a movimentação pela metade quando a transação falha", async () => {
    const id = await servicos.tarefas.criar(tarefa());
    const original = banco.repos.tarefas.definirPosicoes;
    banco.repos.tarefas.definirPosicoes = async () => {
      throw new Error("falha simulada");
    };
    await assert.rejects(servicos.tarefas.mover(id, { status: "em andamento" }), /falha simulada/);
    banco.repos.tarefas.definirPosicoes = original;
    assert.equal((await servicos.tarefas.listar())[0].status, "a fazer");
  });

  it("exclui a tarefa", async () => {
    const id = await servicos.tarefas.criar(tarefa());
    await servicos.tarefas.excluir(id);
    assert.equal((await servicos.tarefas.listar()).length, 0);
  });

  it("cria a tarefa com etapas e com comentários iniciais assinados por quem criou", async () => {
    const id = await servicos.tarefas.criar(tarefa({ etapas: [{ texto: "Reunir provas" }, { texto: "Protocolar", concluida: true }], comentarios: ["Cliente já foi avisado"] }), "admin");
    const [t] = await servicos.tarefas.listar();
    assert.equal(t.id, id);
    assert.deepEqual(t.etapas.map((e) => [e.texto, e.concluida]), [["Reunir provas", false], ["Protocolar", true]]);
    assert.deepEqual(t.comentarios.map((c) => [c.autor, c.texto]), [["admin", "Cliente já foi avisado"]]);
  });

  it("edita as etapas (marcar e desmarcar) sem mexer nos comentários", async () => {
    const id = await servicos.tarefas.criar(tarefa({ etapas: [{ texto: "A" }], comentarios: ["Primeiro"] }), "admin");
    await servicos.tarefas.editar(id, tarefa({ etapas: [{ texto: "A", concluida: true }, { texto: "B" }], comentarios: ["Ignorado na edição"] }));
    const [t] = await servicos.tarefas.listar();
    assert.deepEqual(t.etapas.map((e) => [e.texto, e.concluida]), [["A", true], ["B", false]]);
    assert.deepEqual(t.comentarios.map((c) => c.texto), ["Primeiro"]);
  });

  it("comenta uma tarefa existente, recusa texto vazio e tarefa inexistente", async () => {
    const id = await servicos.tarefas.criar(tarefa(), "admin");
    const comentario = await servicos.tarefas.comentar(id, "  Aguardando retorno  ", "admin");
    assert.deepEqual([comentario.autor, comentario.texto], ["admin", "Aguardando retorno"]);
    await assert.rejects(servicos.tarefas.comentar(id, "   ", "admin"), (e) => e.status === 400);
    await assert.rejects(servicos.tarefas.comentar(999, "Oi", "admin"), (e) => e.status === 404);
    assert.equal((await servicos.tarefas.listar())[0].comentarios.length, 1);
  });

  it("exclui um comentário só quando ele pertence à tarefa informada", async () => {
    const a = await servicos.tarefas.criar(tarefa({ titulo: "A" }), "admin");
    const b = await servicos.tarefas.criar(tarefa({ titulo: "B" }), "admin");
    const { id: comentarioId } = await servicos.tarefas.comentar(a, "Nota", "admin");
    await assert.rejects(servicos.tarefas.excluirComentario(b, comentarioId), (e) => e.status === 404);
    await servicos.tarefas.excluirComentario(a, comentarioId);
    assert.deepEqual((await servicos.tarefas.listar()).find((t) => t.id === a).comentarios, []);
    await assert.rejects(servicos.tarefas.excluirComentario(a, comentarioId), (e) => e.status === 404);
  });
});

describe("notificações de tarefas", () => {
  const tarefa = (prazo, extra = {}) => servicos.tarefas.criar({ titulo: `T${prazo}`, prazo, ...extra });

  it("notifica tarefas pendentes vencidas ou que vencem hoje, com tipo 'tarefa'", async () => {
    await tarefa("2026-12-03");
    await tarefa("2026-12-04");
    await tarefa("2026-12-05");
    const { itens, naoLidas } = await servicos.notificacoes.listar(ADMIN);
    assert.equal(naoLidas, 2);
    assert.ok(itens.every((i) => i.tipo === "tarefa"));
    assert.deepEqual(itens.map((i) => i.prazo), ["2026-12-04", "2026-12-03"]);
  });

  it("cada pessoa só vê as notificações das áreas que acessa", async () => {
    await servicos.protocolos.criar({ numero: "N1", titulo: "Vencido", status: "em aberto", prazo: "2026-12-04", responsaveis: [] }, "admin");
    await tarefa("2026-12-04");
    const so = (...segmentos) => acessoDoUsuario({ login: "x", papel: "funcionario", segmentos });
    assert.deepEqual((await servicos.notificacoes.listar(so("tarefas"))).itens.map((i) => i.tipo), ["tarefa"]);
    assert.ok((await servicos.notificacoes.listar(so("protocolos"))).itens.every((i) => i.tipo !== "tarefa"));
    assert.equal((await servicos.notificacoes.listar(so("financeiro"))).itens.length, 0);
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 2);
  });

  it("não notifica tarefa concluída e remove a notificação ao concluir", async () => {
    await tarefa("2026-12-01", { status: "concluida" });
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 0);
    const id = await tarefa("2026-12-01");
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 1);
    await servicos.tarefas.mover(id, { status: "concluida" });
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 0);
  });

  it("reabrir uma tarefa vencida volta a notificar (mesma notificação, já criada)", async () => {
    const id = await tarefa("2026-12-01");
    await servicos.notificacoes.listar(ADMIN);
    await servicos.tarefas.mover(id, { status: "concluida" });
    await servicos.tarefas.mover(id, { status: "em andamento" });
    assert.equal((await servicos.notificacoes.listar(ADMIN)).itens.length, 1);
  });

  it("gera nova notificação quando o prazo muda para outra data vencida", async () => {
    const id = await tarefa("2026-12-01");
    const [primeira] = (await servicos.notificacoes.listar(ADMIN)).itens;
    await servicos.notificacoes.marcarTarefaComoLida(primeira.id);
    await servicos.tarefas.editar(id, { titulo: "T", prazo: "2026-12-02" });
    const { itens } = await servicos.notificacoes.listar(ADMIN);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].lida, false);
  });

  it("mistura protocolos e tarefas na mesma lista e marca todas como lidas", async () => {
    await servicos.protocolos.criar(entrada({ prazo: "2026-12-03" }), "admin");
    await tarefa("2026-12-02");
    const { itens, naoLidas } = await servicos.notificacoes.listar(ADMIN);
    assert.deepEqual(itens.map((i) => i.tipo), ["protocolo", "tarefa"]);
    assert.equal(naoLidas, 2);
    await servicos.notificacoes.marcarTodasComoLidas(ADMIN);
    assert.equal((await servicos.notificacoes.listar(ADMIN)).naoLidas, 0);
  });

  it("marcar leitura de uma não afeta a outra, mesmo com ids parecidos", async () => {
    await servicos.protocolos.criar(entrada({ prazo: "2026-12-03" }), "admin");
    await tarefa("2026-12-03");
    const { itens } = await servicos.notificacoes.listar(ADMIN);
    const deTarefa = itens.find((i) => i.tipo === "tarefa");
    await servicos.notificacoes.marcarTarefaComoLida(deTarefa.id);
    const depois = (await servicos.notificacoes.listar(ADMIN)).itens;
    assert.equal(depois.find((i) => i.tipo === "tarefa").lida, true);
    assert.equal(depois.find((i) => i.tipo === "protocolo").lida, false);
  });
});

describe("serviço de responsáveis", () => {
  it("lista os nomes usados em protocolos e tarefas, sem repetição", async () => {
    await servicos.protocolos.criar(entrada({ responsaveis: ["Ana", "Carla"] }), "admin");
    await servicos.tarefas.criar({ titulo: "T", prazo: "2026-12-20", responsaveis: ["Bia", "Ana"] });
    assert.deepEqual(await servicos.responsaveis.listar(), ["Ana", "Bia", "Carla"]);
  });
});

describe("serviço financeiro", () => {
  const despesa = (extra = {}) => ({ descricao: "Custas iniciais", categoria: "Custas judiciais", valor: 100, data: "2026-12-01", ...extra });
  const novoProtocolo = (numero = "100/2026") => servicos.protocolos.criar(entrada({ numero }), "admin");

  it("expõe as categorias de despesa", () => {
    assert.ok(servicos.financeiro.categorias().includes("Perícia"));
  });

  it("define e atualiza o valor contratado do protocolo", async () => {
    const id = await novoProtocolo();
    await servicos.financeiro.definirValorContratado(id, 15000.5);
    assert.equal((await servicos.financeiro.detalheDoProcesso(id)).valorContratado, 15000.5);
    await servicos.financeiro.definirValorContratado(id, 0);
    assert.equal((await servicos.financeiro.detalheDoProcesso(id)).valorContratado, 0);
  });

  it("recusa valor contratado inválido e protocolo inexistente", async () => {
    const id = await novoProtocolo();
    for (const valor of [-1, "abc", 1.005, undefined, null]) await assert.rejects(servicos.financeiro.definirValorContratado(id, valor), { status: 400 });
    await assert.rejects(servicos.financeiro.definirValorContratado(999, 10), { status: 404 });
  });

  it("cria despesa (padrão: pendente), valida e exige protocolo existente", async () => {
    const id = await novoProtocolo();
    await servicos.financeiro.criarDespesa(id, despesa());
    assert.equal((await servicos.financeiro.detalheDoProcesso(id)).despesas[0].situacao, "pendente");
    await assert.rejects(servicos.financeiro.criarDespesa(id, {}), (e) => e.status === 400 && e.erros.length === 4);
    await assert.rejects(servicos.financeiro.criarDespesa(999, despesa()), { status: 404 });
  });

  it("edita (inclusive marcando como paga) e exclui despesas", async () => {
    const id = await novoProtocolo();
    const despesaId = await servicos.financeiro.criarDespesa(id, despesa());
    await servicos.financeiro.editarDespesa(despesaId, despesa({ valor: 250.75, situacao: "paga", descricao: "Ajustada" }));
    const [d] = (await servicos.financeiro.detalheDoProcesso(id)).despesas;
    assert.deepEqual([d.valor, d.situacao, d.descricao], [250.75, "paga", "Ajustada"]);
    await assert.rejects(servicos.financeiro.editarDespesa(despesaId, {}), { status: 400 });
    await servicos.financeiro.excluirDespesa(despesaId);
    assert.deepEqual((await servicos.financeiro.detalheDoProcesso(id)).despesas, []);
    await assert.rejects(servicos.financeiro.excluirDespesa(despesaId), { status: 404 });
    await assert.rejects(servicos.financeiro.editarDespesa(despesaId, despesa()), { status: 404 });
  });

  it("detalha o protocolo: saldo = contratado - despesas, consumo e categorias", async () => {
    const id = await novoProtocolo();
    await servicos.financeiro.definirValorContratado(id, 1000);
    await servicos.financeiro.criarDespesa(id, despesa({ valor: 300, situacao: "paga" }));
    await servicos.financeiro.criarDespesa(id, despesa({ valor: 100, categoria: "Perícia" }));
    const detalhe = await servicos.financeiro.detalheDoProcesso(id);
    assert.deepEqual([detalhe.resumo.despesas, detalhe.resumo.pagas, detalhe.resumo.pendentes, detalhe.resumo.saldo, detalhe.resumo.percentualConsumido], [400, 300, 100, 600, 40]);
    assert.deepEqual(detalhe.porCategoria.map((c) => [c.categoria, c.percentual]), [["Custas judiciais", 75], ["Perícia", 25]]);
    assert.deepEqual(detalhe.processo, { id, numero: "100/2026", titulo: "Ação", status: "em aberto" });
    await assert.rejects(servicos.financeiro.detalheDoProcesso(999), { status: 404 });
  });

  it("resume todos os protocolos e filtra as despesas pelo período (inclusivo)", async () => {
    const a = await novoProtocolo("A");
    const b = await novoProtocolo("B");
    await servicos.financeiro.definirValorContratado(a, 1000);
    await servicos.financeiro.criarDespesa(a, despesa({ valor: 100, data: "2026-10-31" }));
    await servicos.financeiro.criarDespesa(a, despesa({ valor: 200, data: "2026-11-01" }));
    await servicos.financeiro.criarDespesa(b, despesa({ valor: 50, data: "2026-11-30" }));
    await servicos.financeiro.criarDespesa(b, despesa({ valor: 70, data: "2026-12-01" }));

    const geral = await servicos.financeiro.resumo({});
    assert.equal(geral.totais.despesas, 420);

    const novembro = await servicos.financeiro.resumo({ de: "2026-11-01", ate: "2026-11-30" });
    assert.equal(novembro.totais.despesas, 250);
    assert.equal(novembro.porProcesso.length, 2);
    assert.deepEqual(novembro.periodo, { de: "2026-11-01", ate: "2026-11-30" });
    assert.equal(novembro.porProcesso.find((p) => p.processoId === a).saldo, 800);
    assert.equal((await servicos.financeiro.resumo({ de: "2026-12-01" })).totais.despesas, 70);
    assert.equal((await servicos.financeiro.resumo({ ate: "2026-10-31" })).totais.despesas, 100);
  });

  it("recusa período inválido", async () => {
    await assert.rejects(servicos.financeiro.resumo({ de: "2026-12-01", ate: "2026-11-01" }), { status: 400 });
    await assert.rejects(servicos.financeiro.resumo({ de: "ontem" }), { status: 400 });
    await assert.rejects(servicos.financeiro.relatorio({ ate: "2026-13-01" }), { status: 400 });
  });

  it("lista protocolos sem lançamentos como zerados", async () => {
    await novoProtocolo();
    const { porProcesso, totais } = await servicos.financeiro.resumo({});
    assert.equal(porProcesso.length, 1);
    assert.deepEqual([porProcesso[0].despesas, porProcesso[0].saldo, porProcesso[0].percentualConsumido], [0, 0, null]);
    assert.equal(totais.quantidadeDeProtocolos, 1);
  });

  it("exclui as despesas e o valor contratado junto com o protocolo", async () => {
    const id = await novoProtocolo();
    await servicos.financeiro.definirValorContratado(id, 500);
    await servicos.financeiro.criarDespesa(id, despesa());
    await servicos.protocolos.excluir(id);
    const { totais } = await servicos.financeiro.resumo({});
    assert.deepEqual([totais.contratado, totais.despesas], [0, 0]);
  });

  it("monta o relatório com o detalhamento de cada protocolo e a data de geração", async () => {
    const id = await novoProtocolo("R-1");
    await novoProtocolo("R-2");
    await servicos.financeiro.criarDespesa(id, despesa({ valor: 80 }));
    const relatorio = await servicos.financeiro.relatorio({});
    assert.deepEqual(relatorio.geradoEm, relogio.agora());
    assert.equal(relatorio.detalhes.length, 2);
    assert.equal(relatorio.detalhes[0].despesas.length, 1);
    assert.deepEqual(relatorio.detalhes[1].despesas, []);
    assert.equal(relatorio.detalhes[0].despesas[0].valor, 80);
  });
});

describe("serviço de relatórios", () => {
  it("gera o PDF com o renderizador injetado e nomeia o arquivo pela data", async () => {
    const chamadas = [];
    const comFalso = criarServicos({ banco, armazenamento, config, relogio, gerarPdf: async (dados) => (chamadas.push(dados), Buffer.from("%PDF-falso")) });
    await comFalso.protocolos.criar(entrada(), "admin");
    const { arquivo, nome } = await comFalso.relatorios.financeiroEmPdf({ de: "2026-01-01" });
    assert.equal(arquivo.toString(), "%PDF-falso");
    assert.equal(nome, "relatorio-financeiro-2026-12-04.pdf");
    assert.deepEqual(chamadas[0].periodo, { de: "2026-01-01", ate: null });
    assert.equal(chamadas[0].detalhes.length, 1);
  });

  it("não gera o PDF quando o período é inválido", async () => {
    let gerou = false;
    const comFalso = criarServicos({ banco, armazenamento, config, relogio, gerarPdf: async () => (gerou = true) });
    await assert.rejects(comFalso.relatorios.financeiroEmPdf({ de: "x" }), { status: 400 });
    assert.equal(gerou, false);
  });
});
