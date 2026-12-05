/**
 * Testes de ponta a ponta (caixa-preta) da API REST.
 *
 * Sobem o servidor real (src/server.js) contra um MySQL de teste e exercitam
 * os endpoints por HTTP. Por serem independentes da estrutura interna do código,
 * servem como rede de segurança para refatorações.
 *
 * Variáveis necessárias: DB_USER, DB_PASSWORD, DB_NAME (de teste), ADMIN_USUARIO, ADMIN_SENHA.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const PORTA = Number(process.env.E2E_PORT || 3999);
const BASE = `http://127.0.0.1:${PORTA}`;
const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

const DIA = 86_400_000;
const dia = (deslocamento = 0) => {
  const d = new Date(Date.now() + deslocamento * DIA);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let servidor;
let contadorNumero = 0;
const numeroUnico = () => `E2E-${Date.now()}-${++contadorNumero}`;

const esperarPorta = (porta, limiteMs = 15_000) =>
  new Promise((ok, falha) => {
    const fim = Date.now() + limiteMs;
    const tentar = () => {
      const s = net.connect(porta, "127.0.0.1");
      s.on("connect", () => (s.destroy(), ok()));
      s.on("error", () => {
        s.destroy();
        Date.now() > fim ? falha(new Error("Servidor não subiu.")) : setTimeout(tentar, 150);
      });
    };
    tentar();
  });

/** Cliente HTTP mínimo que mantém o cookie de sessão. */
const criarCliente = () => {
  let cookie = "";
  const pedir = async (metodo, caminho, corpo) => {
    const opcoes = { method: metodo, headers: {} };
    if (cookie) opcoes.headers.cookie = cookie;
    if (corpo instanceof FormData) opcoes.body = corpo;
    else if (corpo !== undefined) {
      opcoes.headers["content-type"] = "application/json";
      opcoes.body = JSON.stringify(corpo);
    }
    const resposta = await fetch(BASE + caminho, opcoes);
    const setCookie = resposta.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const tipo = resposta.headers.get("content-type") || "";
    const dados = tipo.includes("json") ? await resposta.json() : await resposta.text();
    return { status: resposta.status, dados, cabecalhos: resposta.headers };
  };
  return {
    cookie: () => cookie,
    get: (c) => pedir("GET", c),
    post: (c, b) => pedir("POST", c, b),
    put: (c, b) => pedir("PUT", c, b),
    del: (c) => pedir("DELETE", c),
  };
};

const protocoloValido = (extra = {}) => ({
  numero: numeroUnico(),
  titulo: "Ação de teste",
  partes: "A x B",
  descricao: "Descrição",
  status: "em aberto",
  dataMovimentacao: dia(-1),
  prazo: dia(10),
  responsaveis: ["Ana", "Bruno"],
  ...extra,
});

let admin;
const criarProtocolo = async (extra) => {
  const r = await admin.post("/api/processos", protocoloValido(extra));
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.dados.id;
};

before(async () => {
  servidor = spawn(process.execPath, ["src/server.js"], {
    cwd: RAIZ,
    env: { ...process.env, PORT: String(PORTA) },
    stdio: "ignore",
  });
  await esperarPorta(PORTA);
  admin = criarCliente();
  const r = await admin.post("/api/login", { usuario: process.env.ADMIN_USUARIO, senha: process.env.ADMIN_SENHA });
  assert.equal(r.status, 200, "login do administrador de teste falhou");
});

after(() => servidor?.kill("SIGTERM"));

describe("autenticação", () => {
  it("recusa credenciais inválidas", async () => {
    const r = await criarCliente().post("/api/login", { usuario: "admin", senha: "errada" });
    assert.equal(r.status, 401);
    assert.match(r.dados.erro, /inválidos/);
  });

  it("recusa usuário inexistente com a mesma mensagem (sem vazar existência)", async () => {
    const a = await criarCliente().post("/api/login", { usuario: "naoexiste", senha: "x" });
    const b = await criarCliente().post("/api/login", { usuario: "admin", senha: "x" });
    assert.deepEqual(a.dados, b.dados);
  });

  it("emite cookie HttpOnly/SameSite=Strict no login", async () => {
    const c = criarCliente();
    const r = await c.post("/api/login", { usuario: process.env.ADMIN_USUARIO, senha: process.env.ADMIN_SENHA });
    const set = r.cabecalhos.get("set-cookie");
    assert.match(set, /HttpOnly/);
    assert.match(set, /SameSite=Strict/);
  });

  it("bloqueia rotas protegidas sem sessão", async () => {
    const r = await criarCliente().get("/api/processos");
    assert.equal(r.status, 401);
  });

  it("encerra a sessão no logout", async () => {
    const c = criarCliente();
    await c.post("/api/login", { usuario: process.env.ADMIN_USUARIO, senha: process.env.ADMIN_SENHA });
    assert.equal((await c.get("/api/processos")).status, 200);
    await c.post("/api/logout");
    assert.equal((await c.get("/api/processos")).status, 401);
  });
});

