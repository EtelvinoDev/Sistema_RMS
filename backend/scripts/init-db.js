import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { lerConfiguracao } from "../src/config/ambiente.js";
import { aplicarEsquema } from "../src/infra/esquema.js";
import { aplicarMigracoes } from "../src/infra/migracoes.js";

const config = lerConfiguracao();
const { ADMIN_USUARIO, ADMIN_SENHA } = process.env;
const nomeDoBanco = config.banco.nome;
if (!/^\w+$/.test(nomeDoBanco)) throw new Error("DB_NAME inválido.");

const conexao = await mysql.createConnection({
  host: config.banco.host,
  port: config.banco.porta,
  user: config.banco.usuario,
  password: config.banco.senha,
});

try {
  await conexao.query(`CREATE DATABASE IF NOT EXISTS \`${nomeDoBanco}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conexao.query(`USE \`${nomeDoBanco}\``);
  await aplicarEsquema((sql) => conexao.query(sql), config.caminhos.esquema);
  await aplicarMigracoes((sql) => conexao.query(sql));
  console.log(`Banco "${nomeDoBanco}" e tabelas prontos.`);

  const [[{ total }]] = await conexao.query("SELECT COUNT(*) AS total FROM usuarios");
  if (total > 0) {
    console.log("Usuário administrador já existe; nada a criar.");
  } else if (ADMIN_USUARIO && ADMIN_SENHA) {
    await conexao.query("INSERT INTO usuarios (login, senha_hash, papel, ativo, criado_em) VALUES (?, ?, 'administrador', 1, NOW(3))", [ADMIN_USUARIO, await bcrypt.hash(ADMIN_SENHA, 10)]);
    console.log(`Administrador "${ADMIN_USUARIO}" criado.`);
  } else {
    console.log("Defina ADMIN_USUARIO e ADMIN_SENHA no .env e rode de novo para criar o administrador.");
  }
} finally {
  await conexao.end();
}
