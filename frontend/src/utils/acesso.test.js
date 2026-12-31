import { describe, expect, it } from "vitest";
import { podeAcessar, primeiraTelaPermitida, rotuloDoPapel, TELAS } from "./acesso.js";
import { alternarSegmento, camposDoUsuario, paraEnvioDeUsuario, rotulosDosSegmentos, usuarioVazio, validarFormularioDeUsuario, validarNovaSenha } from "./usuarios.js";

const func = (...segmentos) => ({ login: "ana", administrador: false, segmentos });
const admin = { login: "admin", administrador: true, segmentos: ["protocolos"] };

describe("acesso por segmento", () => {
  it("administrador acessa tudo; funcionário só o que foi liberado; sem acesso carregado, nada", () => {
    expect(podeAcessar(admin, "financeiro")).toBe(true);
    expect(podeAcessar(func("tarefas"), "tarefas")).toBe(true);
    expect(podeAcessar(func("tarefas"), "financeiro")).toBe(false);
    expect(podeAcessar(null, "tarefas")).toBe(false);
    expect(podeAcessar({ administrador: false }, "tarefas")).toBe(false);
  });

  it("a primeira tela é a primeira do menu que a pessoa pode abrir; sem nenhuma, a página de sem acesso", () => {
    expect(primeiraTelaPermitida(admin)).toBe("/inicio");
    expect(primeiraTelaPermitida(func("protocolos", "tarefas"))).toBe("/inicio");
    expect(primeiraTelaPermitida(func("financeiro", "funil"))).toBe("/funil");
    expect(primeiraTelaPermitida(func())).toBe("/sem-acesso");
    expect(primeiraTelaPermitida(null)).toBe("/sem-acesso");
    expect(TELAS.map((t) => t.segmento)).not.toContain("assistente");
  });

  it("rotula o papel", () => {
    expect(rotuloDoPapel("administrador")).toBe("Administrador");
    expect(rotuloDoPapel("funcionario")).toBe("Funcionário");
  });
});

describe("formulário de usuário", () => {
  it("liga e desliga segmentos sem repetir", () => {
    expect(alternarSegmento(["tarefas"], "funil")).toEqual(["tarefas", "funil"]);
    expect(alternarSegmento(["tarefas", "funil"], "tarefas")).toEqual(["funil"]);
  });

  it("valida só o que o servidor não pode inferir: usuário e senha na criação", () => {
    expect(validarFormularioDeUsuario(usuarioVazio(), { novo: true })).toHaveLength(2);
    expect(validarFormularioDeUsuario({ ...usuarioVazio(), login: "ana", senha: "senha-forte-1" }, { novo: true })).toEqual([]);
    expect(validarFormularioDeUsuario({ ...usuarioVazio(), login: "", senha: "" }, { novo: false })).toEqual([]);
    expect(validarNovaSenha("curta")).toHaveLength(1);
    expect(validarNovaSenha("12345678")).toEqual([]);
  });

  it("monta o envio: criação leva usuário e senha; edição não; administrador envia segmentos vazios", () => {
    const campos = { login: " ana ", senha: "senha-forte-1", papel: "funcionario", segmentos: ["tarefas"], ativo: true };
    expect(paraEnvioDeUsuario(campos, { novo: true })).toEqual({ login: "ana", senha: "senha-forte-1", papel: "funcionario", segmentos: ["tarefas"], ativo: true });
    expect(paraEnvioDeUsuario(campos, { novo: false })).toEqual({ papel: "funcionario", segmentos: ["tarefas"], ativo: true });
    expect(paraEnvioDeUsuario({ ...campos, papel: "administrador" }, { novo: false }).segmentos).toEqual([]);
  });

  it("preenche a edição sem a senha e mostra os rótulos dos segmentos liberados", () => {
    expect(camposDoUsuario({ login: "ana", papel: "funcionario", segmentos: ["funil"], ativo: false })).toEqual({ login: "ana", senha: "", papel: "funcionario", segmentos: ["funil"], ativo: false });
    const segmentos = [{ id: "funil", rotulo: "Funil" }, { id: "tarefas", rotulo: "Tarefas" }];
    expect(rotulosDosSegmentos({ papel: "funcionario", segmentos: ["tarefas"] }, segmentos)).toEqual(["Tarefas"]);
    expect(rotulosDosSegmentos({ papel: "administrador", segmentos: [] }, segmentos)).toEqual(["Todos os segmentos"]);
    expect(rotulosDosSegmentos({ papel: "funcionario", segmentos: [] }, segmentos)).toEqual([]);
  });
});
