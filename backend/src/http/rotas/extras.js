import { Router } from "express";
import { cabecalhoDeDisposicao } from "../../dominio/documento.js";
import { ErroProibido } from "../../compartilhado/erros.js";
import { temAcesso } from "../../dominio/usuario.js";
import { MODELOS } from "../../dominio/modelos-de-documentos.js";
import { TIPOS_DE_COMPROMISSO } from "../../servicos/compromissos.js";
import { campos, validar } from "../validacao.js";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

const REGRAS_DO_COMPROMISSO = {
  titulo: campos.texto("o título", { max: 150, obrigatorio: true }),
  tipo: campos.opcao("o tipo", TIPOS_DE_COMPROMISSO),
  data: campos.dia("a data", { obrigatorio: true }),
  hora: campos.texto("a hora", { max: 5 }),
  local: campos.texto("o local", { max: 200 }),
  numeroCnj: campos.texto("o número do processo", { max: 40 }),
  processoId: campos.inteiro("o protocolo"),
  observacoes: campos.texto("as observações", { max: 2000 }),
};

const REGRAS_DO_DOCUMENTO = {
  titulo: campos.texto("o título", { max: 150 }),
  texto: campos.texto("o texto", { max: 60_000, obrigatorio: true }),
  formato: campos.opcao("o formato", ["docx", "pdf"]),
  salvarNoProcessoId: campos.inteiro("o protocolo"),
  nomeDoArquivo: campos.texto("o nome do arquivo", { max: 120 }),
};

const CAMPOS_DOS_MODELOS = [...new Set(MODELOS.flatMap((m) => m.campos.map((c) => c.chave)))];
const REGRAS_DO_MODELO = {
  modeloId: campos.opcao("o modelo", MODELOS.map((m) => m.id), { obrigatorio: true }),
  clienteId: campos.inteiro("o cliente"),
  campos: campos.mapaDeTexto("Os campos", { chavesPermitidas: CAMPOS_DOS_MODELOS }),
};

const REGRAS_DA_REDACAO = {
  numeroCnj: campos.numeroCnj("o número do processo", { obrigatorio: true }),
  orientacoes: campos.texto("as orientações", { max: 1500 }),
  publicacoes: campos.lista("As publicações", (item, erros) => (typeof item === "object" && item && !Array.isArray(item) ? Object.fromEntries(Object.entries({ dataDisponibilizacao: campos.dia("a data da publicação")(item.dataDisponibilizacao, erros), tipo: campos.texto("o tipo", { max: 100 })(item.tipo, erros), orgao: campos.texto("o órgão", { max: 200 })(item.orgao, erros), texto: campos.texto("o texto", { max: 20_000 })(item.texto, erros) }).filter(([, v]) => v !== undefined)) : void erros.push("Publicação inválida.")), { max: 3 }),
};

const REGRAS_DO_PERIODO = { de: campos.dia("a data inicial"), ate: campos.dia("a data final") };

export const criarRotasExtras = ({ alertas, compromissos, documentosGerados, redacao }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/alertas/estado", (req, res) => res.json(alertas.estado()));
  rotas.post("/alertas/executar", assincrono(async (req, res) => res.json(await alertas.executar())));

  rotas.get("/compromissos", assincrono(async (req, res) => res.json(await compromissos.listar(validar(req.query, REGRAS_DO_PERIODO)))));
  rotas.post("/compromissos", assincrono(async (req, res) => res.status(201).json({ id: await compromissos.criar(validar(req.body, REGRAS_DO_COMPROMISSO)) })));
  rotas.put("/compromissos/:id", assincrono(async (req, res) => (await compromissos.atualizar(idDa(req), validar(req.body, REGRAS_DO_COMPROMISSO)), res.json({ ok: true }))));
  rotas.delete("/compromissos/:id", assincrono(async (req, res) => (await compromissos.excluir(idDa(req)), res.json({ ok: true }))));

  rotas.get("/modelos-de-documentos", (req, res) => res.json(documentosGerados.modelos()));
  rotas.post("/modelos-de-documentos/montar", assincrono(async (req, res) => res.json(await documentosGerados.montarModelo(validar(req.body, REGRAS_DO_MODELO)))));

  rotas.post(
    "/documentos-gerados",
    assincrono(async (req, res) => {
      const { titulo, texto, formato, salvarNoProcessoId, nomeDoArquivo } = validar(req.body, REGRAS_DO_DOCUMENTO);
      if (salvarNoProcessoId && !temAcesso(req.acesso, ["protocolos"])) throw new ErroProibido("Você não tem acesso aos Protocolos para salvar o documento.");
      const arquivo = await documentosGerados.gerar({ titulo, texto, formato, salvarNoProcessoId: salvarNoProcessoId ?? null, nomeDoArquivo });
      if (arquivo.salvo) return res.status(201).json({ ok: true, nome: arquivo.nome });
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Type", arquivo.tipo);
      res.setHeader("Content-Disposition", cabecalhoDeDisposicao(arquivo.nome, arquivo.tipo));
      return res.send(arquivo.conteudo);
    })
  );

  rotas.post("/ia/minuta", assincrono(async (req, res) => res.json(await redacao.minuta(validar(req.body, REGRAS_DA_REDACAO)))));
  rotas.post("/ia/resumo-cliente", assincrono(async (req, res) => res.json(await redacao.resumoParaCliente(validar(req.body, REGRAS_DA_REDACAO)))));

  return rotas;
};
