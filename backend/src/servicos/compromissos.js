import { ErroDeRequisicao, ErroNaoEncontrado } from "../compartilhado/erros.js";

export const TIPOS_DE_COMPROMISSO = Object.freeze(["audiencia", "diligencia", "reuniao", "outro"]);
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const texto = (v, max) => String(v ?? "").trim().slice(0, max);

const normalizar = (e = {}) => {
  const c = {
    titulo: texto(e.titulo, 150),
    tipo: TIPOS_DE_COMPROMISSO.includes(e.tipo) ? e.tipo : "outro",
    data: texto(e.data, 10),
    hora: texto(e.hora, 5) || null,
    local: texto(e.local, 200) || null,
    numeroCnj: texto(e.numeroCnj, 40).replace(/\D/g, "") || null,
    processoId: Number.isInteger(Number(e.processoId)) && Number(e.processoId) > 0 ? Number(e.processoId) : null,
    observacoes: texto(e.observacoes, 2000) || null,
  };
  const erros = [];
  if (!c.titulo) erros.push("Informe o título do compromisso.");
  if (!DIA.test(c.data) || Number.isNaN(Date.parse(c.data))) erros.push("Informe uma data válida.");
  if (c.hora && !HORA.test(c.hora)) erros.push("Informe a hora no formato HH:MM.");
  if (erros.length) throw new ErroDeRequisicao(erros.join(" "));
  return c;
};

export const criarServicoDeCompromissos = ({ repos, relogio }) => {
  const exigir = async (id) => {
    const c = await repos.compromissos.buscarPorId(id);
    if (!c) throw new ErroNaoEncontrado("Compromisso não encontrado.");
    return c;
  };
  return {
    validar: (entrada) => normalizar(entrada),
    listar: (filtro) => repos.compromissos.listar(filtro),
    async criar(entrada) {
      return repos.compromissos.inserir(normalizar(entrada), relogio.agora());
    },
    async atualizar(id, entrada) {
      await exigir(id);
      await repos.compromissos.atualizar(id, normalizar(entrada));
    },
    async excluir(id) {
      await exigir(id);
      await repos.compromissos.excluir(id);
    },
  };
};
