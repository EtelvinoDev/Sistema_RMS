export const SEGMENTOS = Object.freeze([
  Object.freeze({ id: "protocolos", rotulo: "Protocolos" }),
  Object.freeze({ id: "tarefas", rotulo: "Tarefas" }),
  Object.freeze({ id: "clientes", rotulo: "Clientes" }),
  Object.freeze({ id: "funil", rotulo: "Funil de atendimento" }),
  Object.freeze({ id: "monitoramento", rotulo: "Processos monitorados (DataJud)" }),
  Object.freeze({ id: "publicacoes", rotulo: "Publicações (DJEN)" }),
  Object.freeze({ id: "agenda", rotulo: "Calendário e compromissos" }),
  Object.freeze({ id: "whatsapp", rotulo: "WhatsApp (atendimento)" }),
  Object.freeze({ id: "financeiro", rotulo: "Financeiro" }),
  Object.freeze({ id: "assistente", rotulo: "Assistente de IA" }),
]);
export const IDS_DOS_SEGMENTOS = Object.freeze(SEGMENTOS.map((s) => s.id));

export const PAPEIS = Object.freeze({ ADMINISTRADOR: "administrador", FUNCIONARIO: "funcionario" });
export const PAPEIS_VALIDOS = Object.freeze(Object.values(PAPEIS));

export const TAMANHO_MINIMO_DA_SENHA = 8;
export const TAMANHO_MAXIMO_DA_SENHA = 72;
const PADRAO_DE_LOGIN = /^[a-zA-Z0-9._-]{3,60}$/;

const texto = (valor) => String(valor ?? "").trim();
const unicos = (lista) => [...new Set(Array.isArray(lista) ? lista.map(texto) : [])];

export const normalizarNovoUsuario = (entrada = {}) =>
  Object.freeze({
    login: texto(entrada.login),
    senha: String(entrada.senha ?? ""),
    papel: texto(entrada.papel) || PAPEIS.FUNCIONARIO,
    segmentos: unicos(entrada.segmentos),
    ativo: entrada.ativo === undefined ? true : Boolean(entrada.ativo),
  });

export const normalizarEdicaoDeUsuario = (entrada = {}) =>
  Object.freeze({
    papel: texto(entrada.papel) || PAPEIS.FUNCIONARIO,
    segmentos: unicos(entrada.segmentos),
    ativo: entrada.ativo === undefined ? true : Boolean(entrada.ativo),
  });

export const validarSenha = (senha) => {
  const valor = String(senha ?? "");
  if (valor.length < TAMANHO_MINIMO_DA_SENHA) return `A senha deve ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`;
  if (Buffer.byteLength(valor) > TAMANHO_MAXIMO_DA_SENHA) return `A senha deve ter no máximo ${TAMANHO_MAXIMO_DA_SENHA} bytes.`;
  return null;
};

const regrasDosCampos = (u) => [
  PAPEIS_VALIDOS.includes(u.papel) ? null : "Papel inválido.",
  u.segmentos.every((s) => IDS_DOS_SEGMENTOS.includes(s)) ? null : "Segmento inválido.",
];

export const validarNovoUsuario = (usuario) =>
  [PADRAO_DE_LOGIN.test(usuario.login) ? null : "O usuário deve ter de 3 a 60 caracteres: letras, números, ponto, hífen ou sublinhado.", validarSenha(usuario.senha), ...regrasDosCampos(usuario)].filter(Boolean);

export const validarEdicaoDeUsuario = (usuario) => regrasDosCampos(usuario).filter(Boolean);

export const acessoDoUsuario = ({ login, papel, segmentos = [] }) => {
  const administrador = papel === PAPEIS.ADMINISTRADOR;
  return Object.freeze({ login, papel, administrador, segmentos: administrador ? [...IDS_DOS_SEGMENTOS] : segmentos.filter((s) => IDS_DOS_SEGMENTOS.includes(s)) });
};

export const temAcesso = (acesso, segmentosPedidos) => Boolean(acesso?.administrador) || segmentosPedidos.some((s) => acesso?.segmentos?.includes(s));
