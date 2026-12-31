import { Navigate } from "react-router-dom";
import { useAcesso } from "../services/acesso.js";
import { primeiraTelaPermitida } from "../utils/acesso.js";

export default function RotaDeSegmento({ segmento, administrador = false, children }) {
  const { acesso, pode } = useAcesso();
  const permitido = administrador ? Boolean(acesso?.administrador) : pode(segmento);
  return permitido ? children : <Navigate to={primeiraTelaPermitida(acesso)} replace />;
}