describe("protocolos: criação e validação", () => {
  it("cria protocolo e registra o histórico de criação", async () => {
    const id = await criarProtocolo();
    const { dados } = await admin.get(`/api/processos/${id}`);
    assert.equal(dados.status, "em aberto");
    assert.deepEqual(dados.responsaveis, ["Ana", "Bruno"]);
    assert.equal(dados.editadoPor, process.env.ADMIN_USUARIO);
    assert.equal(dados.historico[0].acao, "Criação");
  });

  it("permite criar já arquivado e com prazo no passado (regra de registro histórico)", async () => {
    const id = await criarProtocolo({ status: "arquivado", prazo: dia(-400), dataMovimentacao: dia(-500) });
    const { dados } = await admin.get(`/api/processos/${id}`);
    assert.equal(dados.status, "arquivado");
    assert.equal(dados.prazo, dia(-400));
  });

  it("aceita data de movimentação ausente", async () => {
    const id = await criarProtocolo({ dataMovimentacao: "" });
    assert.equal((await admin.get(`/api/processos/${id}`)).dados.dataMovimentacao, "");
  });

  it("devolve todos os erros de validação de uma vez", async () => {
    const r = await admin.post("/api/processos", { numero: " ", titulo: "", status: "x", prazo: "2026-02-31", dataMovimentacao: "ontem" });
    assert.equal(r.status, 400);
    assert.equal(r.dados.erros.length, 5);
  });

  it("rejeita número duplicado", async () => {
    const dados = protocoloValido();
    assert.equal((await admin.post("/api/processos", dados)).status, 201);
    const r = await admin.post("/api/processos", dados);
    assert.equal(r.status, 400);
    assert.match(r.dados.erro, /Já existe/);
  });

  it("normaliza responsáveis (trim, vazios e duplicados)", async () => {
    const id = await criarProtocolo({ responsaveis: [" Carla ", "Carla", "", "  "] });
    assert.deepEqual((await admin.get(`/api/processos/${id}`)).dados.responsaveis, ["Carla"]);
  });

  it("responde 400 para JSON malformado", async () => {
    const r = await fetch(`${BASE}/api/processos`, { method: "POST", headers: { "content-type": "application/json", cookie: admin.cookie() }, body: "{quebrado" });
    assert.equal(r.status, 400);
  });
});

describe("protocolos: consulta e acesso", () => {
  it("lista protocolos com responsáveis", async () => {
    const id = await criarProtocolo();
    const { dados } = await admin.get("/api/processos");
    const item = dados.find((p) => p.id === id);
    assert.deepEqual(item.responsaveis, ["Ana", "Bruno"]);
  });

  it("registra o último acesso, exceto com ?acesso=0", async () => {
    const id = await criarProtocolo();
    assert.equal((await admin.get(`/api/processos/${id}?acesso=0`)).dados.ultimoAcesso, null);
    assert.ok((await admin.get(`/api/processos/${id}`)).dados.ultimoAcesso);
  });

  it("responde 404 para protocolo inexistente", async () => {
    assert.equal((await admin.get("/api/processos/99999999")).status, 404);
  });

  it("responde 404 JSON para rota desconhecida", async () => {
    const r = await admin.get("/api/nao-existe");
    assert.equal(r.status, 404);
    assert.ok(r.dados.erro);
  });
});

