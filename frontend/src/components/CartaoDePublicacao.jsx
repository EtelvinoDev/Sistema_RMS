import { formatarNumeroCnj, ROTULOS_DE_CLASSIFICACAO } from "../utils/crm.js";
import { formatarDia, linkSeguro, oQueEstaSendoPedido } from "../utils/publicacoes.js";

export default function CartaoDePublicacao({ publicacao, aoRevisar }) {
  const link = linkSeguro(publicacao.link);
  const nova = !publicacao.revisadaEm;
  const pedidos = oQueEstaSendoPedido(publicacao.texto);
  const advogados = publicacao.advogados?.length ? publicacao.advogados : publicacao.advogadoNome ? [publicacao.advogadoNome] : [];

  return (
    <li className={`cartao-publicacao${nova ? " nova" : ""}`}>
      <div className="linha-do-tempo-topo">
        <strong className="publicacao-processo">{publicacao.numeroCnj ? `Processo ${formatarNumeroCnj(publicacao.numeroCnj)}` : publicacao.tipo ?? "Publicação"}</strong>
        {publicacao.tribunal && <span className="selo-area">{publicacao.tribunal.toUpperCase()}</span>}
        {publicacao.classificacao && <span className="selo-area">{ROTULOS_DE_CLASSIFICACAO[publicacao.classificacao] ?? publicacao.classificacao}</span>}
        {nova && <span className="selo-nova">Nova</span>}
      </div>
      <div className="publicacao-corpo">
        <dl className="publicacao-dados">
          {publicacao.orgao && <><dt>Órgão:</dt><dd>{publicacao.orgao}</dd></>}
          <dt>Data de disponibilização:</dt><dd>{formatarDia(publicacao.dataDisponibilizacao)}</dd>
          {publicacao.tipo && <><dt>Tipo de comunicação:</dt><dd>{publicacao.tipo}</dd></>}
          {publicacao.meio && <><dt>Meio:</dt><dd>{publicacao.meio}</dd></>}
          {link && <><dt>Inteiro teor:</dt><dd><a href={link} target="_blank" rel="noopener noreferrer">Clique aqui</a></dd></>}
          {publicacao.partes?.length > 0 && <><dt>Parte(s):</dt><dd><ul>{publicacao.partes.map((p) => <li key={p}>{p}</li>)}</ul></dd></>}
          {advogados.length > 0 && <><dt>Advogado(s):</dt><dd><ul>{advogados.map((a) => <li key={a}>{a}</li>)}</ul></dd></>}
        </dl>
        <div className="publicacao-teor">
          {pedidos.length > 0 && (
            <div className="resumo-ia">
              <span>O que está sendo pedido</span>
              {pedidos.map((frase) => <p key={frase}>{frase}</p>)}
            </div>
          )}
          <p className="texto-da-publicacao">{publicacao.texto}</p>
          {publicacao.resumo && <p className="resumo-ia"><span>Resumo da IA</span>{publicacao.resumo}</p>}
        </div>
      </div>
      <div className="acoes">
        {link && <a className="btn sec pequeno" href={link} target="_blank" rel="noopener noreferrer">Abrir no tribunal</a>}
        {nova && <button type="button" className="btn sec pequeno" onClick={() => aoRevisar(publicacao.id)}>Marcar como revisada</button>}
      </div>
    </li>
  );
}
