export const TELAS = Object.freeze([
  { para: "/inicio", segmento: "protocolos" },
  { para: "/tarefas", segmento: "tarefas" },
  { para: "/clientes", segmento: "clientes" },
  { para: "/funil", segmento: "funil" },
  { para: "/monitoramento", segmento: "monitoramento" },
  { para: "/publicacoes", segmento: "publicacoes" },
  { para: "/calendario", segmento: "agenda" },
  { para: "/whatsapp", segmento: "whatsapp" },
  { para: "/financeiro", segmento: "financeiro" },
]);

export const podeAcessar = (acesso, segmento) => Boolean(acesso && (acesso.administrador || (Array.isArray(acesso.segmentos) && acesso.segmentos.includes(segmento))));

export const rotuloDoPapel = (papel) => (papel === "administrador" ? "Administrador" : "Funcionário");

export const primeiraTelaPermitida = (acesso) => TELAS.find((t) => podeAcessar(acesso, t.segmento))?.para ?? "/sem-acesso";
