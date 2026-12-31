import crypto from "node:crypto";

export class RepositorioDeSessoes {
  #sessoes = new Map();
  #duracaoMs;
  #relogio;

  constructor({ duracaoMs, relogio }) {
    this.#duracaoMs = duracaoMs;
    this.#relogio = relogio;
  }

  criar(usuario) {
    this.#descartarVencidas();
    const token = crypto.randomBytes(32).toString("hex");
    this.#sessoes.set(token, { usuario, expiraEm: this.#agora() + this.#duracaoMs });
    return token;
  }

  obter(token) {
    const sessao = this.#sessoes.get(token);
    if (!sessao) return null;
    if (sessao.expiraEm <= this.#agora()) {
      this.#sessoes.delete(token);
      return null;
    }
    return sessao;
  }

  remover(token) {
    this.#sessoes.delete(token);
  }

  removerDoUsuario(usuario) {
    for (const [token, sessao] of this.#sessoes) if (sessao.usuario === usuario) this.#sessoes.delete(token);
  }

  get quantidade() {
    return this.#sessoes.size;
  }

  #agora() {
    return this.#relogio.agora().getTime();
  }

  #descartarVencidas() {
    const agora = this.#agora();
    for (const [token, sessao] of this.#sessoes) if (sessao.expiraEm <= agora) this.#sessoes.delete(token);
  }
}
