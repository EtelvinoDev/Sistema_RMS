import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { normalizarPublicacao } from "../../src/dominio/publicacao.js";
import { criarUpload } from "../../src/http/upload.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";

const TOKEN = "token-de-teste-123";
let pasta, servidor, api, filaDoDjen, filaDoClaude, chamadasAoClaude;

const item = (id, extra = {}) => ({ id, data_disponibilizacao: "2026-12-05", texto: `Intime-se. (${id})`, numero_processo: "00008323520184013202", siglaTribunal: "TRF1", tipoComunicacao: "Intimação", ...extra });

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-djen-"));
  filaDoDjen = [];
  filaDoClaude = [];
  chamadasAoClaude = [];
  const config = lerConfiguracao({ INTEGRACAO_TOKEN: TOKEN });
  const banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("segredo", 4) }] });
  const armazenamento = new ArmazenamentoDeArquivos(pasta);
  const djen = { consultarPorOab: async () => filaDoDjen.shift() };
  const claude = { provedor: "gemini", configurado: true, modelo: "modelo-teste", responder: async (argumentos) => (chamadasAoClaude.push(argumentos), filaDoClaude.shift()) };
  const app = criarApp({
    servicos: criarServicos({ banco, armazenamento, config, djen, claude }),
    upload: criarUpload({ armazenamento, limiteBytes: 1024 }),
    config: { ...config, caminhos: { ...config.caminhos, frontend: path.join(pasta, "sem-front") } },
  });
  servidor = await new Promise((ok) => {
    const s = app.listen(0, "127.0.0.1", () => ok(s));
  });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const requisitar = async (metodo, caminho, { corpo, cabecalhos = {} } = {}) => {
    const headers = { ...cabecalhos };
    if (corpo !== undefined) headers["content-type"] = "application/json";
    const r = await fetch(base + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { status: r.status, cabecalhos: r.headers, dados: await r.json().catch(() => ({})) };
  };
  const login = await requisitar("POST", "/api/login", { corpo: { usuario: "admin", senha: "segredo" } });
  const cookie = login.cabecalhos.get("set-cookie").split(";")[0];
  api = { anonimo: requisitar, logado: (m, c, corpo) => requisitar(m, c, { corpo, cabecalhos: { cookie } }), n8n: (m, c, corpo) => requisitar(m, c, { corpo, cabecalhos: { "x-integracao-token": TOKEN } }) };
});

