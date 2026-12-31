import { ErroDeRequisicao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { gerarDocx, gerarPdf } from "../infra/documentos-gerados.js";
import { MODELOS, buscarModelo } from "../dominio/modelos-de-documentos.js";
import { formatarDiaLocal } from "../compartilhado/datas.js";

const FORMATOS = Object.freeze({
  docx: { extensao: "docx", tipo: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", gerar: gerarDocx },
  pdf: { extensao: "pdf", tipo: "application/pdf", gerar: gerarPdf },
});

const nomeSeguro = (texto) => String(texto ?? "documento").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .-]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "documento";

export const criarServicoDeDocumentosGerados = ({ repos, relogio, armazenamento, documentos, gerador = FORMATOS }) => ({
  modelos: () => MODELOS.map(({ id, nome, campos }) => ({ id, nome, campos })),

  async montarModelo({ modeloId, clienteId, campos = {} }) {
    const modelo = buscarModelo(modeloId);
    if (!modelo) throw new ErroNaoEncontrado("Modelo não encontrado.");
    const cliente = clienteId ? await repos.clientes.buscarPorId(clienteId) : null;
    if (clienteId && !cliente) throw new ErroNaoEncontrado("Cliente não encontrado.");
    const dados = { nome: cliente?.nome, tipo: cliente?.tipo, documento: cliente?.documento, data: formatarDiaLocal(relogio.agora()), ...Object.fromEntries(Object.entries(campos).filter(([, valor]) => String(valor ?? "").trim())) };
    return modelo.montar(dados);
  },

  async gerar({ titulo, texto, formato = "docx", salvarNoProcessoId = null, nomeDoArquivo }) {
    const definicao = gerador[formato];
    if (!definicao) throw new ErroDeRequisicao("Formato inválido. Use docx ou pdf.");
    if (!String(texto ?? "").trim()) throw new ErroDeRequisicao("Não há texto para gerar o documento.");
    const conteudo = await definicao.gerar({ titulo, texto: String(texto).slice(0, 60_000) });
    const nome = `${nomeSeguro(nomeDoArquivo ?? titulo)}.${definicao.extensao}`;
    if (salvarNoProcessoId) {
      const arquivoArmazenado = await armazenamento.salvar(conteudo, nome);
      await documentos.anexar(salvarNoProcessoId, { nomeOriginal: Buffer.from(nome, "utf8").toString("latin1"), tipo: definicao.tipo, arquivoArmazenado });
    }
    return { nome, tipo: definicao.tipo, conteudo, salvo: Boolean(salvarNoProcessoId) };
  },
});
