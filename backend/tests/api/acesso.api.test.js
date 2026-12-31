import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { criarUpload } from "../../src/http/upload.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";

let pasta, servidor, base, servicos, filaDoClaude, pedidosAoClaude;
const clientes = {};

const requisitar = async (metodo, caminho, { corpo, cookie } = {}) => {
  const headers = {};
  if (corpo !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const r = await fetch(base + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { status: r.status, cabecalhos: r.headers, dados: await r.json().catch(() => ({})) };
};

const entrar = async (usuario, senha) => {
  const r = await requisitar("POST", "/api/login", { corpo: { usuario, senha } });
  assert.equal(r.status, 200, `login de ${usuario}`);
  const cookie = r.cabecalhos.get("set-cookie").split(";")[0];
  return { cookie, dados: r.dados, chamar: (m, c, corpo) => requisitar(m, c, { corpo, cookie }) };
};

const criarConta = (login, segmentos, extra = {}) => servicos.usuarios.criar({ login, senha: "senha-forte-1", segmentos, ...extra });

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-acesso-"));
  filaDoClaude = [];
  pedidosAoClaude = [];
  const config = lerConfiguracao({});
  const banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("senha-do-admin", 4) }] });
  const armazenamento = new ArmazenamentoDeArquivos(pasta);
  const claude = { provedor: "anthropic", configurado: true, modelo: "m", responder: async (argumentos) => (pedidosAoClaude.push(structuredClone(argumentos)), filaDoClaude.shift()) };
  servicos = criarServicos({ banco, armazenamento, config, claude });
  const app = criarApp({ servicos, upload: criarUpload({ armazenamento, limiteBytes: 1024 }), config: { ...config, caminhos: { ...config.caminhos, frontend: path.join(pasta, "sem-front") } } });
  servidor = await new Promise((ok) => {
    const s = app.listen(0, "127.0.0.1", () => ok(s));
  });
  base = `http://127.0.0.1:${servidor.address().port}`;
  for (const [login, segmentos] of [["so_tarefas", ["tarefas"]], ["so_funil", ["funil"]], ["so_protocolos", ["protocolos"]], ["so_financeiro", ["financeiro"]], ["so_clientes", ["clientes"]], ["so_assistente", ["assistente", "tarefas"]], ["sem_acesso", []]]) await criarConta(login, segmentos);
  clientes.admin = await entrar("admin", "senha-do-admin");
  for (const login of ["so_tarefas", "so_funil", "so_protocolos", "so_financeiro", "so_clientes", "so_assistente", "sem_acesso"]) clientes[login] = await entrar(login, "senha-forte-1");
});

