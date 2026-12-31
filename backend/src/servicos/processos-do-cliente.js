import { calcularPrazo, datasDaPublicacao } from "../dominio/prazos.js";

const DIAS_DA_BUSCA_NO_DJEN = 365;
const PUBLICACOES_POR_PROCESSO = 5;
const LIMITE_DE_PUBLICACOES_SALVAS = 2000;
const MS_POR_DIA = 86_400_000;

const simplificar = (texto) => String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const apenasNumeros = (texto) => String(texto ?? "").replace(/\D/g, "");

const citaODocumento = (texto, documento) => documento.length >= 11 && (String(texto ?? "").match(/\d[\d./-]{9,17}\d/g) ?? []).some((trecho) => apenasNumeros(trecho) === documento);

const formatarDocumentoParaBusca = (documento) =>
  documento.length === 11 ? documento.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : documento.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");

export const criarBuscaDeProcessosDoCliente = ({ repos, relogio, djen, feriadosExtras }) => ({
  async executar(cliente) {
    const nome = simplificar(cliente.nome);
    const documento = cliente.documento ?? "";
    const processos = new Map();
    const avisos = [];
    const processo = (numeroCnj) => {
      if (!processos.has(numeroCnj)) processos.set(numeroCnj, { numeroCnj, origens: new Set(), tribunal: null, orgao: null, apelido: null, monitoradoId: null, partes: new Set(), parteConfere: false, confirmado: false, confirmadoPor: null, publicacoes: [] });
      return processos.get(numeroCnj);
    };
    const completa = (p) => ({ ...p, ...datasDaPublicacao(p.dataDisponibilizacao, feriadosExtras), prazo: calcularPrazo(p, feriadosExtras), revisadaEm: p.revisadaEm ?? "externa" });
    const citaONome = (p) => nome && simplificar(`${(p.partes ?? []).join(" ")} ${p.texto ?? ""}`).includes(nome);
    const citaOCliente = (p) => citaONome(p) || citaODocumento(p.texto, documento);
    const anexar = (alvo, p, origem) => {
      alvo.origens.add(origem);
      alvo.tribunal ||= p.tribunal ?? null;
      alvo.orgao ||= p.orgao ?? null;
      (p.partes ?? []).forEach((parte) => alvo.partes.add(parte));
      alvo.parteConfere ||= citaONome(p);
      if (!alvo.confirmado && citaODocumento(p.texto, documento)) Object.assign(alvo, { confirmado: true, confirmadoPor: "cpf" });
      if (!alvo.publicacoes.some((x) => x.assinatura && x.assinatura === p.assinatura)) alvo.publicacoes.push(p);
    };

    for (const m of await repos.monitoramento.listar()) {
      if (m.clienteId !== cliente.id) continue;
      const alvo = processo(m.numeroCnj);
      alvo.origens.add("sistema");
      alvo.tribunal ||= m.tribunal;
      alvo.apelido = m.apelido ?? null;
      alvo.monitoradoId = m.id;
      alvo.parteConfere = true;
      Object.assign(alvo, { confirmado: true, confirmadoPor: "cadastro" });
    }
    for (const p of await repos.publicacoes.listar({ limite: LIMITE_DE_PUBLICACOES_SALVAS })) {
      if (p.numeroCnj && citaOCliente(p)) anexar(processo(p.numeroCnj), p, "sistema");
    }

    if (djen && (nome || documento)) {
      const fim = relogio.agora();
      const inicio = new Date(fim.getTime() - DIAS_DA_BUSCA_NO_DJEN * MS_POR_DIA);
      const dia = (d) => d.toISOString().slice(0, 10);
      const periodo = { inicio: dia(inicio), fim: dia(fim) };
      const buscas = [];
      if (documento.length >= 11) {
        buscas.push(() => djen.consultarPorTexto({ texto: formatarDocumentoParaBusca(documento), ...periodo }), () => djen.consultarPorTexto({ texto: documento, ...periodo }));
      }
      if (nome) buscas.push(() => djen.consultarPorNomeDaParte({ nomeParte: cliente.nome, ...periodo }));
      for (const buscar of buscas) {
        try {
          const { publicacoes } = await buscar();
          for (const p of publicacoes) if (p.numeroCnj && (citaOCliente(p) || buscar === buscas[buscas.length - 1])) anexar(processo(p.numeroCnj), p, "djen");
        } catch (erro) {
          avisos.push(`Busca no DJEN indisponível: ${erro.message}`);
          break;
        }
      }
    } else {
      avisos.push("Cliente sem nome nem CPF/CNPJ para buscar no DJEN.");
    }

    const lista = [...processos.values()].map((p) => {
      const publicacoes = p.publicacoes.sort((a, b) => b.dataDisponibilizacao.localeCompare(a.dataDisponibilizacao));
      return { ...p, origens: [...p.origens], partes: [...p.partes], ultimaPublicacao: publicacoes[0]?.dataDisponibilizacao ?? null, publicacoes: publicacoes.slice(0, PUBLICACOES_POR_PROCESSO).map(completa) };
    });
    lista.sort((a, b) => Number(b.confirmado) - Number(a.confirmado) || (b.ultimaPublicacao ?? "").localeCompare(a.ultimaPublicacao ?? "") || a.numeroCnj.localeCompare(b.numeroCnj));
    return { cliente: { id: cliente.id, nome: cliente.nome, documento: cliente.documento }, processos: lista, avisos, diasConsultadosNoDjen: DIAS_DA_BUSCA_NO_DJEN };
  },
});
