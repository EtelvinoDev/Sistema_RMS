import { encerrarSessao } from "./sessao.js";

const ERRO_DE_CONEXAO = "Não foi possível conectar ao servidor.";

const montarOpcoes = (metodo, corpo) => {
  if (corpo === undefined) return { method: metodo };
  if (corpo instanceof FormData) return { method: metodo, body: corpo };
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) };
};

async function pedir(metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(caminho, montarOpcoes(metodo, corpo));
  } catch {
    throw new Error(ERRO_DE_CONEXAO);
  }

  const dados = await resposta.json().catch(() => ({}));
  if (resposta.status === 401 && caminho !== "/api/login") {
    encerrarSessao();
    window.location.assign("/login");
  }
  if (!resposta.ok) throw new Error(dados.erro || "Erro inesperado.");
  return dados;
}

export const api = {
  get: (caminho) => pedir("GET", caminho),
  post: (caminho, corpo) => pedir("POST", caminho, corpo),
  put: (caminho, corpo) => pedir("PUT", caminho, corpo),
  del: (caminho) => pedir("DELETE", caminho),
};