after(() => {
  servidor.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe("API: sessão e quem pode o quê", () => {
  it("exige login e devolve o acesso atual de quem está logado", async () => {
    assert.equal((await requisitar("GET", "/api/sessao")).status, 401);
    assert.equal((await requisitar("GET", "/api/tarefas")).status, 401);
    const eu = await clientes.so_funil.chamar("GET", "/api/sessao");
    assert.deepEqual(eu.dados, { login: "so_funil", papel: "funcionario", administrador: false, segmentos: ["funil"] });
    const admin = await clientes.admin.chamar("GET", "/api/sessao");
    assert.deepEqual([admin.dados.administrador, admin.dados.segmentos.length], [true, 10]);
    assert.deepEqual([clientes.so_funil.dados.papel, clientes.so_funil.dados.segmentos], ["funcionario", ["funil"]]);
  });

  const MATRIZ = [
    ["GET", "/api/processos", "protocolos"],
    ["GET", "/api/processos/1/documentos", "protocolos"],
    ["GET", "/api/processos/1/financeiro", "financeiro"],
    ["GET", "/api/financeiro/resumo", "financeiro"],
    ["GET", "/api/tarefas", "tarefas"],
    ["GET", "/api/compromissos", "agenda"],
    ["GET", "/api/whatsapp/conversas", "whatsapp"],
    ["GET", "/api/alertas/estado", "publicacoes"],
    ["GET", "/api/modelos-de-documentos", "clientes"],
    ["GET", "/api/oportunidades", "funil"],
    ["GET", "/api/oportunidades/opcoes", "funil"],
    ["GET", "/api/monitoramento", "monitoramento"],
    ["GET", "/api/publicacoes", "publicacoes"],
    ["GET", "/api/advogados", "publicacoes"],
    ["GET", "/api/agente/status", "assistente"],
  ];
  const TODAS = ["so_tarefas", "so_funil", "so_protocolos", "so_financeiro", "so_clientes", "so_assistente", "sem_acesso"];
  const SEGMENTO_DE = { so_tarefas: ["tarefas"], so_funil: ["funil"], so_protocolos: ["protocolos"], so_financeiro: ["financeiro"], so_clientes: ["clientes"], so_assistente: ["assistente", "tarefas"], sem_acesso: [] };

  for (const [metodo, caminho, segmento] of MATRIZ) {
    it(`${metodo} ${caminho} exige o segmento "${segmento}"`, async () => {
      for (const login of TODAS) {
        const r = await clientes[login].chamar(metodo, caminho);
        if (SEGMENTO_DE[login].includes(segmento)) assert.notEqual(r.status, 403, `${login} deveria passar`);
        else assert.equal(r.status, 403, `${login} deveria ser barrado`);
      }
      assert.notEqual((await clientes.admin.chamar(metodo, caminho)).status, 403);
    });
  }

  it("as notificações só aparecem para quem tem protocolos, tarefas ou publicações", async () => {
    for (const login of ["so_funil", "so_financeiro", "so_clientes"]) assert.equal((await clientes[login].chamar("GET", "/api/notificacoes")).status, 403, login);
    for (const login of ["so_tarefas", "so_protocolos"]) assert.equal((await clientes[login].chamar("GET", "/api/notificacoes")).status, 200, login);
  });

  it("a mensagem de acesso negado é clara", async () => {
    const r = await clientes.so_tarefas.chamar("GET", "/api/financeiro/resumo");
    assert.deepEqual([r.status, r.dados.erro], [403, "Você não tem acesso a esta área."]);
  });

  it("clientes: Funil lê a lista (para escolher o cliente) mas só o segmento Clientes altera", async () => {
    assert.equal((await clientes.so_funil.chamar("GET", "/api/clientes")).status, 200);
    assert.equal((await clientes.so_funil.chamar("POST", "/api/clientes", { nome: "X" })).status, 403);
    assert.equal((await clientes.so_funil.chamar("DELETE", "/api/clientes/1")).status, 403);
    assert.equal((await clientes.so_clientes.chamar("POST", "/api/clientes", { nome: "Cliente liberado" })).status, 201);
    assert.equal((await clientes.so_tarefas.chamar("GET", "/api/clientes")).status, 403);
  });

  it("responsáveis (lista de nomes) serve a Protocolos e a Tarefas, e a mais ninguém", async () => {
    assert.equal((await clientes.so_tarefas.chamar("GET", "/api/responsaveis")).status, 200);
    assert.equal((await clientes.so_protocolos.chamar("GET", "/api/responsaveis")).status, 200);
    assert.equal((await clientes.so_funil.chamar("GET", "/api/responsaveis")).status, 403);
  });

  it("a gestão de contas é só do administrador", async () => {
    for (const login of TODAS) {
      assert.equal((await clientes[login].chamar("GET", "/api/usuarios")).status, 403, login);
      assert.equal((await clientes[login].chamar("POST", "/api/usuarios", { login: "x", senha: "senha-forte-1" })).status, 403, login);
    }
    assert.equal((await clientes.admin.chamar("GET", "/api/usuarios")).status, 200);
    assert.match((await clientes.so_tarefas.chamar("GET", "/api/usuarios")).dados.erro, /Apenas administradores/);
  });

  it("rota fora do mapa: funcionário recebe 403 (nega por padrão) e administrador, 404", async () => {
    assert.equal((await clientes.so_tarefas.chamar("GET", "/api/rota-que-nao-existe")).status, 403);
    assert.equal((await clientes.admin.chamar("GET", "/api/rota-que-nao-existe")).status, 404);
  });

  it("as rotas do n8n continuam por token, sem depender das contas de usuário", async () => {
    const r = await requisitar("POST", "/api/integracoes/datajud/verificar");
    assert.equal(r.status, 503);
  });
});

describe("API: o administrador gerencia as contas", () => {
  it("cria a conta, o funcionário entra e só enxerga o que foi liberado; depois o administrador muda tudo", async () => {
    const criada = await clientes.admin.chamar("POST", "/api/usuarios", { login: "carla", senha: "senha-forte-1", papel: "funcionario", segmentos: ["tarefas"] });
    assert.equal(criada.status, 201);
    const carla = await entrar("carla", "senha-forte-1");
    assert.equal((await carla.chamar("GET", "/api/tarefas")).status, 200);
    assert.equal((await carla.chamar("GET", "/api/oportunidades")).status, 403);

    const editada = await clientes.admin.chamar("PUT", `/api/usuarios/${criada.dados.id}`, { papel: "funcionario", segmentos: ["tarefas", "funil"], ativo: true });
    assert.equal(editada.status, 200);
    assert.equal((await carla.chamar("GET", "/api/oportunidades")).status, 200);
    assert.deepEqual((await carla.chamar("GET", "/api/sessao")).dados.segmentos, ["funil", "tarefas"]);

    await clientes.admin.chamar("PUT", `/api/usuarios/${criada.dados.id}`, { papel: "funcionario", segmentos: ["funil"], ativo: true });
    assert.equal((await carla.chamar("GET", "/api/tarefas")).status, 403);

    await clientes.admin.chamar("PUT", `/api/usuarios/${criada.dados.id}`, { papel: "funcionario", segmentos: ["funil"], ativo: false });
    assert.equal((await carla.chamar("GET", "/api/oportunidades")).status, 401);
    assert.equal((await requisitar("POST", "/api/login", { corpo: { usuario: "carla", senha: "senha-forte-1" } })).status, 401);
  });

  it("lista as contas sem a senha e informa as opções para a tela", async () => {
    const lista = (await clientes.admin.chamar("GET", "/api/usuarios")).dados;
    assert.ok(lista.length >= 8);
    assert.ok(lista.every((u) => !("senhaHash" in u) && !("senha" in u)));
    const opcoes = (await clientes.admin.chamar("GET", "/api/usuarios/opcoes")).dados;
    assert.deepEqual([opcoes.segmentos.length, opcoes.papeis], [10, ["administrador", "funcionario"]]);
  });

  it("redefinir a senha desconecta a pessoa e a nova senha passa a valer", async () => {
    const id = (await clientes.admin.chamar("POST", "/api/usuarios", { login: "diego", senha: "senha-forte-1", segmentos: ["tarefas"] })).dados.id;
    const diego = await entrar("diego", "senha-forte-1");
    assert.equal((await clientes.admin.chamar("POST", `/api/usuarios/${id}/senha`, { senha: "curta" })).status, 400);
    assert.equal((await clientes.admin.chamar("POST", `/api/usuarios/${id}/senha`, { senha: "nova-senha-77" })).status, 200);
    assert.equal((await diego.chamar("GET", "/api/tarefas")).status, 401);
    assert.ok(await entrar("diego", "nova-senha-77"));
  });

  it("valida os dados e protege a própria conta e o último administrador", async () => {
    assert.equal((await clientes.admin.chamar("POST", "/api/usuarios", { login: "x", senha: "123" })).status, 400);
    assert.equal((await clientes.admin.chamar("POST", "/api/usuarios", { login: "so_tarefas", senha: "senha-forte-1" })).status, 409);
    const lista = (await clientes.admin.chamar("GET", "/api/usuarios")).dados;
    const admin = lista.find((u) => u.login === "admin");
    assert.equal((await clientes.admin.chamar("PUT", `/api/usuarios/${admin.id}`, { papel: "funcionario", segmentos: [], ativo: true })).status, 409);
    assert.equal((await clientes.admin.chamar("DELETE", `/api/usuarios/${admin.id}`)).status, 409);
    assert.equal((await clientes.admin.chamar("PUT", "/api/usuarios/99999", { papel: "funcionario", segmentos: [] })).status, 404);
    assert.equal((await clientes.admin.chamar("GET", "/api/usuarios/abc")).status, 404);
  });

  it("administrador promove um funcionário, que passa a gerenciar contas; e pode ser rebaixado por ele", async () => {
    const id = (await clientes.admin.chamar("POST", "/api/usuarios", { login: "elisa", senha: "senha-forte-1", segmentos: [] })).dados.id;
    const elisa = await entrar("elisa", "senha-forte-1");
    assert.equal((await elisa.chamar("GET", "/api/usuarios")).status, 403);
    await clientes.admin.chamar("PUT", `/api/usuarios/${id}`, { papel: "administrador", segmentos: [], ativo: true });
    assert.equal((await elisa.chamar("GET", "/api/usuarios")).status, 200);
    assert.equal((await elisa.chamar("GET", "/api/financeiro/resumo")).status, 200);
    const admin = (await elisa.chamar("GET", "/api/usuarios")).dados.find((u) => u.login === "admin");
    assert.equal((await elisa.chamar("PUT", `/api/usuarios/${admin.id}`, { papel: "funcionario", segmentos: [], ativo: true })).status, 200);
    assert.equal((await clientes.admin.chamar("GET", "/api/usuarios")).status, 403);
    await elisa.chamar("PUT", `/api/usuarios/${admin.id}`, { papel: "administrador", segmentos: [], ativo: true });
    assert.equal((await clientes.admin.chamar("GET", "/api/usuarios")).status, 200);
  });
});

describe("API: o assistente de IA respeita os segmentos da pessoa", () => {
  const texto = (valor) => ({ conteudo: [{ type: "text", text: valor }] });
  const usar = (id, name, input = {}) => ({ conteudo: [{ type: "tool_use", id, name, input }] });

  it("só oferece ao modelo as ferramentas dos segmentos liberados e avisa quais são", async () => {
    filaDoClaude.push(texto("Olá"));
    const r = await clientes.so_assistente.chamar("POST", "/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Oi" }] });
    assert.equal(r.status, 200);
    const pedido = pedidosAoClaude.at(-1);
    assert.deepEqual(pedido.ferramentas.map((f) => f.name).sort(), ["listar_tarefas", "propor_criar_tarefa"]);
    assert.match(pedido.sistema, /só tem acesso às áreas: assistente, tarefas/);
  });

  it("mesmo que o modelo peça uma ferramenta de outra área, a consulta é barrada e nada vaza", async () => {
    await servicos.financeiro.resumo({});
    filaDoClaude.push(usar("t1", "resumo_financeiro"), texto("Sem acesso."));
    await clientes.so_assistente.chamar("POST", "/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Quanto gastamos?" }] });
    const retorno = pedidosAoClaude.at(-1).mensagens.at(-1).content[0];
    assert.deepEqual([retorno.type, retorno.is_error, retorno.content], ["tool_result", true, "Você não tem acesso a esta informação."]);
  });

  it("só quem tem o segmento do assistente pode usá-lo, e confirmar exige o segmento do que será criado", async () => {
    assert.equal((await clientes.so_tarefas.chamar("POST", "/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Oi" }] })).status, 403);
    const tarefa = await clientes.so_assistente.chamar("POST", "/api/agente/confirmar", { tipo: "criar_tarefa", dados: { titulo: "Ligar", prazo: "2026-12-20" } });
    assert.equal(tarefa.status, 201);
    const oportunidade = await clientes.so_assistente.chamar("POST", "/api/agente/confirmar", { tipo: "criar_oportunidade", dados: { clienteId: 1, titulo: "X", area: "Cível" } });
    assert.deepEqual([oportunidade.status, oportunidade.dados.erro], [403, "Você não tem acesso ao Funil."]);
  });

  it("administrador tem todas as ferramentas", async () => {
    filaDoClaude.push(texto("ok"));
    await clientes.admin.chamar("POST", "/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Oi" }] });
    assert.equal(pedidosAoClaude.at(-1).ferramentas.length, 19);
  });
});
