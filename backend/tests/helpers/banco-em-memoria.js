/**
 * Dublê do banco para testes rápidos (sem MySQL): implementa a mesma interface
 * pública dos repositórios e da transação (`repos` + `transacao`).
 * Transação de teste é simples: sem isolamento, mas desfaz o estado se o trabalho falhar.
 */
export const criarBancoEmMemoria = ({ usuarios = [] } = {}) => {
  const estado = { proximoId: 1, processos: [], documentos: [], historico: [], notificacoes: [], usuarios: [...usuarios] };
  const clonar = (v) => structuredClone(v);

  const repos = {
    processos: {
      listar: async () => clonar(estado.processos),
      buscarPorId: async (id) => clonar(estado.processos.find((p) => p.id === id) ?? null),
      existeNumero: async (numero, ignorarId = 0) => estado.processos.some((p) => p.numero === numero && p.id !== ignorarId),
      inserir: async (p, usuario, agora) => {
        const id = estado.proximoId++;
        estado.processos.push({ ...p, responsaveis: [...p.responsaveis], id, criadoEm: agora, salvoEm: agora, ultimoAcesso: null, editadoPor: usuario });
        return id;
      },
      atualizar: async (id, p, usuario, agora) => {
        const i = estado.processos.findIndex((x) => x.id === id);
        estado.processos[i] = { ...estado.processos[i], ...p, responsaveis: [...p.responsaveis], salvoEm: agora, editadoPor: usuario };
      },
      atualizarStatus: async (id, status, usuario, agora) => {
        Object.assign(estado.processos.find((p) => p.id === id), { status, salvoEm: agora, editadoPor: usuario });
      },
      registrarAcesso: async (id, agora) => {
        estado.processos.find((p) => p.id === id).ultimoAcesso = agora;
      },
      excluir: async (id) => {
        const antes = estado.processos.length;
        estado.processos = estado.processos.filter((p) => p.id !== id);
        estado.documentos = estado.documentos.filter((d) => d.processoId !== id);
        return estado.processos.length < antes;
      },
    },
    documentos: {
      listarPorProcesso: async (pid) => estado.documentos.filter((d) => d.processoId === pid).map(({ id, nome, tipo, incluidoEm }) => ({ id, nome, tipo, incluidoEm })),
      buscarPorId: async (id) => clonar(estado.documentos.find((d) => d.id === id) ?? null),
      arquivosDoProcesso: async (pid) => estado.documentos.filter((d) => d.processoId === pid).map((d) => d.arquivo),
      inserir: async (d, agora) => void estado.documentos.push({ ...d, id: estado.proximoId++, incluidoEm: agora }),
      excluir: async (id) => void (estado.documentos = estado.documentos.filter((d) => d.id !== id)),
    },
    historico: {
      registrar: async (processoId, acao, campos, dataHora) => void estado.historico.push({ processoId, acao, campos, dataHora }),
      listarPorProcesso: async (pid) => estado.historico.filter((h) => h.processoId === pid).map(({ acao, campos, dataHora }) => ({ acao, campos, dataHora })),
    },
    notificacoes: {
      gerarPendentes: async (hoje, agora) => {
        for (const p of estado.processos) {
          const jaExiste = estado.notificacoes.some((n) => n.processoId === p.id && n.prazoReferencia === p.prazo);
          if (p.status === "em aberto" && p.prazo <= hoje && !jaExiste) {
            estado.notificacoes.push({ id: estado.proximoId++, processoId: p.id, prazoReferencia: p.prazo, criadaEm: agora, lidaEm: null });
          }
        }
      },
      listarVigentes: async () =>
        estado.notificacoes
          .map((n) => ({ n, p: estado.processos.find((p) => p.id === n.processoId) }))
          .filter(({ n, p }) => p && p.status === "em aberto" && p.prazo === n.prazoReferencia)
          .map(({ n, p }) => ({ id: n.id, processoId: p.id, numero: p.numero, titulo: p.titulo, prazo: p.prazo, lida: Boolean(n.lidaEm) })),
      marcarLida: async (id, agora) => {
        const n = estado.notificacoes.find((x) => x.id === id && !x.lidaEm);
        if (n) n.lidaEm = agora;
      },
      marcarTodasLidas: async (agora) => estado.notificacoes.forEach((n) => (n.lidaEm ||= agora)),
    },
    usuarios: {
      buscarPorLogin: async (login) => clonar(estado.usuarios.find((u) => u.login === login) ?? null),
    },
  };

  const transacao = async (trabalho) => {
    const copia = clonar({ ...estado });
    try {
      return await trabalho(repos);
    } catch (erro) {
      Object.assign(estado, copia);
      throw erro;
    }
  };

  return { repos, transacao, estado, executar: async () => [[]], desligarServidor: async () => {}, encerrar: async () => {} };
};

/** Armazenamento falso: registra o que foi apagado, sem tocar no disco. */
export const criarArmazenamentoFalso = () => {
  const apagados = [];
  return { apagados, pasta: "/tmp/rms-teste", gerarNome: (n) => `arquivo-${n}`, caminhoDe: (n) => `/tmp/rms-teste/${n}`, apagar: async (n) => void apagados.push(n) };
};

export const criarRelogioControlado = (inicio = "2026-12-04T12:00:00Z") => {
  let agora = new Date(inicio);
  return { agora: () => new Date(agora), avancar: (ms) => (agora = new Date(agora.getTime() + ms)) };
};
