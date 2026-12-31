import { diasDeAtraso } from "./datas.js";

const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const DIAS_PARA_A_VENCER = 7;

export const formatarPrazoFinal = (dia) => {
  if (!dia) return "—";
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  const semana = DIAS_DA_SEMANA[new Date(Date.UTC(ano, mes - 1, diaDoMes)).getUTCDay()];
  return `${semana} ${String(diaDoMes).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`;
};

const plural = (n) => `${n} ${n === 1 ? "dia" : "dias"}`;

export const situacaoDoPrazo = (prazoFinal, hoje) => {
  const atraso = diasDeAtraso(prazoFinal, hoje);
  if (atraso > 0) return { chave: "vencido", rotulo: `VENCIDO · há ${plural(atraso)}` };
  if (atraso === 0) return { chave: "hoje", rotulo: "VENCE HOJE" };
  if (-atraso <= DIAS_PARA_A_VENCER) return { chave: "avencer", rotulo: `A VENCER · em ${plural(-atraso)}` };
  return { chave: "noprazo", rotulo: `NO PRAZO · em ${plural(-atraso)}` };
};

export const organizarPrazos = (publicacoes, hoje) => {
  const contadores = { vencido: 0, hoje: 0, avencer: 0, noprazo: 0 };
  const itens = [];
  const semAnalise = [];
  for (const p of publicacoes) {
    if (p.revisadaEm) continue;
    if (!p.prazo) {
      semAnalise.push(p);
      continue;
    }
    const situacao = situacaoDoPrazo(p.prazo.prazoFinal, hoje);
    contadores[situacao.chave] += 1;
    itens.push({ publicacao: p, situacao });
  }
  itens.sort((a, b) => a.publicacao.prazo.prazoFinal.localeCompare(b.publicacao.prazo.prazoFinal));
  return { contadores, itens, semAnalise };
};
