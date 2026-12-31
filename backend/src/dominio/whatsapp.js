const MAXIMO_DE_CARACTERES_DA_ENTRADA = 1500;

export const simplificar = (texto) => String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export const apenasDigitos = (texto) => String(texto ?? "").replace(/\D/g, "");

export const chaveDoTelefone = (telefone) => {
  const digitos = apenasDigitos(telefone);
  const nacional = digitos.startsWith("55") && digitos.length >= 12 ? digitos.slice(2) : digitos;
  return nacional.length >= 10 ? `${nacional.slice(0, 2)}${nacional.slice(-8)}` : null;
};

export const extrairMensagens = (carga) => {
  const mensagens = [];
  for (const entrada of Array.isArray(carga?.entry) ? carga.entry : []) {
    for (const mudanca of Array.isArray(entrada?.changes) ? entrada.changes : []) {
      const valor = mudanca?.value ?? {};
      const nomes = new Map((Array.isArray(valor.contacts) ? valor.contacts : []).map((c) => [String(c?.wa_id ?? ""), String(c?.profile?.name ?? "").slice(0, 120)]));
      for (const m of Array.isArray(valor.messages) ? valor.messages : []) {
        const de = apenasDigitos(m?.from);
        if (!de || !m?.id) continue;
        const tipo = m.type === "text" ? "text" : String(m.type ?? "outro");
        mensagens.push({ wamid: String(m.id).slice(0, 120), de, nome: nomes.get(de) || null, tipo, texto: tipo === "text" ? String(m.text?.body ?? "").trim().slice(0, MAXIMO_DE_CARACTERES_DA_ENTRADA) : "" });
      }
    }
  }
  return mensagens;
};

const PALAVRAS_DE_SAIDA = Object.freeze(["parar", "sair", "cancelar", "stop"]);
const PALAVRAS_DE_RETORNO = Object.freeze(["voltar", "iniciar", "comecar"]);

export const classificarComando = (texto) => {
  const t = simplificar(texto);
  if (PALAVRAS_DE_SAIDA.includes(t)) return "sair";
  if (PALAVRAS_DE_RETORNO.includes(t)) return "voltar";
  return null;
};

export const mensagensFixas = (nomeDoEscritorio) =>
  Object.freeze({
    aviso: `Olá! Sou o assistente virtual do escritório ${nomeDoEscritorio}. Posso informar o andamento dos seus processos, mas não substituo a orientação do seu advogado. Para não receber mais mensagens automáticas, envie PARAR.`,
    semCadastro: "Não encontrei este número no cadastro do escritório. Já avisei a nossa equipe, que vai retornar assim que possível.",
    naoTexto: "No momento só consigo ler mensagens de texto. Pode escrever sua dúvida? Se preferir, nossa equipe também poderá ajudar.",
    saida: "Tudo bem, você não receberá mais mensagens automáticas. Se quiser voltar, envie VOLTAR.",
    retorno: "Pronto! Voltei a atender por aqui. Como posso ajudar?",
    limite: "Recebi muitas mensagens em pouco tempo. Aguarde um pouco, por favor, ou nossa equipe falará com você.",
    semIa: "Recebi sua mensagem e já avisei a equipe, que responderá em breve.",
    falha: "Tive um problema para responder agora. Já avisei a equipe, que falará com você em breve.",
  });
