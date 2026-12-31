export const assincrono = (manipulador) => (req, res, next) => Promise.resolve(manipulador(req, res, next)).catch(next);
