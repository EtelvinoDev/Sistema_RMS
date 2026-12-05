import { ErroDeTentativasExcedidas } from "../compartilhado/erros.js";

const LIMITE_DE_CHAVES_ANTES_DE_LIMPAR = 1000;

/** Bloqueia temporariamente uma chave (ex.: origem + usuário) após falhas seguidas de login. */
export class LimitadorDeTentativas {
  #maximo;
  #janelaMs;
  #relogio;
  #falhas = new Map();

  constructor({ maximo, janelaMs, relogio }) {
    this.#maximo = maximo;
    this.#janelaMs = janelaMs;
    this.#relogio = relogio;
  }

  exigirLivre(chave) {
    if ((this.#vigente(chave)?.quantidade ?? 0) >= this.#maximo) {
      throw new ErroDeTentativasExcedidas("Muitas tentativas de login. Aguarde alguns minutos e tente novamente.");
    }
  }

  registrarFalha(chave) {
    if (this.#falhas.size > LIMITE_DE_CHAVES_ANTES_DE_LIMPAR) this.#limpar();
    const atual = this.#vigente(chave);
    this.#falhas.set(chave, { quantidade: (atual?.quantidade ?? 0) + 1, inicio: atual?.inicio ?? this.#agora() });
  }

  zerar(chave) {
    this.#falhas.delete(chave);
  }

  #agora() {
    return this.#relogio.agora().getTime();
  }

  #vigente(chave) {
    const registro = this.#falhas.get(chave);
    if (registro && this.#agora() - registro.inicio >= this.#janelaMs) {
      this.#falhas.delete(chave);
      return undefined;
    }
    return registro;
  }

  #limpar() {
    for (const chave of [...this.#falhas.keys()]) this.#vigente(chave);
  }
}
