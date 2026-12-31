export class ErroDeAplicacao extends Error {
  constructor(mensagem, status = 500) {
    super(mensagem);
    this.name = new.target.name;
    this.status = status;
  }
}

export class ErroDeRequisicao extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 400);
  }
}

export class ErroDeValidacao extends ErroDeAplicacao {
  constructor(erros) {
    super(erros.join(" "), 400);
    this.erros = Object.freeze([...erros]);
  }
}

export class ErroNaoAutorizado extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 401);
  }
}

export class ErroProibido extends ErroDeAplicacao {
  constructor(mensagem = "Você não tem acesso a esta área.") {
    super(mensagem, 403);
  }
}

export class ErroNaoEncontrado extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 404);
  }
}

export class ErroDeConflito extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 409);
  }
}

export class ErroDeTentativasExcedidas extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 429);
  }
}

export class ErroDeIntegracao extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 502);
  }
}

export class ErroDeConfiguracao extends ErroDeAplicacao {
  constructor(mensagem) {
    super(mensagem, 503);
  }
}