describe("protocolos: edição e histórico", () => {
  it("lista no histórico apenas os campos que mudaram", async () => {
    const id = await criarProtocolo();
    const original = (await admin.get(`/api/processos/${id}?acesso=0`)).dados;
    const r = await admin.put(`/api/processos/${id}`, { ...original, titulo: "Novo título", responsaveis: ["Ana"] });
    assert.equal(r.status, 200);
    const { dados } = await admin.get(`/api/processos/${id}?acesso=0`);
    const edicao = dados.historico.find((h) => h.acao === "Edição");
    assert.equal(edicao.campos, "Título, Responsáveis");
    assert.equal(dados.titulo, "Novo título");
  });

  it("registra 'Nenhum campo alterado' quando nada muda", async () => {
    const id = await criarProtocolo();
    const original = (await admin.get(`/api/processos/${id}?acesso=0`)).dados;
    await admin.put(`/api/processos/${id}`, original);
    const { dados } = await admin.get(`/api/processos/${id}?acesso=0`);
    assert.equal(dados.historico.find((h) => h.acao === "Edição").campos, "Nenhum campo alterado");
  });

  it("permite manter o próprio número, mas não usar o de outro protocolo", async () => {
    const a = await criarProtocolo();
    const b = await criarProtocolo();
    const dadosA = (await admin.get(`/api/processos/${a}?acesso=0`)).dados;
    const dadosB = (await admin.get(`/api/processos/${b}?acesso=0`)).dados;
    assert.equal((await admin.put(`/api/processos/${a}`, dadosA)).status, 200);
    assert.equal((await admin.put(`/api/processos/${a}`, { ...dadosA, numero: dadosB.numero })).status, 400);
  });

  it("responde 404 ao editar protocolo inexistente", async () => {
    assert.equal((await admin.put("/api/processos/99999999", protocoloValido())).status, 404);
  });
});

describe("protocolos: mudança de status", () => {
  it("encerra (deferido) e arquiva protocolos em aberto", async () => {
    const a = await criarProtocolo();
    const b = await criarProtocolo();
    assert.equal((await admin.post(`/api/processos/${a}/status`, { status: "deferido" })).status, 200);
    assert.equal((await admin.post(`/api/processos/${b}/status`, { status: "arquivado" })).status, 200);
    const da = (await admin.get(`/api/processos/${a}?acesso=0`)).dados;
    assert.equal(da.status, "deferido");
    assert.equal(da.historico.at(-1).acao, "Encerramento");
    assert.equal((await admin.get(`/api/processos/${b}?acesso=0`)).dados.historico.at(-1).acao, "Arquivamento");
  });

  it("recusa (409) mudar status de protocolo que não está em aberto", async () => {
    const id = await criarProtocolo({ status: "arquivado" });
    assert.equal((await admin.post(`/api/processos/${id}/status`, { status: "deferido" })).status, 409);
  });

  it("recusa status fora de deferido/arquivado", async () => {
    const id = await criarProtocolo();
    assert.equal((await admin.post(`/api/processos/${id}/status`, { status: "em aberto" })).status, 400);
  });

  it("responde 404 para protocolo inexistente", async () => {
    assert.equal((await admin.post("/api/processos/99999999/status", { status: "arquivado" })).status, 404);
  });
});

