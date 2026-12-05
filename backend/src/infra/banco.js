import mysql from "mysql2/promise";
import { criarRepositorios } from "../repositorios/index.js";

/**
 * Fachada do banco. Expõe:
 *  - `repos`: repositórios sobre o pool (operações isoladas);
 *  - `transacao(trabalho)`: Unit of Work — recebe repositórios ligados a uma única
 *    conexão e faz commit se o trabalho terminar, rollback se lançar erro.
 */
export const criarBanco = (configBanco) => {
  const pool = mysql.createPool({
    host: configBanco.host,
    port: configBanco.porta,
    user: configBanco.usuario,
    password: configBanco.senha,
    database: configBanco.nome,
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: ["DATE"],
  });

  const transacao = async (trabalho) => {
    const conexao = await pool.getConnection();
    try {
      await conexao.beginTransaction();
      const resultado = await trabalho(criarRepositorios(conexao));
      await conexao.commit();
      return resultado;
    } catch (erro) {
      await conexao.rollback().catch(() => {});
      throw erro;
    } finally {
      conexao.release();
    }
  };

  return Object.freeze({
    repos: criarRepositorios(pool),
    transacao,
    executar: (sql, parametros) => pool.query(sql, parametros),
    desligarServidor: () => pool.query("SHUTDOWN").catch(() => {}),
    encerrar: () => pool.end().catch(() => {}),
  });
};
