export const criarBancoEmMemoria = ({ usuarios = [] } = {}) => {
  const estado = { proximoId: 1, processos: [], documentos: [], historico: [], notificacoes: [], tarefas: [], notificacoesDeTarefas: [], despesas: [], contratados: {}, usuarios: usuarios.map((u, i) => ({ id: 9000 + i, papel: "administrador", ativo: true, segmentos: [], criadoEm: null, ...u })), clientes: [], oportunidades: [], monitorados: [], movimentacoes: [], advogados: [], publicacoes: [], alertas: [], compromissos: [], conversasWa: [], mensagensWa: [] };
  const ORDEM_DOS_STATUS = ["a fazer", "em andamento", "concluida"];
  const clonar = (v) => structuredClone(v);
  const comIds = (etapas = []) => etapas.map((e) => ({ id: estado.proximoId++, texto: e.texto, concluida: e.concluida }));

  const comAdvogado = (p) => ({ ...p, advogadoNome: estado.advogados.find((a) => a.id === p.advogadoId)?.nome ?? null });
  const comNumeroCnj = (v) => ({ ...v, numeroCnj: estado.monitorados.find((m) => m.id === v.monitoradoId)?.numeroCnj });
  const comResumoDoMonitorado = (m) => {
    const proprias = estado.movimentacoes.filter((v) => v.monitoradoId === m.id);
    const datas = proprias.map((v) => v.dataHora.getTime());
    return {
      ...m,
      clienteNome: estado.clientes.find((c) => c.id === m.clienteId)?.nome ?? null,
      processoNumero: estado.processos.find((p) => p.id === m.processoId)?.numero ?? null,
      pendentes: proprias.filter((v) => !v.revisadaEm).length,
      ultimaMovimentacaoEm: datas.length ? new Date(Math.max(...datas)) : null,
      ultimaMovimentacaoNome: [...proprias].sort((a, b) => b.dataHora - a.dataHora)[0]?.nome ?? null,
    };
  };

  const repos = {
    processos: {
      listar: async () => clonar(estado.processos),
      buscarPorId: async (id) => clonar(estado.processos.find((p) => p.id === id) ?? null),
      existe: async (id) => estado.processos.some((p) => p.id === id),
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
        estado.tarefas.filter((t) => t.processoId === id).forEach((t) => (t.processoId = null));
        estado.despesas = estado.despesas.filter((d) => d.processoId !== id);
        delete estado.contratados[id];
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
          .map(({ n, p }) => ({ id: n.id, tipo: "protocolo", processoId: p.id, numero: p.numero, titulo: p.titulo, prazo: p.prazo, lida: Boolean(n.lidaEm) })),
      marcarLida: async (id, agora) => {
        const n = estado.notificacoes.find((x) => x.id === id && !x.lidaEm);
        if (n) n.lidaEm = agora;
      },
      marcarTodasLidas: async (agora) => estado.notificacoes.forEach((n) => (n.lidaEm ||= agora)),
    },
    tarefas: {
      listar: async () =>
        clonar(estado.tarefas)
          .map((t) => ({ ...t, processoNumero: estado.processos.find((p) => p.id === t.processoId)?.numero ?? null }))
          .sort((a, b) => ORDEM_DOS_STATUS.indexOf(a.status) - ORDEM_DOS_STATUS.indexOf(b.status) || a.posicao - b.posicao || a.id - b.id),
      buscarPorId: async (id) => {
        const t = estado.tarefas.find((x) => x.id === id);
        return t ? { ...clonar(t), processoNumero: estado.processos.find((p) => p.id === t.processoId)?.numero ?? null } : null;
      },
      inserir: async (t, agora) => {
        const posicoes = estado.tarefas.filter((x) => x.status === t.status).map((x) => x.posicao);
        const id = estado.proximoId++;
        estado.tarefas.push({ id, titulo: t.titulo, descricao: t.descricao, status: t.status, prazo: t.prazo, processoId: t.processoId, responsaveis: [...t.responsaveis], etapas: comIds(t.etapas), comentarios: [], posicao: posicoes.length ? Math.max(...posicoes) + 1 : 0, criadaEm: agora, atualizadaEm: agora, concluidaEm: t.concluidaEm ?? null });
        return id;
      },
      atualizar: async (id, t, agora) => {
        Object.assign(estado.tarefas.find((x) => x.id === id), { titulo: t.titulo, descricao: t.descricao, prazo: t.prazo, processoId: t.processoId, responsaveis: [...t.responsaveis], etapas: comIds(t.etapas), atualizadaEm: agora });
      },
      inserirComentario: async (tarefaId, autor, texto, agora) => {
        const id = estado.proximoId++;
        estado.tarefas.find((t) => t.id === tarefaId).comentarios.push({ id, autor, texto, criadoEm: agora });
        return id;
      },
      buscarComentario: async (id) => {
        for (const t of estado.tarefas) {
          const c = t.comentarios.find((x) => x.id === id);
          if (c) return { ...clonar(c), tarefaId: t.id };
        }
        return null;
      },
      excluirComentario: async (id) => {
        const dona = estado.tarefas.find((t) => t.comentarios.some((c) => c.id === id));
        if (dona) dona.comentarios = dona.comentarios.filter((c) => c.id !== id);
        return Boolean(dona);
      },
      mudarStatus: async (id, status, concluidaEm, agora) => {
        Object.assign(estado.tarefas.find((x) => x.id === id), { status, concluidaEm, atualizadaEm: agora });
      },
      idsDaColuna: async (status) => estado.tarefas.filter((t) => t.status === status).sort((a, b) => a.posicao - b.posicao || a.id - b.id).map((t) => t.id),
      definirPosicoes: async (ids) => ids.forEach((id, indice) => (estado.tarefas.find((t) => t.id === id).posicao = indice)),
      excluir: async (id) => {
        const antes = estado.tarefas.length;
        estado.tarefas = estado.tarefas.filter((t) => t.id !== id);
        return estado.tarefas.length < antes;
      },
    },
    notificacoesDeTarefas: {
      gerarPendentes: async (hoje, agora) => {
        for (const t of estado.tarefas) {
          const jaExiste = estado.notificacoesDeTarefas.some((n) => n.tarefaId === t.id && n.prazoReferencia === t.prazo);
          if (t.status !== "concluida" && t.prazo <= hoje && !jaExiste) {
            estado.notificacoesDeTarefas.push({ id: estado.proximoId++, tarefaId: t.id, prazoReferencia: t.prazo, criadaEm: agora, lidaEm: null });
          }
        }
      },
      listarVigentes: async () =>
        estado.notificacoesDeTarefas
          .map((n) => ({ n, t: estado.tarefas.find((x) => x.id === n.tarefaId) }))
          .filter(({ n, t }) => t && t.status !== "concluida" && t.prazo === n.prazoReferencia)
          .map(({ n, t }) => ({ id: n.id, tipo: "tarefa", tarefaId: t.id, titulo: t.titulo, prazo: t.prazo, lida: Boolean(n.lidaEm) })),
      marcarLida: async (id, agora) => {
        const n = estado.notificacoesDeTarefas.find((x) => x.id === id && !x.lidaEm);
        if (n) n.lidaEm = agora;
      },
      marcarTodasLidas: async (agora) => estado.notificacoesDeTarefas.forEach((n) => (n.lidaEm ||= agora)),
    },
    responsaveis: {
      listarNomes: async () => [...new Set([...estado.processos, ...estado.tarefas].flatMap((x) => x.responsaveis))].sort(),
    },
    financeiro: {
      valoresContratados: async () => new Map(Object.entries(estado.contratados).map(([id, centavos]) => [Number(id), centavos])),
      valorContratadoDe: async (id) => estado.contratados[id] ?? 0,
      definirValorContratado: async (id, centavos) => void (estado.contratados[id] = centavos),
      listarDespesas: async ({ de = null, ate = null, processoId = null } = {}) =>
        clonar(estado.despesas.filter((d) => (processoId === null || d.processoId === processoId) && (de === null || d.data >= de) && (ate === null || d.data <= ate)).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)),
      buscarDespesa: async (id) => clonar(estado.despesas.find((d) => d.id === id) ?? null),
      inserirDespesa: async (processoId, d, agora) => {
        const id = estado.proximoId++;
        estado.despesas.push({ id, processoId, descricao: d.descricao, categoria: d.categoria, valorCentavos: d.valorCentavos, data: d.data, situacao: d.situacao, criadaEm: agora, atualizadaEm: agora });
        return id;
      },
      atualizarDespesa: async (id, d, agora) => void Object.assign(estado.despesas.find((x) => x.id === id), { descricao: d.descricao, categoria: d.categoria, valorCentavos: d.valorCentavos, data: d.data, situacao: d.situacao, atualizadaEm: agora }),
      excluirDespesa: async (id) => {
        const antes = estado.despesas.length;
        estado.despesas = estado.despesas.filter((d) => d.id !== id);
        return estado.despesas.length < antes;
      },
    },
    clientes: {
      listar: async () =>
        clonar(
          estado.clientes
            .map((c) => ({ ...c, totalDeOportunidades: estado.oportunidades.filter((o) => o.clienteId === c.id).length, totalDeProcessos: estado.monitorados.filter((m) => m.clienteId === c.id).length }))
            .sort((a, b) => a.nome.localeCompare(b.nome) || a.id - b.id)
        ),
      buscarPorId: async (id) => {
        const c = estado.clientes.find((x) => x.id === id);
        return c ? clonar({ ...c, totalDeOportunidades: estado.oportunidades.filter((o) => o.clienteId === id).length, totalDeProcessos: estado.monitorados.filter((m) => m.clienteId === id).length }) : null;
      },
      existe: async (id) => estado.clientes.some((c) => c.id === id),
      existeDocumento: async (documento, ignorarId = 0) => estado.clientes.some((c) => c.documento === documento && c.id !== ignorarId),
      inserir: async (c, agora) => {
        const id = estado.proximoId++;
        estado.clientes.push({ ...c, id, criadoEm: agora, atualizadoEm: agora });
        return id;
      },
      atualizar: async (id, c, agora) => void Object.assign(estado.clientes.find((x) => x.id === id), { ...c, atualizadoEm: agora }),
      excluir: async (id) => {
        const antes = estado.clientes.length;
        estado.clientes = estado.clientes.filter((c) => c.id !== id);
        estado.monitorados.filter((m) => m.clienteId === id).forEach((m) => (m.clienteId = null));
        return estado.clientes.length < antes;
      },
    },
    oportunidades: {
      listar: async () => {
        const ordem = ["novo contato", "em atendimento", "proposta enviada", "contratado", "perdido"];
        const comCliente = estado.oportunidades.map((o) => ({ ...o, clienteNome: estado.clientes.find((c) => c.id === o.clienteId)?.nome }));
        return clonar(comCliente.sort((a, b) => ordem.indexOf(a.etapa) - ordem.indexOf(b.etapa) || b.atualizadaEm - a.atualizadaEm || b.id - a.id));
      },
      buscarPorId: async (id) => {
        const o = estado.oportunidades.find((x) => x.id === id);
        return o ? clonar({ ...o, clienteNome: estado.clientes.find((c) => c.id === o.clienteId)?.nome }) : null;
      },
      inserir: async (o, centavos, fechadaEm, agora) => {
        const id = estado.proximoId++;
        estado.oportunidades.push({ ...o, id, valorEstimadoCentavos: centavos, criadaEm: agora, atualizadaEm: agora, fechadaEm });
        return id;
      },
      atualizar: async (id, o, centavos, fechadaEm, agora) => void Object.assign(estado.oportunidades.find((x) => x.id === id), { ...o, valorEstimadoCentavos: centavos, fechadaEm, atualizadaEm: agora }),
      definirEtapa: async (id, etapa, fechadaEm, agora) => void Object.assign(estado.oportunidades.find((x) => x.id === id), { etapa, fechadaEm, atualizadaEm: agora }),
      excluir: async (id) => {
        const antes = estado.oportunidades.length;
        estado.oportunidades = estado.oportunidades.filter((o) => o.id !== id);
        return estado.oportunidades.length < antes;
      },
    },
    monitoramento: {
      listar: async () => clonar(estado.monitorados.map(comResumoDoMonitorado)),
      listarAtivos: async () => clonar(estado.monitorados.filter((m) => m.ativo).map(comResumoDoMonitorado)),
      buscarPorId: async (id) => {
        const m = estado.monitorados.find((x) => x.id === id);
        return m ? clonar(comResumoDoMonitorado(m)) : null;
      },
      buscarPorNumero: async (numero) => {
        const m = estado.monitorados.find((x) => x.numeroCnj === numero);
        return m ? clonar(comResumoDoMonitorado(m)) : null;
      },
      existeNumero: async (numero, ignorarId = 0) => estado.monitorados.some((m) => m.numeroCnj === numero && m.id !== ignorarId),
      inserir: async (m, agora) => {
        const id = estado.proximoId++;
        estado.monitorados.push({ ...m, id, classe: null, orgaoJulgador: null, ultimaConsultaEm: null, ultimoErro: null, criadoEm: agora });
        return id;
      },
      atualizar: async (id, m) => void Object.assign(estado.monitorados.find((x) => x.id === id), { apelido: m.apelido, clienteId: m.clienteId, processoId: m.processoId, responsavel: m.responsavel, ativo: m.ativo }),
      excluir: async (id) => {
        const antes = estado.monitorados.length;
        estado.monitorados = estado.monitorados.filter((m) => m.id !== id);
        estado.movimentacoes = estado.movimentacoes.filter((v) => v.monitoradoId !== id);
        return estado.monitorados.length < antes;
      },
      registrarConsulta: async (id, { classe = null, orgaoJulgador = null }, agora) => {
        const m = estado.monitorados.find((x) => x.id === id);
        Object.assign(m, { ultimaConsultaEm: agora, ultimoErro: null, classe: classe ?? m.classe, orgaoJulgador: orgaoJulgador ?? m.orgaoJulgador });
      },
      registrarFalha: async (id, mensagem) => void (estado.monitorados.find((x) => x.id === id).ultimoErro = String(mensagem).slice(0, 255)),
      listarMovimentacoes: async (monitoradoId) => clonar(estado.movimentacoes.filter((v) => v.monitoradoId === monitoradoId).map(comNumeroCnj).sort((a, b) => b.dataHora - a.dataHora || b.id - a.id)),
      buscarMovimentacao: async (id) => clonar(estado.movimentacoes.filter((v) => v.id === id).map(comNumeroCnj)[0] ?? null),
      inserirNovas: async (monitoradoId, movimentos, revisadaEm, agora) => {
        let inseridas = 0;
        for (const v of movimentos) {
          if (estado.movimentacoes.some((x) => x.monitoradoId === monitoradoId && x.assinatura === v.assinatura)) continue;
          estado.movimentacoes.push({ id: estado.proximoId++, monitoradoId, assinatura: v.assinatura, grau: v.grau, codigo: v.codigo, nome: v.nome, complementos: v.complementos || "", dataHora: v.dataHora, resumo: null, classificacao: null, revisadaEm, tarefaId: null, registradaEm: agora });
          inseridas += 1;
        }
        return inseridas;
      },
      semTarefa: async (monitoradoId) => clonar(estado.movimentacoes.filter((v) => v.monitoradoId === monitoradoId && !v.revisadaEm && !v.tarefaId).map(comNumeroCnj).sort((a, b) => a.dataHora - b.dataHora || a.id - b.id)),
      vincularTarefa: async (ids, tarefaId) => estado.movimentacoes.filter((v) => ids.includes(v.id)).forEach((v) => (v.tarefaId = tarefaId)),
      marcarRevisada: async (id, agora) => {
        const v = estado.movimentacoes.find((x) => x.id === id);
        if (v) v.revisadaEm ||= agora;
        return Boolean(v);
      },
      marcarTodasRevisadas: async (monitoradoId, agora) => estado.movimentacoes.filter((v) => v.monitoradoId === monitoradoId).forEach((v) => (v.revisadaEm ||= agora)),
      semResumo: async (limite) => clonar(estado.movimentacoes.filter((v) => !v.resumo && !v.revisadaEm).map(comNumeroCnj).sort((a, b) => a.dataHora - b.dataHora || a.id - b.id).slice(0, limite)),
      definirResumo: async (id, resumo, classificacao) => {
        const v = estado.movimentacoes.find((x) => x.id === id);
        if (v) Object.assign(v, { resumo, classificacao });
        return Boolean(v);
      },
    },
    whatsapp: {
      buscarConversaPorTelefone: async (t) => clonar(estado.conversasWa.find((c) => c.telefone === t) ?? null),
      buscarConversaPorId: async (id) => {
        const c = estado.conversasWa.find((x) => x.id === id);
        const cliente = c && estado.clientes?.find((x) => x.id === c.clienteId);
        return c ? clonar({ ...c, clienteNome: cliente?.nome ?? null }) : null;
      },
      criarConversa: async ({ telefone, clienteId, nomePerfil }, agora) => {
        estado.conversasWa.push({ id: estado.proximoId, telefone, clienteId: clienteId ?? null, nomePerfil: nomePerfil ?? null, modo: "ia", aguardandoAtendente: false, motivo: null, optout: false, criadoEm: agora, atualizadoEm: agora });
        return estado.proximoId++;
      },
      atualizarConversa: async (id, campos, agora) => Object.assign(estado.conversasWa.find((c) => c.id === id), campos, { atualizadoEm: agora }),
      existeMensagem: async (wamid) => estado.mensagensWa.some((m) => m.wamid === wamid),
      registrarMensagem: async (m, agora) => {
        if (m.wamid && estado.mensagensWa.some((x) => x.wamid === m.wamid)) return null;
        estado.mensagensWa.push({ id: estado.proximoId, ...m, em: agora });
        return estado.proximoId++;
      },
      mensagensRecentes: async (conversaId, limite) => clonar(estado.mensagensWa.filter((m) => m.conversaId === conversaId).slice(-limite)),
      entradasDesde: async (conversaId, desde) => estado.mensagensWa.filter((m) => m.conversaId === conversaId && m.direcao === "entrada" && new Date(m.em) >= desde).length,
      ultimaSaidaDaIa: async (conversaId) => estado.mensagensWa.filter((m) => m.conversaId === conversaId && m.autor === "ia").at(-1)?.em ?? null,
      listarConversas: async () => clonar(estado.conversasWa),
      apagarMensagensAnterioresA: async (data) => {
        const antes = estado.mensagensWa.length;
        estado.mensagensWa = estado.mensagensWa.filter((m) => new Date(m.em) >= data);
        return antes - estado.mensagensWa.length;
      },
    },
    alertas: {
      existe: async (publicacaoId, limiar) => estado.alertas.some((a) => a.publicacaoId === publicacaoId && a.limiar === limiar),
      registrar: async (a, agora) => (estado.alertas.push({ ...a, id: estado.proximoId, criadoEm: agora, lida: false }), estado.proximoId++),
      marcarEmailEnviado: async () => {},
      listarParaNotificacao: async () => estado.alertas.map((a) => ({ id: a.id, tipo: "prazo", titulo: a.providencia, numeroCnj: a.numeroCnj, prazo: a.prazoFinal, limiar: a.limiar, lida: a.lida })),
      marcarLida: async (id) => estado.alertas.filter((a) => a.id === id).forEach((a) => (a.lida = true)),
      marcarTodasLidas: async () => estado.alertas.forEach((a) => (a.lida = true)),
    },
    compromissos: {
      listar: async () => clonar(estado.compromissos),
      buscarPorId: async (id) => clonar(estado.compromissos.find((c) => c.id === id) ?? null),
      inserir: async (c) => (estado.compromissos.push({ ...c, id: estado.proximoId }), estado.proximoId++),
      atualizar: async (id, c) => Object.assign(estado.compromissos.find((x) => x.id === id), c),
      excluir: async (id) => void (estado.compromissos = estado.compromissos.filter((c) => c.id !== id)),
    },
    publicacoes: {
      listarAdvogados: async () => clonar([...estado.advogados].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome) || a.id - b.id)),
      listarAdvogadosAtivos: async () => clonar(estado.advogados.filter((a) => a.ativo)),
      buscarAdvogado: async (id) => clonar(estado.advogados.find((a) => a.id === id) ?? null),
      existeOab: async (numeroOab, ufOab, ignorarId = 0) => estado.advogados.some((a) => a.numeroOab === numeroOab && a.ufOab === ufOab && a.id !== ignorarId),
      inserirAdvogado: async (a, agora) => {
        const id = estado.proximoId++;
        estado.advogados.push({ ...a, id, ultimaConsultaEm: null, ultimoErro: null, criadoEm: agora });
        return id;
      },
      atualizarAdvogado: async (id, a) => void Object.assign(estado.advogados.find((x) => x.id === id), { nome: a.nome, numeroOab: a.numeroOab, ufOab: a.ufOab, ativo: a.ativo }),
      excluirAdvogado: async (id) => {
        const antes = estado.advogados.length;
        estado.advogados = estado.advogados.filter((a) => a.id !== id);
        estado.publicacoes.filter((p) => p.advogadoId === id).forEach((p) => (p.advogadoId = null));
        return estado.advogados.length < antes;
      },
      registrarConsulta: async (id, agora) => {
        const a = estado.advogados.find((x) => x.id === id);
        Object.assign(a, { ultimaConsultaEm: agora, ultimoErro: null });
      },
      registrarFalha: async (id, mensagem) => void (estado.advogados.find((x) => x.id === id).ultimoErro = String(mensagem).slice(0, 255)),
      listar: async ({ apenasPendentes = false, limite = 200, numeroCnj = null } = {}) => clonar(estado.publicacoes.filter((p) => (!apenasPendentes || !p.revisadaEm) && (!numeroCnj || p.numeroCnj === numeroCnj)).map(comAdvogado).sort((a, b) => b.dataDisponibilizacao.localeCompare(a.dataDisponibilizacao) || b.id - a.id).slice(0, limite)),
      buscarPorId: async (id) => clonar(estado.publicacoes.filter((p) => p.id === id).map(comAdvogado)[0] ?? null),
      inserirNovas: async (advogadoId, publicacoes, agora) => {
        let inseridas = 0;
        for (const p of publicacoes) {
          if (estado.publicacoes.some((x) => x.assinatura === p.assinatura)) continue;
          estado.publicacoes.push({ id: estado.proximoId++, advogadoId, assinatura: p.assinatura, numeroCnj: p.numeroCnj, tribunal: p.tribunal, orgao: p.orgao, classe: p.classe, tipo: p.tipo, dataDisponibilizacao: p.dataDisponibilizacao, texto: p.texto || "", link: p.link, meio: p.meio ?? null, partes: p.partes ?? [], advogados: p.advogados ?? [], resumo: null, classificacao: null, revisadaEm: null, tarefaId: null, registradaEm: agora });
          inseridas += 1;
        }
        return inseridas;
      },
      semTarefa: async () => clonar(estado.publicacoes.filter((p) => !p.revisadaEm && !p.tarefaId).map(comAdvogado).sort((a, b) => a.dataDisponibilizacao.localeCompare(b.dataDisponibilizacao) || a.id - b.id)),
      vincularTarefa: async (ids, tarefaId) => estado.publicacoes.filter((p) => ids.includes(p.id)).forEach((p) => (p.tarefaId = tarefaId)),
      marcarRevisada: async (id, agora) => {
        const p = estado.publicacoes.find((x) => x.id === id);
        if (p) p.revisadaEm ||= agora;
        return Boolean(p);
      },
      marcarTodasRevisadas: async (agora) => estado.publicacoes.forEach((p) => (p.revisadaEm ||= agora)),
      listarParaNotificacao: async (limite = 50) =>
        clonar(estado.publicacoes.filter((p) => !p.revisadaEm).sort((a, b) => b.dataDisponibilizacao.localeCompare(a.dataDisponibilizacao) || b.id - a.id).slice(0, limite).map((p) => ({ id: p.id, tipo: "publicacao", numeroCnj: p.numeroCnj, titulo: p.tipo ?? "Publicação", prazo: p.dataDisponibilizacao, lida: Boolean(p.notificacaoLidaEm) }))),
      marcarNotificacaoLida: async (id, agora) => estado.publicacoes.filter((p) => p.id === id).forEach((p) => (p.notificacaoLidaEm ||= agora)),
      marcarTodasNotificacoesLidas: async (agora) => estado.publicacoes.filter((p) => !p.revisadaEm).forEach((p) => (p.notificacaoLidaEm ||= agora)),
      semResumo: async (limite) => clonar(estado.publicacoes.filter((p) => !p.resumo && !p.revisadaEm).map(comAdvogado).sort((a, b) => a.dataDisponibilizacao.localeCompare(b.dataDisponibilizacao) || a.id - b.id).slice(0, limite)),
      definirResumo: async (id, resumo, classificacao) => {
        const p = estado.publicacoes.find((x) => x.id === id);
        if (p) Object.assign(p, { resumo, classificacao });
        return Boolean(p);
      },
    },
    usuarios: {
      buscarPorLogin: async (login) => clonar(estado.usuarios.find((u) => u.login.toLowerCase() === String(login).toLowerCase()) ?? null),
      buscarPorId: async (id) => clonar(estado.usuarios.find((u) => u.id === id) ?? null),
      listar: async () => clonar([...estado.usuarios].sort((a, b) => a.login.localeCompare(b.login))),
      existeLogin: async (login, ignorarId = 0) => estado.usuarios.some((u) => u.login.toLowerCase() === String(login).toLowerCase() && u.id !== ignorarId),
      contarAdministradoresAtivos: async (ignorarId = 0) => estado.usuarios.filter((u) => u.papel === "administrador" && u.ativo && u.id !== ignorarId).length,
      inserir: async ({ login, senhaHash, papel, ativo }, agora) => {
        const id = estado.proximoId++;
        estado.usuarios.push({ id, login, senhaHash, papel, ativo, segmentos: [], criadoEm: agora });
        return id;
      },
      atualizar: async (id, { papel, ativo }) => void Object.assign(estado.usuarios.find((u) => u.id === id), { papel, ativo }),
      substituirSegmentos: async (id, segmentos) => void (estado.usuarios.find((u) => u.id === id).segmentos = [...segmentos].sort()),
      definirSenha: async (id, senhaHash) => void (estado.usuarios.find((u) => u.id === id).senhaHash = senhaHash),
      excluir: async (id) => {
        const antes = estado.usuarios.length;
        estado.usuarios = estado.usuarios.filter((u) => u.id !== id);
        return estado.usuarios.length < antes;
      },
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

export const criarArmazenamentoFalso = () => {
  const apagados = [];
  return { apagados, pasta: "/tmp/rms-teste", gerarNome: (n) => `arquivo-${n}`, caminhoDe: (n) => `/tmp/rms-teste/${n}`, apagar: async (n) => void apagados.push(n), salvar: async (c, n) => `arquivo-${n}` };
};

export const criarRelogioControlado = (inicio = "2026-12-04T12:00:00Z") => {
  let agora = new Date(inicio);
  return { agora: () => new Date(agora), avancar: (ms) => (agora = new Date(agora.getTime() + ms)) };
};
