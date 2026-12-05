const CHAVE = "rms_auth";

/** Marca no navegador que o login foi feito (a sessão de verdade é o cookie HttpOnly do servidor). */
export const iniciarSessao = () => sessionStorage.setItem(CHAVE, "1");
export const encerrarSessao = () => sessionStorage.removeItem(CHAVE);
export const haSessao = () => Boolean(sessionStorage.getItem(CHAVE));
