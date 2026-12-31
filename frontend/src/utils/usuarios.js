export const TAMANHO_MINIMO_DA_SENHA = 8;

export const usuarioVazio = () => ({ login: "", senha: "", papel: "funcionario", segmentos: [], ativo: true });

export const camposDoUsuario = (usuario) => ({ login: usuario.login, senha: "", papel: usuario.papel, segmentos: [...usuario.segmentos], ativo: usuario.ativo });

export const alternarSegmento = (segmentos, segmento) => (segmentos.includes(segmento) ? segmentos.filter((s) => s !== segmento) : [...segmentos, segmento]);

export const validarFormularioDeUsuario = (campos, { novo }) => {
  const erros = [];
  if (novo && !campos.login.trim()) erros.push("Informe o nome de usuário.");
  if (novo && campos.senha.length < TAMANHO_MINIMO_DA_SENHA) erros.push(`A senha deve ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`);
  return erros;
};

export const paraEnvioDeUsuario = (campos, { novo }) => {
  const segmentos = campos.papel === "administrador" ? [] : campos.segmentos;
  return novo ? { login: campos.login.trim(), senha: campos.senha, papel: campos.papel, segmentos, ativo: campos.ativo } : { papel: campos.papel, segmentos, ativo: campos.ativo };
};

export const rotulosDosSegmentos = (usuario, segmentos) => (usuario.papel === "administrador" ? ["Todos os segmentos"] : segmentos.filter((s) => usuario.segmentos.includes(s.id)).map((s) => s.rotulo));

export const validarNovaSenha = (senha) => (senha.length < TAMANHO_MINIMO_DA_SENHA ? [`A senha deve ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`] : []);
