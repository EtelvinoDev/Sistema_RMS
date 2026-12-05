import fs from "node:fs";
import { criarApp } from "./app.js";
import { lerConfiguracao } from "./config/ambiente.js";
import { ArmazenamentoDeArquivos } from "./infra/armazenamento.js";
import { criarBanco } from "./infra/banco.js";
import { aplicarEsquema } from "./infra/esquema.js";
import { MysqlEmbutido } from "./infra/mysql-embutido.js";
import { criarUpload } from "./http/upload.js";
import { criarServicos } from "./servicos/index.js";

// ── Raiz de composição: cria e conecta todas as peças ────────────────────────
const config = lerConfiguracao();
const banco = criarBanco(config.banco);
const armazenamento = new ArmazenamentoDeArquivos(config.caminhos.documentos);
const mysqlEmbutido = config.mysqlEmbutido ? new MysqlEmbutido(config.mysqlEmbutido) : null;

const prepararBanco = async () => {
  if (mysqlEmbutido) await mysqlEmbutido.iniciar();
  await aplicarEsquema(banco.executar, config.caminhos.esquema).catch((e) => console.warn("Não foi possível verificar o esquema do banco:", e.message));
};
const bancoPronto = prepararBanco();
bancoPronto.catch((e) => console.error(e.message));

const app = criarApp({
  servicos: criarServicos({ banco, armazenamento, config }),
  upload: criarUpload({ armazenamento, limiteBytes: config.tamanhoMaximoUploadBytes }),
  config,
  bancoPronto,
});

// ── Ciclo de vida do processo ────────────────────────────────────────────────
let encerrando = false;
const encerrar = async () => {
  if (encerrando) return;
  encerrando = true;
  await mysqlEmbutido?.parar(banco.desligarServidor);
  fs.rmSync(config.caminhos.pid, { force: true });
  process.exit(0);
};

const servidor = app.listen(config.porta, "127.0.0.1");

servidor.on("error", (erro) => {
  if (erro.code === "EADDRINUSE") {
    console.log("O Sistema RMS já está em execução.");
    process.exit(0);
  }
  throw erro;
});

servidor.on("listening", () => {
  fs.writeFileSync(config.caminhos.pid, String(process.pid));
  console.log(`Servidor RMS em http://localhost:${config.porta}`);
});

for (const sinal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sinal, encerrar);

// O executável "Encerrar Sistema RMS" sinaliza a parada criando este arquivo.
if (config.arquivoParar) {
  fs.rmSync(config.arquivoParar, { force: true });
  setInterval(() => {
    if (!fs.existsSync(config.arquivoParar)) return;
    fs.rmSync(config.arquivoParar, { force: true });
    encerrar();
  }, 2000);
}
