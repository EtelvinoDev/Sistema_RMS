const doisDigitos = (n) => String(n).padStart(2, "0");
export const paraIso = (data) => `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
const somarDias = (iso, dias) => {
  const [a, m, d] = iso.split("-").map(Number);
  return paraIso(new Date(a, m - 1, d + dias));
};

export const NOMES_DOS_MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export const semanasDoMes = (ano, mes) => {
  const primeiro = new Date(ano, mes, 1);
  const inicio = new Date(ano, mes, 1 - primeiro.getDay());
  const semanas = [];
  for (let s = 0; s < 6; s += 1) {
    const dias = [];
    for (let d = 0; d < 7; d += 1) {
      const data = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + s * 7 + d);
      dias.push({ iso: paraIso(data), dia: data.getDate(), doMes: data.getMonth() === mes });
    }
    if (s >= 4 && !dias.some((x) => x.doMes)) break;
    semanas.push(dias);
  }
  return semanas;
};

export const ROTULOS_DE_EVENTO = { prazo: "Prazo", tarefa: "Tarefa", audiencia: "Audiência", diligencia: "Diligência", reuniao: "Reunião", outro: "Compromisso" };

const escapar = (t) => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const compacto = (iso) => iso.replace(/-/g, "");
const hora = (h) => `${h.replace(":", "")}00`;

export const gerarIcs = (eventos) => {
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sistema RMS//Calendario//PT-BR", "CALSCALE:GREGORIAN"];
  for (const e of eventos) {
    linhas.push("BEGIN:VEVENT", `UID:${e.chave}@sistema-rms`, `DTSTAMP:${compacto(paraIso(new Date()))}T000000Z`);
    if (e.hora) linhas.push(`DTSTART:${compacto(e.data)}T${hora(e.hora)}`, `DTEND:${compacto(e.data)}T${hora(`${doisDigitos((Number(e.hora.slice(0, 2)) + 1) % 24)}:${e.hora.slice(3)}`)}`);
    else linhas.push(`DTSTART;VALUE=DATE:${compacto(e.data)}`, `DTEND;VALUE=DATE:${compacto(somarDias(e.data, 1))}`);
    linhas.push(`SUMMARY:${escapar(`${ROTULOS_DE_EVENTO[e.tipo] ?? "Evento"}: ${e.titulo}`)}`);
    if (e.detalhe) linhas.push(`DESCRIPTION:${escapar(e.detalhe)}`);
    if (e.local) linhas.push(`LOCATION:${escapar(e.local)}`);
    linhas.push("END:VEVENT");
  }
  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n");
};

export const linkDoGoogleAgenda = (e) => {
  const inicio = e.hora ? `${compacto(e.data)}T${hora(e.hora)}` : compacto(e.data);
  const fim = e.hora ? `${compacto(e.data)}T${hora(`${doisDigitos((Number(e.hora.slice(0, 2)) + 1) % 24)}:${e.hora.slice(3)}`)}` : compacto(somarDias(e.data, 1));
  const parametros = new URLSearchParams({ action: "TEMPLATE", text: `${ROTULOS_DE_EVENTO[e.tipo] ?? "Evento"}: ${e.titulo}`, dates: `${inicio}/${fim}`, details: e.detalhe ?? "", location: e.local ?? "" });
  return `https://calendar.google.com/calendar/render?${parametros}`;
};
