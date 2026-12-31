import { spawn } from "node:child_process";
import net from "node:net";

const esperarPorta = (porta, limiteMs) =>
  new Promise((ok, falha) => {
    const fim = Date.now() + limiteMs;
    const tentar = () => {
      const socket = net.connect(porta, "127.0.0.1");
      socket.on("connect", () => {
        socket.destroy();
        ok();
      });
      socket.on("error", () => {
        socket.destroy();
        if (Date.now() > fim) falha(new Error("O MySQL não respondeu a tempo."));
        else setTimeout(tentar, 500);
      });
    };
    tentar();
  });

const ARGUMENTOS_DO_MYSQL = Object.freeze([
  "--bind-address=127.0.0.1",
  "--mysqlx=OFF",
  "--skip-name-resolve",
  "--local-infile=OFF",
  "--skip-symbolic-links",
  "--secure-file-priv=NULL",
  "--skip-log-bin",
  "--performance-schema=OFF",
  "--innodb-buffer-pool-size=64M",
  "--innodb-log-buffer-size=8M",
  "--key-buffer-size=8M",
  "--max-connections=40",
  "--table-open-cache=256",
  "--tmp-table-size=16M",
  "--max-heap-table-size=16M",
]);

export class MysqlEmbutido {
  #opcoes;
  #filho = null;

  constructor(opcoes) {
    this.#opcoes = opcoes;
  }

  async iniciar(limiteMs = 90_000) {
    const { exe, base, dados, porta, log } = this.#opcoes;
    this.#filho = spawn(
      exe,
      [`--basedir=${base}`, `--datadir=${dados}`, `--port=${porta}`, `--log-error=${log}`, ...ARGUMENTOS_DO_MYSQL],
      { windowsHide: true, stdio: "ignore" }
    );
    this.#filho.on("error", (e) => console.error("Falha ao iniciar o MySQL:", e.message));
    await esperarPorta(porta, limiteMs);
  }

  async parar(solicitarDesligamento, limiteMs = 20_000) {
    if (!this.#filho) return;
    await solicitarDesligamento();
    if (this.#filho.exitCode === null) {
      await Promise.race([new Promise((ok) => this.#filho.once("exit", ok)), new Promise((ok) => setTimeout(ok, limiteMs))]);
    }
  }
}
