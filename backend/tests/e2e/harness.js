import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";

const RAIZ_DO_BACKEND = fileURLToPath(new URL("../../", import.meta.url));
const DIA_EM_MS = 86_400_000;
const doisDigitos = (n) => String(n).padStart(2, "0");

export const dia = (deslocamento = 0) => {
  const d = new Date(Date.now() + deslocamento * DIA_EM_MS);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
};

let contador = 0;
export const numeroUnico = (prefixo = "E2E") => `${prefixo}-${Date.now()}-${++contador}`;

export const credenciais = () => ({ usuario: process.env.ADMIN_USUARIO, senha: process.env.ADMIN_SENHA });

const esperarPorta = (porta, limiteMs = 15_000) =>
  new Promise((ok, falha) => {
    const fim = Date.now() + limiteMs;
    const tentar = () => {
      const socket = net.connect(porta, "127.0.0.1");
      socket.on("connect", () => (socket.destroy(), ok()));
      socket.on("error", () => {
        socket.destroy();
        Date.now() > fim ? falha(new Error("Servidor não subiu.")) : setTimeout(tentar, 150);
      });
    };
    tentar();
  });

export const criarCliente = (base) => {
  let cookie = "";
  const pedir = async (metodo, caminho, corpo) => {
    const opcoes = { method: metodo, headers: {} };
    if (cookie) opcoes.headers.cookie = cookie;
    if (corpo instanceof FormData) opcoes.body = corpo;
    else if (corpo !== undefined) {
      opcoes.headers["content-type"] = "application/json";
      opcoes.body = JSON.stringify(corpo);
    }
    const resposta = await fetch(base + caminho, opcoes);
    const setCookie = resposta.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const tipo = resposta.headers.get("content-type") || "";
    const dados = tipo.includes("json") ? await resposta.json() : await resposta.text();
    return { status: resposta.status, dados, cabecalhos: resposta.headers };
  };
  return {
    cookie: () => cookie,
    get: (caminho) => pedir("GET", caminho),
    post: (caminho, corpo) => pedir("POST", caminho, corpo),
    put: (caminho, corpo) => pedir("PUT", caminho, corpo),
    del: (caminho) => pedir("DELETE", caminho),
  };
};

export const iniciarAmbiente = async (porta, ambienteExtra = {}) => {
  const base = `http://127.0.0.1:${porta}`;
  const processo = spawn(process.execPath, ["src/server.js"], { cwd: RAIZ_DO_BACKEND, env: { ...process.env, PORT: String(porta), ...ambienteExtra }, stdio: "ignore" });
  await esperarPorta(porta);
  const admin = criarCliente(base);
  const login = await admin.post("/api/login", credenciais());
  assert.equal(login.status, 200, "login do administrador de teste falhou");
  return { base, admin, novoCliente: () => criarCliente(base), encerrar: () => processo.kill("SIGTERM") };
};