after(() => {
  servidor.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe("API: publicações do DJEN", () => {
  it("exige sessão", async () => {
    for (const caminho of ["/api/advogados", "/api/publicacoes", "/api/agente/status"]) assert.equal((await api.anonimo("GET", caminho)).status, 401, caminho);
    assert.equal((await api.anonimo("POST", "/api/agente/conversar", { corpo: {} })).status, 401);
    assert.equal((await api.anonimo("POST", "/api/agente/confirmar", { corpo: {} })).status, 401);
  });

  it("cadastra o advogado, verifica, lista e revisa as publicações", async () => {
    const criado = await api.logado("POST", "/api/advogados", { nome: "Ana Souza", numeroOab: "12.345", ufOab: "pb" });
    assert.equal(criado.status, 201);
    assert.equal((await api.logado("POST", "/api/advogados", { nome: "Outra", numeroOab: "12345", ufOab: "PB" })).status, 400);
    assert.equal((await api.logado("POST", "/api/advogados", { nome: "", numeroOab: "x", ufOab: "ZZ" })).status, 400);

    filaDoDjen.push({ publicacoes: [normalizarPublicacao(item(1)), normalizarPublicacao(item(2))], ignoradas: 1 });
    const verificacao = await api.logado("POST", "/api/publicacoes/verificar");
    assert.deepEqual([verificacao.status, verificacao.dados.novas, verificacao.dados.ignoradas], [200, 2, 1]);

    const pendentes = (await api.logado("GET", "/api/publicacoes?pendentes=1")).dados;
    assert.equal(pendentes.length, 2);
    assert.equal(pendentes[0].advogadoNome, "Ana Souza");
    assert.equal((await api.logado("POST", `/api/publicacoes/${pendentes[0].id}/revisar`)).status, 200);
    assert.equal((await api.logado("GET", "/api/publicacoes?pendentes=1")).dados.length, 1);
    assert.equal((await api.logado("POST", "/api/publicacoes/revisar-todas")).status, 200);
    assert.equal((await api.logado("GET", "/api/publicacoes?pendentes=1")).dados.length, 0);
    assert.equal((await api.logado("GET", "/api/publicacoes")).dados.length, 2);
    assert.equal((await api.logado("POST", "/api/publicacoes/9999/revisar")).status, 404);
    assert.equal((await api.logado("DELETE", `/api/advogados/${criado.dados.id}`)).status, 200);
  });

  it("verifica um advogado específico", async () => {
    const { dados } = await api.logado("POST", "/api/advogados", { nome: "Bruno", numeroOab: "777", ufOab: "SP" });
    filaDoDjen.push({ publicacoes: [normalizarPublicacao(item(50, { numero_processo: "00000015220184013202" }))], ignoradas: 0 });
    const r = await api.logado("POST", `/api/advogados/${dados.id}/verificar`);
    assert.deepEqual([r.status, r.dados.novas, r.dados.erro], [200, 1, null]);
  });
});

describe("API: rotas do n8n para publicações", () => {
  it("exigem o token, verificam e recebem o resumo da IA", async () => {
    assert.equal((await api.anonimo("POST", "/api/integracoes/djen/verificar")).status, 401);
    assert.equal((await api.logado("POST", "/api/integracoes/djen/verificar")).status, 401);
    await api.logado("POST", "/api/advogados", { nome: "Carla", numeroOab: "555", ufOab: "RN" });
    filaDoDjen.push({ publicacoes: [normalizarPublicacao(item(90, { numero_processo: "00000025220184013202" }))], ignoradas: 0 });
    filaDoDjen.push({ publicacoes: [], ignoradas: 0 });
    filaDoDjen.push({ publicacoes: [], ignoradas: 0 });
    const verificacao = await api.n8n("POST", "/api/integracoes/djen/verificar");
    assert.equal(verificacao.status, 200);

    const pendentes = await api.n8n("GET", "/api/integracoes/publicacoes/sem-resumo?limite=50");
    const alvo = pendentes.dados.find((p) => p.numeroCnj === "00000025220184013202");
    assert.ok(alvo);
    assert.equal((await api.n8n("PUT", `/api/integracoes/publicacoes/${alvo.id}/resumo`, { resumo: "Intimação para manifestação em 15 dias.", classificacao: "intimacao" })).status, 200);
    assert.equal((await api.n8n("PUT", `/api/integracoes/publicacoes/${alvo.id}/resumo`, { resumo: "" })).status, 400);
    assert.equal((await api.n8n("PUT", "/api/integracoes/publicacoes/9999/resumo", { resumo: "x" })).status, 404);
    const depois = (await api.logado("GET", "/api/publicacoes")).dados.find((p) => p.id === alvo.id);
    assert.deepEqual([depois.resumo, depois.classificacao], ["Intimação para manifestação em 15 dias.", "intimacao"]);
  });
});

describe("API: assistente de IA", () => {
  it("informa a disponibilidade", async () => {
    assert.deepEqual((await api.logado("GET", "/api/agente/status")).dados, { disponivel: true, modelo: "modelo-teste", provedor: "gemini" });
  });

  it("conversa, propõe uma tarefa e só grava quando a pessoa confirma", async () => {
    filaDoClaude.push(
      { conteudo: [{ type: "tool_use", id: "p1", name: "propor_criar_tarefa", input: { titulo: "Ligar para o cliente", prazo: "2026-12-20" } }] },
      { conteudo: [{ type: "text", text: "Preparei a tarefa. Confirme na tela." }] }
    );
    const antes = (await api.logado("GET", "/api/tarefas")).dados.length;
    const r = await api.logado("POST", "/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Crie uma tarefa para ligar para o cliente" }], pagina: "/tarefas" });
    assert.equal(r.status, 200);
    assert.equal(r.dados.resposta, "Preparei a tarefa. Confirme na tela.");
    assert.equal(r.dados.propostas.length, 1);
    assert.match(chamadasAoClaude.at(-1).sistema, /Quadro de tarefas/);
    assert.equal((await api.logado("GET", "/api/tarefas")).dados.length, antes);

    const confirmada = await api.logado("POST", "/api/agente/confirmar", { tipo: r.dados.propostas[0].tipo, dados: r.dados.propostas[0].dados });
    assert.equal(confirmada.status, 201);
    const tarefas = (await api.logado("GET", "/api/tarefas")).dados;
    assert.equal(tarefas.length, antes + 1);
    assert.equal(tarefas.find((t) => t.id === confirmada.dados.id).comentarios[0].texto, "Criada com o assistente de IA.");
  });

  it("recusa conversa inválida e confirmação inválida", async () => {
    assert.equal((await api.logado("POST", "/api/agente/conversar", { mensagens: [] })).status, 400);
    assert.equal((await api.logado("POST", "/api/agente/conversar", {})).status, 400);
    assert.equal((await api.logado("POST", "/api/agente/confirmar", { tipo: "criar_tarefa", dados: { titulo: "Sem prazo" } })).status, 400);
    assert.equal((await api.logado("POST", "/api/agente/confirmar", { tipo: "apagar", dados: {} })).status, 400);
  });
});
