CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  login VARCHAR(60) NOT NULL UNIQUE,
  senha_hash VARCHAR(100) NOT NULL,
  papel ENUM('administrador','funcionario') NOT NULL DEFAULT 'funcionario',
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS usuario_segmentos (
  usuario_id INT UNSIGNED NOT NULL,
  segmento VARCHAR(30) NOT NULL,
  PRIMARY KEY (usuario_id, segmento),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  numero_protocolo VARCHAR(50) NOT NULL UNIQUE,
  titulo VARCHAR(255) NOT NULL,
  partes TEXT NULL,
  descricao TEXT NULL,
  status ENUM('em aberto','deferido','arquivado') NOT NULL DEFAULT 'em aberto',
  data_movimentacao DATE NULL,
  prazo_entrega DATE NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  salvo_em DATETIME(3) NOT NULL,
  ultimo_acesso DATETIME(3) NULL,
  editado_por VARCHAR(60) NULL,
  INDEX idx_status (status),
  INDEX idx_prazo (prazo_entrega)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS responsaveis (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL UNIQUE,
  cor_etiqueta VARCHAR(20) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processo_responsaveis (
  processo_id INT UNSIGNED NOT NULL,
  responsavel_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (processo_id, responsavel_id),
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE,
  FOREIGN KEY (responsavel_id) REFERENCES responsaveis(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS documentos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id INT UNSIGNED NOT NULL,
  nome VARCHAR(255) NOT NULL,
  tipo VARCHAR(150) NULL,
  caminho VARCHAR(255) NOT NULL,
  origem VARCHAR(20) NOT NULL DEFAULT 'local',
  incluido_em DATETIME(3) NOT NULL,
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS historico (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id INT UNSIGNED NOT NULL,
  acao VARCHAR(60) NOT NULL,
  campos_alterados TEXT NULL,
  data_hora DATETIME(3) NOT NULL,
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS acessos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id INT UNSIGNED NOT NULL,
  data_hora DATETIME(3) NOT NULL,
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notificacoes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id INT UNSIGNED NOT NULL,
  prazo_referencia DATE NOT NULL,
  criada_em DATETIME(3) NOT NULL,
  lida_em DATETIME(3) NULL,
  UNIQUE KEY uq_notificacao (processo_id, prazo_referencia),
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tarefas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(255) NOT NULL,
  descricao TEXT NULL,
  status ENUM('a fazer','em andamento','concluida') NOT NULL DEFAULT 'a fazer',
  prazo DATE NOT NULL,
  processo_id INT UNSIGNED NULL,
  posicao INT UNSIGNED NOT NULL DEFAULT 0,
  criada_em DATETIME(3) NOT NULL,
  atualizada_em DATETIME(3) NOT NULL,
  concluida_em DATETIME(3) NULL,
  INDEX idx_tarefa_coluna (status, posicao),
  INDEX idx_tarefa_prazo (prazo),
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tarefa_responsaveis (
  tarefa_id INT UNSIGNED NOT NULL,
  responsavel_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (tarefa_id, responsavel_id),
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE,
  FOREIGN KEY (responsavel_id) REFERENCES responsaveis(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tarefa_etapas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tarefa_id INT UNSIGNED NOT NULL,
  texto VARCHAR(255) NOT NULL,
  concluida TINYINT(1) NOT NULL DEFAULT 0,
  posicao INT UNSIGNED NOT NULL DEFAULT 0,
  INDEX idx_etapa_tarefa (tarefa_id, posicao),
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tarefa_comentarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tarefa_id INT UNSIGNED NOT NULL,
  autor VARCHAR(60) NOT NULL,
  texto TEXT NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  INDEX idx_comentario_tarefa (tarefa_id, criado_em),
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notificacoes_tarefas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tarefa_id INT UNSIGNED NOT NULL,
  prazo_referencia DATE NOT NULL,
  criada_em DATETIME(3) NOT NULL,
  lida_em DATETIME(3) NULL,
  UNIQUE KEY uq_notificacao_tarefa (tarefa_id, prazo_referencia),
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processo_financeiro (
  processo_id INT UNSIGNED NOT NULL PRIMARY KEY,
  valor_contratado_centavos BIGINT UNSIGNED NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL,
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS despesas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id INT UNSIGNED NOT NULL,
  descricao VARCHAR(255) NOT NULL,
  categoria VARCHAR(60) NOT NULL,
  valor_centavos BIGINT UNSIGNED NOT NULL,
  data DATE NOT NULL,
  situacao ENUM('pendente','paga') NOT NULL DEFAULT 'pendente',
  criada_em DATETIME(3) NOT NULL,
  atualizada_em DATETIME(3) NOT NULL,
  INDEX idx_despesa_processo (processo_id, data),
  INDEX idx_despesa_data (data),
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clientes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  tipo ENUM('pessoa fisica','pessoa juridica') NOT NULL DEFAULT 'pessoa fisica',
  documento VARCHAR(14) NULL,
  email VARCHAR(150) NULL,
  telefone VARCHAR(20) NULL,
  observacoes TEXT NULL,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_cliente_documento (documento),
  INDEX idx_cliente_nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS oportunidades (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT UNSIGNED NOT NULL,
  titulo VARCHAR(255) NOT NULL,
  area VARCHAR(40) NOT NULL,
  etapa ENUM('novo contato','em atendimento','proposta enviada','contratado','perdido') NOT NULL DEFAULT 'novo contato',
  origem VARCHAR(60) NULL,
  valor_estimado_centavos BIGINT UNSIGNED NULL,
  responsavel VARCHAR(100) NULL,
  observacoes TEXT NULL,
  criada_em DATETIME(3) NOT NULL,
  atualizada_em DATETIME(3) NOT NULL,
  fechada_em DATETIME(3) NULL,
  INDEX idx_oportunidade_etapa (etapa, atualizada_em),
  FOREIGN KEY (cliente_id) REFERENCES clientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processos_monitorados (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  numero_cnj CHAR(20) NOT NULL,
  tribunal VARCHAR(20) NOT NULL,
  apelido VARCHAR(150) NULL,
  cliente_id INT UNSIGNED NULL,
  processo_id INT UNSIGNED NULL,
  responsavel VARCHAR(100) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  classe VARCHAR(255) NULL,
  orgao_julgador VARCHAR(255) NULL,
  ultima_consulta_em DATETIME(3) NULL,
  ultimo_erro VARCHAR(255) NULL,
  criado_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_monitorado_numero (numero_cnj),
  FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
  FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS movimentacoes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  monitorado_id INT UNSIGNED NOT NULL,
  assinatura CHAR(64) NOT NULL,
  grau VARCHAR(10) NULL,
  codigo INT NULL,
  nome VARCHAR(255) NOT NULL,
  complementos TEXT NULL,
  data_hora DATETIME(3) NOT NULL,
  resumo TEXT NULL,
  classificacao VARCHAR(40) NULL,
  revisada_em DATETIME(3) NULL,
  tarefa_id INT UNSIGNED NULL,
  registrada_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_movimentacao (monitorado_id, assinatura),
  INDEX idx_movimentacao_data (monitorado_id, data_hora),
  FOREIGN KEY (monitorado_id) REFERENCES processos_monitorados(id) ON DELETE CASCADE,
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS advogados_monitorados (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  numero_oab VARCHAR(12) NOT NULL,
  uf_oab CHAR(2) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  ultima_consulta_em DATETIME(3) NULL,
  ultimo_erro VARCHAR(255) NULL,
  criado_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_advogado_oab (numero_oab, uf_oab)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS publicacoes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  advogado_id INT UNSIGNED NULL,
  assinatura CHAR(64) NOT NULL,
  numero_cnj CHAR(20) NULL,
  tribunal VARCHAR(20) NULL,
  orgao VARCHAR(255) NULL,
  classe VARCHAR(255) NULL,
  tipo VARCHAR(100) NULL,
  data_disponibilizacao DATE NOT NULL,
  texto MEDIUMTEXT NULL,
  link VARCHAR(500) NULL,
  resumo TEXT NULL,
  classificacao VARCHAR(40) NULL,
  revisada_em DATETIME(3) NULL,
  tarefa_id INT UNSIGNED NULL,
  registrada_em DATETIME(3) NOT NULL,
  meio VARCHAR(100) NULL,
  partes TEXT NULL,
  advogados TEXT NULL,
  notificacao_lida_em DATETIME(3) NULL,
  UNIQUE KEY uq_publicacao (assinatura),
  INDEX idx_publicacao_data (data_disponibilizacao),
  INDEX idx_publicacao_numero (numero_cnj),
  FOREIGN KEY (advogado_id) REFERENCES advogados_monitorados(id) ON DELETE SET NULL,
  FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS alertas_prazo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  publicacao_id INT UNSIGNED NOT NULL,
  limiar TINYINT NOT NULL,
  prazo_final DATE NOT NULL,
  providencia VARCHAR(200) NOT NULL,
  numero_cnj CHAR(20) NULL,
  criado_em DATETIME(3) NOT NULL,
  lida_em DATETIME(3) NULL,
  email_enviado_em DATETIME(3) NULL,
  UNIQUE KEY uq_alerta_prazo (publicacao_id, limiar),
  FOREIGN KEY (publicacao_id) REFERENCES publicacoes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS compromissos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(150) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  data DATE NOT NULL,
  hora CHAR(5) NULL,
  local_do_compromisso VARCHAR(200) NULL,
  numero_cnj CHAR(20) NULL,
  processo_id INT UNSIGNED NULL,
  observacoes TEXT NULL,
  criado_em DATETIME(3) NOT NULL,
  INDEX idx_compromisso_data (data)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS whatsapp_conversas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  telefone VARCHAR(20) NOT NULL,
  cliente_id INT UNSIGNED NULL,
  nome_perfil VARCHAR(120) NULL,
  modo VARCHAR(10) NOT NULL DEFAULT 'ia',
  aguardando_atendente TINYINT(1) NOT NULL DEFAULT 0,
  motivo VARCHAR(255) NULL,
  optout TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_whatsapp_telefone (telefone),
  FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS whatsapp_mensagens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversa_id INT UNSIGNED NOT NULL,
  wamid VARCHAR(120) NULL,
  direcao VARCHAR(10) NOT NULL,
  autor VARCHAR(60) NOT NULL,
  texto TEXT NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  UNIQUE KEY uq_whatsapp_wamid (wamid),
  INDEX idx_whatsapp_conversa (conversa_id, id),
  FOREIGN KEY (conversa_id) REFERENCES whatsapp_conversas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
