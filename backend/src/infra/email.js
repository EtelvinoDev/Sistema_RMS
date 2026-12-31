export const criarEmailer = (config) => {
  const configurado = Boolean(config?.host && config.de && config.para?.length);
  let transporte = null;

  return Object.freeze({
    configurado,
    destinatarios: config?.para ?? [],
    async enviar({ assunto, texto }) {
      if (!configurado) return false;
      if (!transporte) {
        const { default: nodemailer } = await import("nodemailer");
        transporte = nodemailer.createTransport({ host: config.host, port: config.porta, secure: config.porta === 465, auth: config.usuario ? { user: config.usuario, pass: config.senha } : undefined });
      }
      await transporte.sendMail({ from: config.de, to: config.para.join(", "), subject: assunto, text: texto });
      return true;
    },
  });
};
