import multer from "multer";

export const criarUpload = ({ armazenamento, limiteBytes }) =>
  multer({
    storage: multer.diskStorage({
      destination: armazenamento.pasta,
      filename: (req, arquivo, cb) => cb(null, armazenamento.gerarNome(arquivo.originalname)),
    }),
    limits: { fileSize: limiteBytes },
  });
