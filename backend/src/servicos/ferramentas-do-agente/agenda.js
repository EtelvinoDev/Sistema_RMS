import { randomUUID } from "node:crypto";
import { TIPOS_DE_COMPROMISSO } from "../compromissos.js";
import { temAcesso } from "../../dominio/usuario.js";
import { DIAS_DA_AGENDA_PADRAO, somarDias, situacaoDoPrazo, lista, esquema } from "./ajudantes.js";

export const ferramentasDeAgenda = ({ servicos, hoje }) => [
    {
      nome: "agenda",
      segmento: "agenda",
      descricao: "Agenda unificada de um período: prazos de publicações pendentes, tarefas não concluídas com prazo e compromissos (audiências, diligências, reuniões). Sem datas, mostra hoje e os próximos 7 dias. Use para \"o que tenho esta semana?\", \"tenho audiência?\", \"o que vence amanhã?\".",
      esquema: esquema({ de: { type: "string", description: "AAAA-MM-DD" }, ate: { type: "string", description: "AAAA-MM-DD" }, tipo: { type: "string", enum: ["prazo", "tarefa", "compromisso"] } }),
      async executar({ de, ate, tipo }, contexto) {
        const inicio = /^\d{4}-\d{2}-\d{2}$/.test(de ?? "") ? de : hoje();
        const fim = /^\d{4}-\d{2}-\d{2}$/.test(ate ?? "") ? ate : somarDias(inicio, DIAS_DA_AGENDA_PADRAO);
        const itens = [];
        if ((!tipo || tipo === "prazo") && temAcesso(contexto.acesso, ["publicacoes"])) {
          for (const p of await servicos.publicacoes.listar({ apenasPendentes: true })) {
            if (p.prazo && p.prazo.prazoFinal >= inicio && p.prazo.prazoFinal <= fim) itens.push({ data: p.prazo.prazoFinal, tipo: "prazo", titulo: p.prazo.acao, numero_cnj: p.numeroCnj, ...situacaoDoPrazo(p.prazo.prazoFinal, hoje()) });
          }
        }
        if ((!tipo || tipo === "tarefa") && temAcesso(contexto.acesso, ["tarefas"])) {
          for (const t of await servicos.tarefas.listar()) {
            const dia = String(t.prazo ?? "").slice(0, 10);
            if (t.status !== "concluida" && dia >= inicio && dia <= fim) itens.push({ data: dia, tipo: "tarefa", titulo: t.titulo, responsaveis: t.responsaveis });
          }
        }
        if ((!tipo || tipo === "compromisso") && temAcesso(contexto.acesso, ["agenda"])) {
          for (const c of await servicos.compromissos.listar({ de: inicio, ate: fim })) itens.push({ data: String(c.data).slice(0, 10), hora: c.hora, tipo: c.tipo, titulo: c.titulo, local: c.local, numero_cnj: c.numeroCnj, observacoes: c.observacoes });
        }
        itens.sort((a, b) => a.data.localeCompare(b.data) || String(a.hora ?? "99").localeCompare(String(b.hora ?? "99")));
        return { periodo: { de: inicio, ate: fim }, ...lista(itens) };
      },
    },
    {
      nome: "propor_criar_compromisso",
      segmento: "agenda",
      descricao: "Prepara o cadastro de um compromisso no Calendário (audiência, diligência, reunião ou outro). NÃO cria nada: a pessoa precisa confirmar na tela. Pergunte o que faltar (data, hora, local).",
      esquema: esquema(
        { titulo: { type: "string" }, tipo: { type: "string", enum: TIPOS_DE_COMPROMISSO }, data: { type: "string", description: "AAAA-MM-DD" }, hora: { type: "string", description: "HH:MM" }, local: { type: "string" }, numeroCnj: { type: "string" }, observacoes: { type: "string" } },
        ["titulo", "data"]
      ),
      async executar(entrada, contexto) {
        const c = servicos.compromissos.validar(entrada);
        contexto.propostas.push({ id: randomUUID(), tipo: "criar_compromisso", rotulo: `Criar compromisso: ${c.titulo} (${c.data.split("-").reverse().join("/")}${c.hora ? ` ${c.hora}` : ""})`, dados: c });
        return { situacao: "aguardando_confirmacao", aviso: "O compromisso ainda NÃO foi criado. A pessoa precisa confirmar na tela." };
      },
    },
];
