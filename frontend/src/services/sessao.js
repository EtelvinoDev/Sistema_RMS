const CHAVE = "rms_auth";

export const iniciarSessao = () => sessionStorage.setItem(CHAVE, "1");
export const encerrarSessao = () => sessionStorage.removeItem(CHAVE);
export const haSessao = () => Boolean(sessionStorage.getItem(CHAVE));