describe("documentos", () => {
  const enviar = (id, nome, conteudo, tipo = "text/plain") => {
    const f = new FormData();
    f.append("arquivo", new Blob([conteudo], { type: tipo }), nome);
    return admin.post(`/api/processos/${id}/documentos`, f);
  };

  it("anexa, baixa e remove um documento, registrando o histórico", async () => {
    const id = await criarProtocolo();
    assert.equal((await enviar(id, "petição.txt", "conteúdo")).status, 201);
    let { dados } = await admin.get(`/api/processos/${id}?acesso=0`);
    assert.equal(dados.documentos.length, 1);
    assert.equal(dados.documentos[0].nome, "petição.txt");

    const arquivo = await admin.get(`/api/documentos/${dados.documentos[0].id}/arquivo`);
    assert.equal(arquivo.status, 200);
    assert.equal(arquivo.dados, "conteúdo");
    assert.equal(arquivo.cabecalhos.get("x-content-type-options"), "nosniff");
    assert.match(arquivo.cabecalhos.get("content-disposition"), /^inline/);

    assert.equal((await admin.del(`/api/documentos/${dados.documentos[0].id}`)).status, 200);
    ({ dados } = await admin.get(`/api/processos/${id}?acesso=0`));
    assert.equal(dados.documentos.length, 0);
    assert.deepEqual(dados.historico.map((h) => h.acao).slice(-2), ["Documento anexado", "Documento removido"]);
  });

  it("força download (attachment) de tipos executáveis no navegador", async () => {
    const id = await criarProtocolo();
    await enviar(id, "x.html", "<script>alert(1)</script>", "text/html");
    const { dados } = await admin.get(`/api/processos/${id}?acesso=0`);
    const r = await admin.get(`/api/documentos/${dados.documentos[0].id}/arquivo`);
    assert.match(r.cabecalhos.get("content-disposition"), /^attachment/);
  });

  it("recusa envio sem arquivo e para protocolo inexistente", async () => {
    const id = await criarProtocolo();
    assert.equal((await admin.post(`/api/processos/${id}/documentos`, new FormData())).status, 400);
    assert.equal((await enviar(99999999, "a.txt", "a")).status, 404);
  });

  it("responde 404 para documento inexistente", async () => {
    assert.equal((await admin.get("/api/documentos/99999999/arquivo")).status, 404);
    assert.equal((await admin.del("/api/documentos/99999999")).status, 404);
  });

  it("exclui os documentos junto com o protocolo", async () => {
    const id = await criarProtocolo();
    await enviar(id, "a.txt", "a");
    const { dados } = await admin.get(`/api/processos/${id}?acesso=0`);
    assert.equal((await admin.del(`/api/processos/${id}`)).status, 200);
    assert.equal((await admin.get(`/api/documentos/${dados.documentos[0].id}/arquivo`)).status, 404);
    assert.equal((await admin.del(`/api/processos/${id}`)).status, 404);
  });
});

describe("notificações de prazo", () => {
  const doProtocolo = async (id) => (await admin.get("/api/notificacoes")).dados.itens.find((i) => i.processoId === id);

  it("notifica protocolo em aberto com prazo vencido ou para hoje", async () => {
    const atrasado = await criarProtocolo({ prazo: dia(-3) });
    const hoje = await criarProtocolo({ prazo: dia(0) });
    assert.ok(await doProtocolo(atrasado));
    assert.ok(await doProtocolo(hoje));
  });

  it("não notifica prazo futuro nem protocolo que não está em aberto", async () => {
    const futuro = await criarProtocolo({ prazo: dia(5) });
    const arquivado = await criarProtocolo({ prazo: dia(-3), status: "arquivado" });
    assert.equal(await doProtocolo(futuro), undefined);
    assert.equal(await doProtocolo(arquivado), undefined);
  });

  it("remove a notificação quando o protocolo deixa de estar em aberto", async () => {
    const id = await criarProtocolo({ prazo: dia(-1) });
    assert.ok(await doProtocolo(id));
    await admin.post(`/api/processos/${id}/status`, { status: "deferido" });
    assert.equal(await doProtocolo(id), undefined);
  });

  it("marca uma notificação como lida e atualiza o contador", async () => {
    const id = await criarProtocolo({ prazo: dia(-1) });
    const antes = (await admin.get("/api/notificacoes")).dados;
    const n = antes.itens.find((i) => i.processoId === id);
    assert.equal(n.lida, false);
    await admin.post(`/api/notificacoes/${n.id}/lida`);
    const depois = (await admin.get("/api/notificacoes")).dados;
    assert.equal(depois.itens.find((i) => i.id === n.id).lida, true);
    assert.equal(depois.naoLidas, antes.naoLidas - 1);
  });

  it("marca todas como lidas", async () => {
    await criarProtocolo({ prazo: dia(-2) });
    await admin.post("/api/notificacoes/lidas");
    assert.equal((await admin.get("/api/notificacoes")).dados.naoLidas, 0);
  });

  it("gera nova notificação quando o prazo muda para outra data vencida", async () => {
    const id = await criarProtocolo({ prazo: dia(-5) });
    const n1 = await doProtocolo(id);
    await admin.post(`/api/notificacoes/${n1.id}/lida`);
    const p = (await admin.get(`/api/processos/${id}?acesso=0`)).dados;
    await admin.put(`/api/processos/${id}`, { ...p, prazo: dia(-2) });
    const n2 = await doProtocolo(id);
    assert.equal(n2.lida, false);
    assert.equal(n2.prazo, dia(-2));
  });
});
