import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { extensaoSegura } from "../dominio/documento.js";

/** Guarda os documentos anexados em disco, sempre dentro de uma única pasta. */
export class ArmazenamentoDeArquivos {
  #pasta;

  constructor(pasta) {
    this.#pasta = pasta;
    fs.mkdirSync(pasta, { recursive: true });
  }

  get pasta() {
    return this.#pasta;
  }

  /** Nome aleatório no disco: evita colisões e impede que o nome enviado escolha o destino. */
  gerarNome(nomeOriginal) {
    return crypto.randomUUID() + extensaoSegura(nomeOriginal);
  }

  /** `path.basename` bloqueia qualquer tentativa de sair da pasta (path traversal). */
  caminhoDe(nome) {
    return path.join(this.#pasta, path.basename(nome));
  }

  async apagar(nome) {
    await fs.promises.unlink(this.caminhoDe(nome)).catch(() => {});
  }
}
