export const criarServicoDeResponsaveis = ({ repos }) => ({
  listar: () => repos.responsaveis.listarNomes(),
});
