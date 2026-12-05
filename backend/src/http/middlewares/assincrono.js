/** Encaminha erros de handlers assíncronos para o middleware de erros do Express. */
export const assincrono = (manipulador) => (req, res, next) => Promise.resolve(manipulador(req, res, next)).catch(next);
