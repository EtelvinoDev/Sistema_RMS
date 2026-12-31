import { useTitulo } from "../hooks/useTitulo.js";

export default function SemAcesso() {
  useTitulo("Sem acesso");
  return (
    <>
      <h1>Sua conta ainda não tem acesso a nenhuma área</h1>
      <p className="dica">Peça ao administrador do sistema para liberar os segmentos de que você precisa. Assim que ele liberar, as áreas aparecem no menu ao navegar ou ao recarregar a página.</p>
    </>
  );
}
