import { encerrarSessao } from "./sessao.js";

const ERRO_DE_CONEXAO = "Não foi possível conectar ao servidor.";

const montarOpcoes = (metodo, corpo) => {
  if (corpo === undefined) return { method: metodo };
  if (corpo instanceof FormData) return { method: metodo, body: corpo };
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) };
};

const sairSeNaoAutorizado = (resposta, caminho) => {
  if (resposta.status === 401 && caminho !== "/api/login") {
    encerrarSessao();
    window.location.assign("/login");
  }
};

async function pedir(metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(caminho, montarOpcoes(metodo, corpo));
  } catch {
    throw new Error(ERRO_DE_CONEXAO);
  }

  const dados = await resposta.json().catch(() => ({}));
  sairSeNaoAutorizado(resposta, caminho);
  if (!resposta.ok) throw new Error(dados.erro || "Erro inesperado.");
  return dados;
}

async function baixar(caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(caminho, corpo === undefined ? undefined : montarOpcoes("POST", corpo));
  } catch {
    throw new Error(ERRO_DE_CONEXAO);
  }
  sairSeNaoAutorizado(resposta, caminho);
  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => ({}));
    throw new Error(dados.erro || "Erro inesperado.");
  }
  const nome = /filename="?([^";]+)"?/.exec(resposta.headers.get("content-disposition") ?? "")?.[1] ?? "arquivo";
  return { blob: await resposta.blob(), nome };
}

export const api = {
  get: (caminho) => pedir("GET", caminho),
  post: (caminho, corpo) => pedir("POST", caminho, corpo),
  put: (caminho, corpo) => pedir("PUT", caminho, corpo),
  del: (caminho) => pedir("DELETE", caminho),
  baixar,
};
