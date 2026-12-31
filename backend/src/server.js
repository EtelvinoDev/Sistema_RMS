import fs from "node:fs";
import { criarApp } from "./app.js";
import { lerConfiguracao } from "./config/ambiente.js";
import { exigirConfiguracaoSegura } from "./config/seguranca.js";
import { ArmazenamentoDeArquivos } from "./infra/armazenamento.js";
import { criarBanco } from "./infra/banco.js";
import { aplicarEsquema } from "./infra/esquema.js";
import { aplicarMigracoes, migrarIndices } from "./infra/migracoes.js";
import { MysqlEmbutido } from "./infra/mysql-embutido.js";
import { criarUpload } from "./http/upload.js";
import { criarServicos } from "./servicos/index.js";

const config = lerConfiguracao();
exigirConfiguracaoSegura(config, process.env);
const banco = criarBanco(config.banco);
const armazenamento = new ArmazenamentoDeArquivos(config.caminhos.documentos);
const mysqlEmbutido = config.mysqlEmbutido ? new MysqlEmbutido(config.mysqlEmbutido) : null;

const prepararBanco = async () => {
  if (mysqlEmbutido) await mysqlEmbutido.iniciar();
  await aplicarEsquema(banco.executar, config.caminhos.esquema)
    .then(() => aplicarMigracoes(banco.executar))
    .then(() => migrarIndices(banco.executar))
    .catch((e) => console.warn("Não foi possível verificar o esquema do banco:", e.message));
};
const bancoPronto = prepararBanco();
bancoPronto.catch((e) => console.error(e.message));

const servicos = criarServicos({ banco, armazenamento, config });

const app = criarApp({
  servicos,
  upload: criarUpload({ armazenamento, limiteBytes: config.tamanhoMaximoUploadBytes }),
  config,
  bancoPronto,
});

let encerrando = false;
const encerrar = async () => {
  if (encerrando) return;
  encerrando = true;
  await mysqlEmbutido?.parar(banco.desligarServidor);
  fs.rmSync(config.caminhos.pid, { force: true });
  process.exit(0);
};

const servidor = app.listen(config.porta, config.seguranca.endereco);

const UMA_HORA = 60 * 60 * 1000;
const rodarAlertas = () => bancoPronto.then(() => servicos.alertas.executar()).catch((e) => console.warn("Alertas de prazo:", e.message));
setTimeout(rodarAlertas, 60 * 1000).unref();
setInterval(rodarAlertas, UMA_HORA).unref();

const UM_DIA = 24 * UMA_HORA;
const limparWhatsapp = () => bancoPronto.then(() => servicos.whatsapp.limparAntigas()).catch((e) => console.warn("Limpeza do WhatsApp:", e.message));
setTimeout(limparWhatsapp, 5 * 60 * 1000).unref();
setInterval(limparWhatsapp, UM_DIA).unref();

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

if (config.arquivoParar) {
  fs.rmSync(config.arquivoParar, { force: true });
  setInterval(() => {
    if (!fs.existsSync(config.arquivoParar)) return;
    fs.rmSync(config.arquivoParar, { force: true });
    encerrar();
  }, 2000);
}
