const LIMITE_DE_CHAVES = 20_000;

export const criarLimitador = ({ janelaMs, maximo, chave = (req) => req.ip, mensagem = "Muitas requisições. Aguarde um instante e tente de novo.", agora = Date.now }) => {
  const janelas = new Map();

  const descartarVencidas = () => {
    const instante = agora();
    for (const [k, janela] of janelas) if (janela.fim <= instante) janelas.delete(k);
  };

  const limpeza = setInterval(descartarVencidas, Math.max(janelaMs, 1000));
  limpeza.unref?.();

  const middleware = (req, res, next) => {
    const instante = agora();
    const identificador = String(chave(req) ?? "anonimo");
    let janela = janelas.get(identificador);
    if (!janela || janela.fim <= instante) {
      if (janelas.size >= LIMITE_DE_CHAVES) descartarVencidas();
      janela = { contagem: 0, fim: instante + janelaMs };
      janelas.set(identificador, janela);
    }
    janela.contagem += 1;
    res.setHeader("RateLimit-Limit", String(maximo));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, maximo - janela.contagem)));
    if (janela.contagem > maximo) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((janela.fim - instante) / 1000))));
      return res.status(429).json({ erro: mensagem });
    }
    return next();
  };

  middleware.encerrar = () => clearInterval(limpeza);
  return middleware;
};

export const LIMITES = Object.freeze({
  geral: { janelaMs: 60_000, maximo: 600 },
  porUsuario: { janelaMs: 60_000, maximo: 400 },
  caros: { janelaMs: 60_000, maximo: 20 },
});

const ROTAS_CARAS = Object.freeze([
  /^\/ia(\/|$)/,
  /^\/agente(\/|$)/,
  /^\/documentos-gerados$/,
  /^\/modelos-de-documentos\/montar$/,
  /^\/alertas\/executar$/,
  /^\/clientes\/[^/]+\/processos$/,
  /^\/publicacoes\/(verificar|advogados\/[^/]+\/verificar)/,
  /^\/monitoramento\/[^/]+\/verificar/,
]);

export const ehRotaCara = (caminho) => ROTAS_CARAS.some((padrao) => padrao.test(caminho));

export const limitadoresDaApi = (config = {}) => {
  const geral = criarLimitador({ ...LIMITES.geral, ...config.geral });
  const porUsuario = criarLimitador({ ...LIMITES.porUsuario, ...config.porUsuario, chave: (req) => req.acesso?.login ?? req.ip, mensagem: "Você fez requisições demais. Aguarde um instante." });
  const caros = criarLimitador({ ...LIMITES.caros, ...config.caros, chave: (req) => req.acesso?.login ?? req.ip, mensagem: "Esta operação é pesada e foi chamada demais. Aguarde um minuto." });
  return { geral, porUsuario, caros: (req, res, next) => (ehRotaCara(req.path) ? caros(req, res, next) : next()), encerrar: () => [geral, porUsuario, caros].forEach((l) => l.encerrar()) };
};
