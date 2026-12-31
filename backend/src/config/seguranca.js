const ENDERECOS_LOCAIS = Object.freeze(["127.0.0.1", "localhost", "::1"]);
const SENHAS_FRACAS = Object.freeze(["admin", "admin123", "123456", "12345678", "senha", "password", "trocar", "mudar123"]);
const TAMANHO_MINIMO_DA_SENHA = 10;

const ehLocal = (endereco) => ENDERECOS_LOCAIS.includes(String(endereco ?? "").toLowerCase());

export const avaliarConfiguracao = (config, env = {}) => {
  const erros = [];
  const avisos = [];
  const hospedado = !ehLocal(config.seguranca?.endereco);

  if (hospedado && !config.seguranca?.https) erros.push("Fora do localhost é obrigatório usar HTTPS (defina HTTPS=true atrás de um proxy com certificado).");
  if (hospedado && !config.seguranca?.confiarNoProxy) avisos.push("Hospedado sem TRUST_PROXY=true: o limite de requisições enxergará o IP do proxy, não o do usuário.");

  const banco = config.banco ?? {};
  const bancoRemoto = !ehLocal(banco.host);
  if (bancoRemoto && !banco.senha) erros.push("O banco de dados remoto exige senha (DB_PASSWORD).");
  if (banco.usuario === "root" && bancoRemoto) erros.push("Não use o usuário root em banco remoto: crie um usuário restrito (database/usuario-restrito.sql).");
  if (banco.usuario === "root" && !bancoRemoto) avisos.push("O sistema usa o root do MySQL local. Rode `npm run db:restringir` para criar um usuário com privilégios mínimos.");
  if (!banco.senha && !bancoRemoto) avisos.push("O banco local está sem senha: só o próprio computador alcança a porta, mas defina DB_PASSWORD ao hospedar.");

  const zap = config.whatsapp ?? {};
  if (zap.token && (!zap.segredoDoApp || !zap.tokenDeVerificacao || !zap.numeroId)) erros.push("WhatsApp incompleto: defina WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN (o webhook só aceita mensagens assinadas pela Meta).");
  if (zap.tokenDeVerificacao && zap.tokenDeVerificacao.length < 16) erros.push("WHATSAPP_VERIFY_TOKEN deve ter ao menos 16 caracteres.");

  const senhaDoAdmin = env.ADMIN_SENHA ?? "";
  if (senhaDoAdmin && (senhaDoAdmin.length < TAMANHO_MINIMO_DA_SENHA || SENHAS_FRACAS.includes(senhaDoAdmin.toLowerCase()))) {
    (hospedado ? erros : avisos).push(`ADMIN_SENHA é fraca: use ao menos ${TAMANHO_MINIMO_DA_SENHA} caracteres e evite senhas comuns.`);
  }
  if (hospedado && config.integracao?.token && config.integracao.token.length < 24) erros.push("INTEGRACAO_TOKEN deve ter ao menos 24 caracteres.");
  return { erros, avisos };
};

export const exigirConfiguracaoSegura = (config, env, registrar = console.warn) => {
  const { erros, avisos } = avaliarConfiguracao(config, env);
  for (const aviso of avisos) registrar(`Aviso de segurança: ${aviso}`);
  if (erros.length) throw new Error(`Configuração insegura:\n- ${erros.join("\n- ")}`);
};
