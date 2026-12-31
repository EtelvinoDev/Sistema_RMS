import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { criarUpload } from "../../src/http/upload.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let servidor, base, pasta;
const registrosDeErro = [];

const requisitar = async (metodo, caminho, { corpo, cookie, bruto } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (corpo !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(base + caminho, { method: metodo, headers, body: bruto ?? (corpo === undefined ? undefined : JSON.stringify(corpo)) });
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, cabecalhos: r.headers, dados: tipo.includes("json") ? await r.json() : await r.text() };
};

const entrar = async () => {
  const r = await requisitar("POST", "/api/login", { corpo: { usuario: "admin", senha: "segredo" } });
  return r.cabecalhos.get("set-cookie").split(";")[0];
};

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-api-"));
  const config = lerConfiguracao({});
  const banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("segredo", 4) }] });
  const armazenamento = new ArmazenamentoDeArquivos(pasta);
  const app = criarApp({
    servicos: criarServicos({ banco, armazenamento, config }),
    upload: criarUpload({ armazenamento, limiteBytes: 1024 }),
    config: { ...config, caminhos: { ...config.caminhos, frontend: path.join(pasta, "sem-front") } },
    registrarErro: (e) => registrosDeErro.push(e),
  });
  await new Promise((ok) => (servidor = app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe("API: acesso e cabeçalhos", () => {
  it("exige sessão nas rotas protegidas", async () => {
    for (const [m, c] of [["GET", "/api/processos"], ["GET", "/api/notificacoes"], ["DELETE", "/api/documentos/1"], ["POST", "/api/processos"]]) {
      assert.equal((await requisitar(m, c)).status, 401, `${m} ${c}`);
    }
  });

  it("não aceita token inventado", async () => {
    assert.equal((await requisitar("GET", "/api/processos", { cookie: "rms_sessao=" + "0".repeat(64) })).status, 401);
  });

  it("envia cabeçalhos de segurança e não revela o Express", async () => {
    const r = await requisitar("GET", "/api/processos");
    assert.equal(r.cabecalhos.get("x-content-type-options"), "nosniff");
    assert.equal(r.cabecalhos.get("x-frame-options"), "DENY");
    assert.equal(r.cabecalhos.get("x-powered-by"), null);
  });

  it("limpa o cookie no logout", async () => {
    const r = await requisitar("POST", "/api/logout");
    assert.match(r.cabecalhos.get("set-cookie"), /Max-Age=0/);
  });

  it("bloqueia login após falhas repetidas (429)", async () => {
    let ultimo;
    for (let i = 0; i < 12; i++) ultimo = await requisitar("POST", "/api/login", { corpo: { usuario: "alvo", senha: "x" } });
    assert.equal(ultimo.status, 429);
  });
});

describe("API: robustez das entradas", () => {
  it("responde 400 para identificador que não é número", async () => {
    const cookie = await entrar();
    for (const c of ["/api/processos/abc", "/api/processos/1.5", "/api/processos/-1", "/api/documentos/x/arquivo"]) {
      const r = await requisitar("GET", c, { cookie });
      assert.equal(r.status, 400, c);
      assert.equal(r.dados.erro, "Identificador inválido.");
    }
  });

  it("responde 400 para JSON malformado e 404 para rota desconhecida", async () => {
    const cookie = await entrar();
    assert.equal((await requisitar("POST", "/api/processos", { cookie, bruto: "{quebrado", corpo: {} })).status, 400);
    assert.equal((await requisitar("GET", "/api/xyz", { cookie })).status, 404);
  });

  it("não vaza detalhes em erros internos (500)", async () => {
    const cookie = await entrar();
    const r = await requisitar("POST", "/api/processos", { cookie, corpo: [] });
    assert.equal(r.status, 400);
    assert.equal(registrosDeErro.length, 0);
  });

  it("cria protocolo completo pela API e o lista", async () => {
    const cookie = await entrar();
    const criado = await requisitar("POST", "/api/processos", { cookie, corpo: { numero: "9/2026", titulo: "T", status: "em aberto", prazo: "2026-12-31", responsaveis: ["Ana"] } });
    assert.equal(criado.status, 201);
    const lista = await requisitar("GET", "/api/processos", { cookie });
    assert.equal(lista.dados.length, 1);
    assert.deepEqual(lista.dados[0].responsaveis, ["Ana"]);
  });
});

describe("API: documentos", () => {
  const enviar = (cookie, id, conteudo) => {
    const f = new FormData();
    f.append("arquivo", new Blob([conteudo]), "a.txt");
    return fetch(`${base}/api/processos/${id}/documentos`, { method: "POST", headers: { cookie }, body: f });
  };

  it("rejeita arquivo acima do limite com 413 e sem deixar sobra no disco", async () => {
    const cookie = await entrar();
    const antes = fs.readdirSync(pasta).length;
    const r = await enviar(cookie, 1, "x".repeat(4096));
    assert.equal(r.status, 413);
    assert.equal(fs.readdirSync(pasta).length, antes);
  });

  it("não deixa arquivo órfão ao anexar em protocolo inexistente", async () => {
    const cookie = await entrar();
    const antes = fs.readdirSync(pasta).length;
    assert.equal((await enviar(cookie, 999, "ok")).status, 404);
    assert.equal(fs.readdirSync(pasta).length, antes);
  });

  it("anexa e serve o arquivo com cabeçalhos seguros", async () => {
    const cookie = await entrar();
    const lista = await requisitar("GET", "/api/processos", { cookie });
    const id = lista.dados[0].id;
    assert.equal((await enviar(cookie, id, "conteudo")).status, 201);
    const detalhe = await requisitar("GET", `/api/processos/${id}`, { cookie });
    const arquivo = await requisitar("GET", `/api/documentos/${detalhe.dados.documentos[0].id}/arquivo`, { cookie });
    assert.equal(arquivo.dados, "conteudo");
    assert.equal(arquivo.cabecalhos.get("x-content-type-options"), "nosniff");
  });

  it("responde 404 (e não 500) quando o arquivo sumiu do disco", async () => {
    const cookie = await entrar();
    const id = (await requisitar("GET", "/api/processos", { cookie })).dados[0].id;
    const detalhe = (await requisitar("GET", `/api/processos/${id}`, { cookie })).dados;
    for (const f of fs.readdirSync(pasta)) fs.rmSync(path.join(pasta, f));
    const r = await requisitar("GET", `/api/documentos/${detalhe.documentos[0].id}/arquivo`, { cookie });
    assert.equal(r.status, 404);
  });
});

describe("API: tarefas", () => {
  const tarefa = (extra = {}) => ({ titulo: "Redigir recurso", prazo: "2026-12-20", responsaveis: ["Ana"], ...extra });

  it("exige sessão", async () => {
    for (const [m, c] of [["GET", "/api/tarefas"], ["POST", "/api/tarefas"], ["POST", "/api/tarefas/1/mover"], ["POST", "/api/tarefas/1/comentarios"], ["DELETE", "/api/tarefas/1/comentarios/1"], ["DELETE", "/api/tarefas/1"], ["GET", "/api/responsaveis"], ["POST", "/api/notificacoes/tarefas/1/lida"]]) {
      assert.equal((await requisitar(m, c)).status, 401, `${m} ${c}`);
    }
  });

  it("cria, lista, edita, move e exclui", async () => {
    const cookie = await entrar();
    const criada = await requisitar("POST", "/api/tarefas", { cookie, corpo: tarefa() });
    assert.equal(criada.status, 201);
    const { id } = criada.dados;

    const lista = await requisitar("GET", "/api/tarefas", { cookie });
    assert.equal(lista.dados.find((t) => t.id === id).status, "a fazer");

    assert.equal((await requisitar("PUT", `/api/tarefas/${id}`, { cookie, corpo: tarefa({ titulo: "Outro" }) })).status, 200);
    assert.equal((await requisitar("POST", `/api/tarefas/${id}/mover`, { cookie, corpo: { status: "em andamento", posicao: 0 } })).status, 200);
    const depois = (await requisitar("GET", "/api/tarefas", { cookie })).dados.find((t) => t.id === id);
    assert.deepEqual([depois.titulo, depois.status], ["Outro", "em andamento"]);

    assert.equal((await requisitar("DELETE", `/api/tarefas/${id}`, { cookie })).status, 200);
    assert.equal((await requisitar("DELETE", `/api/tarefas/${id}`, { cookie })).status, 404);
  });

  it("guarda etapas e comentários e permite comentar e apagar pela API", async () => {
    const cookie = await entrar();
    const criada = await requisitar("POST", "/api/tarefas", { cookie, corpo: tarefa({ etapas: [{ texto: "Reunir provas" }], comentarios: ["Primeira nota"] }) });
    assert.equal(criada.status, 201);
    const { id } = criada.dados;

    const comentario = await requisitar("POST", `/api/tarefas/${id}/comentarios`, { cookie, corpo: { texto: "Segunda nota" } });
    assert.equal(comentario.status, 201);
    assert.equal(comentario.dados.texto, "Segunda nota");

    const tarefaListada = (await requisitar("GET", "/api/tarefas", { cookie })).dados.find((t) => t.id === id);
    assert.deepEqual(tarefaListada.etapas.map((e) => e.texto), ["Reunir provas"]);
    assert.deepEqual(tarefaListada.comentarios.map((c) => c.texto), ["Primeira nota", "Segunda nota"]);

    assert.equal((await requisitar("POST", `/api/tarefas/${id}/comentarios`, { cookie, corpo: { texto: " " } })).status, 400);
    assert.equal((await requisitar("DELETE", `/api/tarefas/${id}/comentarios/${comentario.dados.id}`, { cookie })).status, 200);
    assert.equal((await requisitar("DELETE", `/api/tarefas/${id}/comentarios/${comentario.dados.id}`, { cookie })).status, 404);
    assert.equal((await requisitar("DELETE", `/api/tarefas/${id}/comentarios/abc`, { cookie })).status, 400);
  });

  it("devolve a lista de erros ao criar tarefa inválida", async () => {
    const cookie = await entrar();
    const r = await requisitar("POST", "/api/tarefas", { cookie, corpo: {} });
    assert.equal(r.status, 400);
    assert.equal(r.dados.erros.length, 2);
  });

  it("rejeita movimentação inválida e identificador inválido", async () => {
    const cookie = await entrar();
    const { id } = (await requisitar("POST", "/api/tarefas", { cookie, corpo: tarefa() })).dados;
    assert.equal((await requisitar("POST", `/api/tarefas/${id}/mover`, { cookie, corpo: { status: "feito" } })).status, 400);
    assert.equal((await requisitar("POST", `/api/tarefas/${id}/mover`, { cookie })).status, 400);
    assert.equal((await requisitar("POST", "/api/tarefas/abc/mover", { cookie, corpo: { status: "a fazer" } })).status, 400);
  });

  it("lista os funcionários (etiquetas) conhecidos", async () => {
    const cookie = await entrar();
    await requisitar("POST", "/api/tarefas", { cookie, corpo: tarefa({ responsaveis: ["Zuleica"] }) });
    assert.ok((await requisitar("GET", "/api/responsaveis", { cookie })).dados.includes("Zuleica"));
  });

  it("notifica tarefa vencida e permite marcar como lida pela rota própria", async () => {
    const cookie = await entrar();
    const { id } = (await requisitar("POST", "/api/tarefas", { cookie, corpo: tarefa({ titulo: "Vencida", prazo: "2020-01-01" }) })).dados;
    const antes = (await requisitar("GET", "/api/notificacoes", { cookie })).dados;
    const item = antes.itens.find((i) => i.tipo === "tarefa" && i.tarefaId === id);
    assert.equal(item.titulo, "Vencida");
    assert.equal((await requisitar("POST", `/api/notificacoes/tarefas/${item.id}/lida`, { cookie })).status, 200);
    const depois = (await requisitar("GET", "/api/notificacoes", { cookie })).dados;
    assert.equal(depois.itens.find((i) => i.tipo === "tarefa" && i.tarefaId === id).lida, true);
  });
});

describe("API: financeiro", () => {
  const despesa = (extra = {}) => ({ descricao: "Perícia técnica", categoria: "Perícia", valor: 1500.5, data: "2026-12-02", ...extra });
  const novoProtocolo = async (cookie, numero) => (await requisitar("POST", "/api/processos", { cookie, corpo: { numero, titulo: "Ação", status: "em aberto", prazo: "2026-12-31", responsaveis: [] } })).dados.id;

  it("exige sessão em todas as rotas financeiras", async () => {
    for (const [m, c] of [["GET", "/api/financeiro/resumo"], ["GET", "/api/financeiro/categorias"], ["GET", "/api/financeiro/relatorio.pdf"], ["GET", "/api/processos/1/financeiro"], ["PUT", "/api/processos/1/financeiro"], ["POST", "/api/processos/1/despesas"], ["PUT", "/api/despesas/1"], ["DELETE", "/api/despesas/1"]]) {
      assert.equal((await requisitar(m, c)).status, 401, `${m} ${c}`);
    }
  });

  it("lista as categorias de despesa", async () => {
    const r = await requisitar("GET", "/api/financeiro/categorias", { cookie: await entrar() });
    assert.ok(r.dados.includes("Custas judiciais") && r.dados.includes("Perícia"));
  });

  it("define o valor contratado, lança despesas e consulta o detalhe e o resumo", async () => {
    const cookie = await entrar();
    const id = await novoProtocolo(cookie, "FIN-1");
    assert.equal((await requisitar("PUT", `/api/processos/${id}/financeiro`, { cookie, corpo: { valorContratado: 10000 } })).status, 200);
    const criada = await requisitar("POST", `/api/processos/${id}/despesas`, { cookie, corpo: despesa() });
    assert.equal(criada.status, 201);
    const detalhe = (await requisitar("GET", `/api/processos/${id}/financeiro`, { cookie })).dados;
    assert.deepEqual([detalhe.valorContratado, detalhe.resumo.despesas, detalhe.resumo.saldo], [10000, 1500.5, 8499.5]);
    const resumo = (await requisitar("GET", "/api/financeiro/resumo?de=2026-12-01&ate=2026-12-31", { cookie })).dados;
    assert.equal(resumo.porProcesso.find((p) => p.processoId === id).despesas, 1500.5);
    assert.deepEqual(resumo.periodo, { de: "2026-12-01", ate: "2026-12-31" });
  });

  it("edita e exclui despesa", async () => {
    const cookie = await entrar();
    const id = await novoProtocolo(cookie, "FIN-2");
    const { dados } = await requisitar("POST", `/api/processos/${id}/despesas`, { cookie, corpo: despesa() });
    assert.equal((await requisitar("PUT", `/api/despesas/${dados.id}`, { cookie, corpo: despesa({ situacao: "paga" }) })).status, 200);
    assert.equal((await requisitar("GET", `/api/processos/${id}/financeiro`, { cookie })).dados.despesas[0].situacao, "paga");
    assert.equal((await requisitar("DELETE", `/api/despesas/${dados.id}`, { cookie })).status, 200);
    assert.equal((await requisitar("DELETE", `/api/despesas/${dados.id}`, { cookie })).status, 404);
  });

  it("valida entradas: despesa inválida, valor contratado inválido, período inválido e ids", async () => {
    const cookie = await entrar();
    const id = await novoProtocolo(cookie, "FIN-3");
    const ruim = await requisitar("POST", `/api/processos/${id}/despesas`, { cookie, corpo: {} });
    assert.equal(ruim.status, 400);
    assert.equal(ruim.dados.erros.length, 4);
    assert.equal((await requisitar("PUT", `/api/processos/${id}/financeiro`, { cookie, corpo: { valorContratado: -5 } })).status, 400);
    assert.equal((await requisitar("PUT", `/api/processos/${id}/financeiro`, { cookie })).status, 400);
    assert.equal((await requisitar("GET", "/api/financeiro/resumo?de=2026-12-31&ate=2026-12-01", { cookie })).status, 400);
    assert.equal((await requisitar("GET", "/api/financeiro/relatorio.pdf?de=abc", { cookie })).status, 400);
    assert.equal((await requisitar("GET", "/api/processos/abc/financeiro", { cookie })).status, 400);
    assert.equal((await requisitar("GET", "/api/processos/99999/financeiro", { cookie })).status, 404);
    assert.equal((await requisitar("POST", "/api/processos/99999/despesas", { cookie, corpo: despesa() })).status, 404);
  });

  it("baixa o relatório em PDF como anexo", async () => {
    const cookie = await entrar();
    const resposta = await fetch(`${base}/api/financeiro/relatorio.pdf?de=2026-12-01`, { headers: { cookie } });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get("content-type"), "application/pdf");
    assert.match(resposta.headers.get("content-disposition"), /^attachment; filename="relatorio-financeiro-\d{4}-\d{2}-\d{2}\.pdf"$/);
    const corpo = Buffer.from(await resposta.arrayBuffer());
    assert.equal(corpo.subarray(0, 5).toString(), "%PDF-");
  });
});
