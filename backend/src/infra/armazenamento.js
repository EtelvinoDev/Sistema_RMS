import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { extensaoSegura } from "../dominio/documento.js";

export class ArmazenamentoDeArquivos {
  #pasta;

  constructor(pasta) {
    this.#pasta = pasta;
    fs.mkdirSync(pasta, { recursive: true });
  }

  get pasta() {
    return this.#pasta;
  }

  gerarNome(nomeOriginal) {
    return crypto.randomUUID() + extensaoSegura(nomeOriginal);
  }

  caminhoDe(nome) {
    return path.join(this.#pasta, path.basename(nome));
  }

  async salvar(conteudo, nomeOriginal) {
    const nome = this.gerarNome(nomeOriginal);
    await fs.promises.writeFile(this.caminhoDe(nome), conteudo);
    return nome;
  }

  async apagar(nome) {
    await fs.promises.unlink(this.caminhoDe(nome)).catch(() => {});
  }
}
