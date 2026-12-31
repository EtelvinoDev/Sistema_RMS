import { useState } from "react";
import FormularioDeCliente from "../components/FormularioDeCliente.jsx";
import PainelDoProcesso from "../components/PainelDoProcesso.jsx";
import JanelaDeModelos from "../components/JanelaDeModelos.jsx";
import ProcessosDoCliente from "../components/ProcessosDoCliente.jsx";
import { useMonitoramento } from "../hooks/useMonitoramento.js";
import { useAcesso } from "../services/acesso.js";
import { useClientes } from "../hooks/useClientes.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { filtrarClientes, formatarDocumento, formatarTelefone } from "../utils/crm.js";
import "../styles/crm.css";

export default function Clientes() {
  useTitulo("Clientes");
  const { clientes, carregando, erro, limparErro, criar, editar, excluir } = useClientes();
  const [janela, setJanela] = useState(null);
  const [busca, setBusca] = useState("");
  const [verificando, setVerificando] = useState(null);
  const [analise, setAnalise] = useState(null);
  const [modelos, setModelos] = useState(null);
  const m = useMonitoramento();
  const { pode } = useAcesso();

  const abrir = (nova) => {
    limparErro();
    setJanela(nova);
  };
  const fechar = () => setJanela(null);

  const remover = async (cliente) => {
    if (window.confirm(`Excluir o cliente "${cliente.nome}"?`) && (await excluir(cliente.id))) fechar();
  };

  const visiveis = filtrarClientes(clientes, busca);

  return (
    <>
      <div className="topo">
        <h1>Clientes</h1>
        <button type="button" className="btn" onClick={() => abrir({})}>Novo cliente</button>
      </div>
      <div className="filtros-quadro">
        <input type="search" placeholder="Buscar por nome, CPF/CNPJ, telefone ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {!janela && erro && <p className="erros">{erro}</p>}
      {carregando ? (
        <p className="vazio">Carregando...</p>
      ) : !visiveis.length ? (
        <p className="vazio">{clientes.length ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado ainda."}</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>{["Nome", "CPF/CNPJ", "Contato", "Oportunidades", "Processos monitorados", "", "", ""].map((titulo) => <th key={titulo}>{titulo}</th>)}</tr>
            </thead>
            <tbody>
              {visiveis.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.nome}</strong>{c.tipo === "pessoa juridica" && <span className="selo-area">PJ</span>}</td>
                  <td>{c.documento ? formatarDocumento(c.documento) : "—"}</td>
                  <td>{[c.telefone && formatarTelefone(c.telefone), c.email].filter(Boolean).join(" · ") || "—"}</td>
                  <td>{c.totalDeOportunidades}</td>
                  <td>{c.totalDeProcessos}</td>
                  <td>{pode("publicacoes") && <button type="button" className="btn pequeno" onClick={() => setVerificando(c)}>Verificar processos</button>}</td>
                  <td><button type="button" className="btn sec pequeno" onClick={() => setModelos(c)}>Documentos</button></td>
                  <td><button type="button" className="btn sec pequeno" onClick={() => abrir({ cliente: c })}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {modelos && <JanelaDeModelos key={modelos.id} cliente={modelos} aoFechar={() => setModelos(null)} />}
      {verificando && <ProcessosDoCliente key={verificando.id} cliente={verificando} aoAnalisar={setAnalise} aoFechar={() => !analise && setVerificando(null)} />}
      {analise && (
        <PainelDoProcesso
          key={analise.numeroCnj}
          numeroCnj={analise.numeroCnj}
          monitorado={m.monitorados.find((x) => x.numeroCnj === analise.numeroCnj)}
          publicacoesExternas={analise.publicacoes}
          ocupado={m.ocupado}
          resumo={m.resumo}
          obter={m.obter}
          aoRevisar={m.revisarMovimentacao}
          aoRevisarTodas={m.revisarTodas}
          aoVerificar={m.verificarUm}
          aoMonitorar={(numeroCnj) => m.cadastrar({ numeroCnj, clienteId: verificando?.id })}
          erroDoServidor={m.erro}
          aoFechar={() => setAnalise(null)}
        />
      )}
      {janela && (
        <FormularioDeCliente
          key={janela.cliente?.id ?? "novo"}
          cliente={janela.cliente}
          aoSalvar={(dados) => (janela.cliente ? editar(janela.cliente.id, dados) : criar(dados))}
          aoExcluir={remover}
          erroDoServidor={erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
