import { randomUUID } from "node:crypto";
import { trechoDoTexto } from "../../dominio/publicacao.js";
import { STATUS_DA_TAREFA_VALIDOS } from "../../dominio/tarefa.js";
import { contem, lista, esquema } from "./ajudantes.js";

export const ferramentasDeTarefas = ({ servicos, hoje }) => [
    {
      nome: "listar_tarefas",
      segmento: "tarefas",
      descricao: "Lista as tarefas do quadro. Filtros opcionais por situação, responsável, texto e atrasadas.",
      esquema: esquema({
        status: { type: "string", enum: STATUS_DA_TAREFA_VALIDOS },
        responsavel: { type: "string", description: "Parte do nome do responsável." },
        busca: { type: "string", description: "Texto no título ou na descrição." },
        somente_atrasadas: { type: "boolean" },
      }),
      async executar({ status, responsavel, busca, somente_atrasadas: atrasadas }) {
        const dia = hoje();
        const itens = (await servicos.tarefas.listar())
          .map((t) => ({ id: t.id, titulo: t.titulo, status: t.status, prazo: t.prazo, atrasada: t.status !== "concluida" && t.prazo < dia, responsaveis: t.responsaveis, protocolo: t.processoNumero, pontos: `${t.etapas.filter((e) => e.concluida).length}/${t.etapas.length}`, descricao: trechoDoTexto(t.descricao, 200) }))
          .filter((t) => (!status || t.status === status) && (!atrasadas || t.atrasada) && (!responsavel || t.responsaveis.some((nome) => contem([nome], responsavel))) && contem([t.titulo, t.descricao], busca));
        return lista(itens);
      },
    },
    {
      nome: "propor_criar_tarefa",
      segmento: "tarefas",
      descricao: "Prepara a criação de uma tarefa no quadro. NÃO cria nada: a pessoa precisa confirmar na tela. Informe um prazo real (AAAA-MM-DD); se não souber, pergunte antes.",
      esquema: esquema(
        { titulo: { type: "string" }, descricao: { type: "string" }, prazo: { type: "string", description: "AAAA-MM-DD" }, responsaveis: { type: "array", items: { type: "string" } }, processoId: { type: "integer", description: "id de um protocolo existente (buscar_protocolos)" } },
        ["titulo", "prazo"]
      ),
      async executar(entrada, contexto) {
        const tarefa = await servicos.tarefas.validarEntrada(entrada);
        const dados = { titulo: tarefa.titulo, descricao: tarefa.descricao, prazo: tarefa.prazo, responsaveis: [...tarefa.responsaveis], processoId: tarefa.processoId ?? null };
        contexto.propostas.push({ id: randomUUID(), tipo: "criar_tarefa", rotulo: `Criar tarefa: ${dados.titulo}`, dados });
        return { situacao: "aguardando_confirmacao", aviso: "A tarefa ainda NÃO foi criada. A pessoa precisa confirmar na tela." };
      },
    },
];
