import crypto from "node:crypto";
import fs from "node:fs";
import mysql from "mysql2/promise";
import { lerConfiguracao } from "../src/config/ambiente.js";

const USUARIO_DA_APLICACAO = "rms_app";
const PRIVILEGIOS = "SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES";
const aplicar = process.argv.includes("--aplicar");
const comShutdown = process.argv.includes("--mysql-embutido");

const config = lerConfiguracao(process.env);
const nome = config.banco.nome;
const senha = crypto.randomBytes(24).toString("base64url");

const conexao = await mysql.createConnection({ host: config.banco.host, port: config.banco.porta, user: config.banco.usuario, password: config.banco.senha ?? "" });
try {
  for (const host of ["127.0.0.1", "localhost"]) {
    await conexao.query(`CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?`, [USUARIO_DA_APLICACAO, host, senha]);
    await conexao.query(`ALTER USER ?@? IDENTIFIED BY ?`, [USUARIO_DA_APLICACAO, host, senha]);
    await conexao.query(`GRANT ${PRIVILEGIOS} ON \`${nome}\`.* TO ?@?`, [USUARIO_DA_APLICACAO, host]);
    if (comShutdown) await conexao.query("GRANT SHUTDOWN ON *.* TO ?@?", [USUARIO_DA_APLICACAO, host]);
  }
  await conexao.query("FLUSH PRIVILEGES");
} finally {
  await conexao.end();
}

if (aplicar) {
  const caminho = ".env";
  const atual = fs.readFileSync(caminho, "utf8");
  fs.writeFileSync(`${caminho}.backup-${Date.now()}`, atual, { mode: 0o600 });
  const definir = (texto, chave, valor) => (new RegExp(`^${chave}=.*$`, "m").test(texto) ? texto.replace(new RegExp(`^${chave}=.*$`, "m"), `${chave}=${valor}`) : `${texto.trimEnd()}\n${chave}=${valor}\n`);
  fs.writeFileSync(caminho, definir(definir(atual, "DB_USER", USUARIO_DA_APLICACAO), "DB_PASSWORD", senha), { mode: 0o600 });
  console.log(`Pronto: o .env agora usa o usuário ${USUARIO_DA_APLICACAO} (cópia do .env antigo salva como .env.backup-*; apague-a depois de conferir).`);
} else {
  console.log(`Usuário ${USUARIO_DA_APLICACAO} criado com privilégios mínimos. Coloque no .env:\nDB_USER=${USUARIO_DA_APLICACAO}\nDB_PASSWORD=${senha}`);
}
