using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

[assembly: AssemblyTitle("Sistema RMS")]
[assembly: AssemblyProduct("Sistema RMS - Gestao de Protocolos")]
[assembly: AssemblyCompany("Roseno, Morais & Sexto Advogados")]
[assembly: AssemblyVersion("1.1.0.0")]

class Iniciar
{
    const int Porta = 3001;
    const uint Info = 0x40, Erro = 0x10, SimNao = 0x24;
    const int Sim = 6;

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int MessageBox(IntPtr janela, string texto, string titulo, uint tipo);

    static int Mensagem(string texto, uint tipo)
    {
        try { return MessageBox(IntPtr.Zero, texto, "Sistema RMS", tipo); }
        catch { Console.WriteLine(texto); return 0; }
    }

    static bool Aberta()
    {
        try
        {
            using (TcpClient c = new TcpClient())
            {
                c.Connect("127.0.0.1", Porta);
                return true;
            }
        }
        catch { return false; }
    }

    static void Abrir()
    {
        try { Process.Start("http://localhost:" + Porta); }
        catch { }
    }

    static int Executar(string comando, string pasta)
    {
        ProcessStartInfo i = new ProcessStartInfo("cmd.exe", "/d /s /c \"" + comando + "\"");
        i.WorkingDirectory = pasta;
        i.UseShellExecute = false;
        i.CreateNoWindow = true;
        using (Process p = Process.Start(i))
        {
            p.WaitForExit();
            return p.ExitCode;
        }
    }

    static string Raiz()
    {
        string pasta = AppDomain.CurrentDomain.BaseDirectory;
        if (Directory.Exists(Path.Combine(pasta, "backend"))) return pasta;
        DirectoryInfo pai = Directory.GetParent(pasta.TrimEnd(Path.DirectorySeparatorChar));
        if (pai != null && Directory.Exists(Path.Combine(pai.FullName, "backend"))) return pai.FullName + Path.DirectorySeparatorChar;
        return pasta;
    }

    static DateTime Data(string arquivo)
    {
        return File.Exists(arquivo) ? File.GetLastWriteTimeUtc(arquivo) : DateTime.MinValue;
    }

    static readonly HashSet<string> PastasIgnoradas = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "node_modules", "dist", "coverage", "testes", "tests", "storage" };

    static DateTime MaisRecente(string caminho)
    {
        if (File.Exists(caminho)) return Data(caminho);
        if (!Directory.Exists(caminho)) return DateTime.MinValue;
        DateTime maior = DateTime.MinValue;
        try
        {
            foreach (string f in Directory.GetFiles(caminho))
            {
                if (f.Contains(".test.")) continue;
                DateTime d = File.GetLastWriteTimeUtc(f);
                if (d > maior) maior = d;
            }
            foreach (string d in Directory.GetDirectories(caminho))
            {
                if (PastasIgnoradas.Contains(Path.GetFileName(d))) continue;
                DateTime m = MaisRecente(d);
                if (m > maior) maior = m;
            }
        }
        catch { }
        return maior;
    }

    static DateTime MaisRecente(string pasta, params string[] itens)
    {
        DateTime maior = DateTime.MinValue;
        foreach (string item in itens)
        {
            DateTime d = MaisRecente(Path.Combine(pasta, item));
            if (d > maior) maior = d;
        }
        return maior;
    }

    static bool Dependencias(string pasta, string nome)
    {
        string modulos = Path.Combine(pasta, "node_modules");
        string marca = Path.Combine(modulos, ".rms-instalado");
        DateTime instalado = DateTime.MinValue;
        if (Directory.Exists(modulos))
        {
            instalado = Data(marca);
            DateTime npm = Data(Path.Combine(modulos, ".package-lock.json"));
            if (npm > instalado) instalado = npm;
        }
        DateTime pacote = MaisRecente(pasta, "package.json", "package-lock.json");
        if (instalado != DateTime.MinValue && pacote <= instalado) return true;

        if (Executar("npm install", pasta) != 0)
        {
            Mensagem("Falha ao executar 'npm install' na pasta " + nome + ".\nAbra o PowerShell nessa pasta e rode 'npm install' para ver o erro.", Erro);
            return false;
        }
        try { File.WriteAllText(marca, DateTime.Now.ToString("s")); } catch { }
        return true;
    }

    static bool Interface(string frontend)
    {
        DateTime gerado = Data(Path.Combine(frontend, "dist", "index.html"));
        DateTime codigo = MaisRecente(frontend, "src", "public", "index.html", "vite.config.js", "package.json", "package-lock.json");
        if (gerado != DateTime.MinValue && codigo <= gerado) return true;

        if (Executar("npm run build", frontend) != 0)
        {
            Mensagem("Falha ao executar 'npm run build' na pasta frontend.\nAbra o PowerShell nessa pasta e rode 'npm run build' para ver o erro.", Erro);
            return false;
        }
        return true;
    }

    static bool Encerrar(string arquivoParar)
    {
        try { File.WriteAllText(arquivoParar, "parar"); } catch { return false; }
        for (int i = 0; i < 60 && Aberta(); i++) Thread.Sleep(500);
        return !Aberta();
    }

    static string FimDoLog(string log, int linhas)
    {
        try
        {
            using (FileStream fs = new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (StreamReader r = new StreamReader(fs, Encoding.UTF8))
            {
                string[] todas = r.ReadToEnd().Replace("\r", "").Split('\n');
                List<string> uteis = new List<string>();
                foreach (string l in todas) if (l.Trim().Length > 0) uteis.Add(l);
                int inicio = Math.Max(0, uteis.Count - linhas);
                return string.Join("\n", uteis.GetRange(inicio, uteis.Count - inicio).ToArray());
            }
        }
        catch { return ""; }
    }

    static void Main()
    {
        string raiz = Raiz();
        string backend = Path.Combine(raiz, "backend");
        string frontend = Path.Combine(raiz, "frontend");
        string dados = Path.Combine(raiz, "dados");
        string pastaDeTrabalho = Directory.Exists(dados) ? dados : backend;
        string arquivoParar = Path.Combine(pastaDeTrabalho, "parar.txt");
        string log = Path.Combine(pastaDeTrabalho, "servidor.log");

        if (!Directory.Exists(backend))
        {
            Mensagem("Pasta 'backend' nao encontrada. Deixe este executavel dentro da pasta do sistema (ou na pasta 'execucao' dela).", Erro);
            return;
        }

        string node = Path.Combine(raiz, "node", "node.exe");
        bool portatil = File.Exists(node);

        if (portatil)
        {
            if (!File.Exists(Path.Combine(frontend, "dist", "index.html")))
            {
                Mensagem("Arquivos do sistema incompletos. Extraia novamente a pasta inteira do arquivo .zip.", Erro);
                return;
            }
        }
        else
        {
            node = "node";
            if (Executar("node --version", backend) != 0)
            {
                Mensagem("Node.js nao encontrado. Instale o Node.js (versao 20.6 ou mais nova) e tente de novo.", Erro);
                return;
            }
            if (!File.Exists(Path.Combine(backend, ".env")))
            {
                Mensagem("Arquivo backend\\.env nao encontrado. Copie o backend\\.env.example para backend\\.env e preencha os dados do banco.", Erro);
                return;
            }

            bool semDist = !File.Exists(Path.Combine(frontend, "dist", "index.html"));
            bool semModulos = !Directory.Exists(Path.Combine(frontend, "node_modules")) || !Directory.Exists(Path.Combine(backend, "node_modules"));
            if (semDist || semModulos)
                Mensagem("Preparando o sistema. Pode levar alguns minutos: clique em OK e aguarde o navegador abrir.", Info);

            if (!Dependencias(backend, "backend")) return;
            if (!Dependencias(frontend, "frontend")) return;
            if (!Interface(frontend)) return;
        }

        if (Aberta())
        {

            DateTime inicio = Data(Path.Combine(backend, "servidor.pid"));
            DateTime codigo = MaisRecente(backend, "src", ".env", "package.json");
            bool desatualizado = inicio != DateTime.MinValue && codigo > inicio;
            if (!desatualizado || Mensagem("O Sistema RMS ja esta aberto, mas o codigo foi atualizado depois disso.\n\nReiniciar agora para usar a versao nova?", SimNao) != Sim)
            {
                Abrir();
                return;
            }
            if (!Encerrar(arquivoParar))
            {
                Mensagem("Nao foi possivel encerrar a versao antiga. Use 'Encerrar Sistema RMS.exe' e abra de novo.", Erro);
                return;
            }
        }

        string comando = "\"" + node + "\" --env-file=.env src/server.js > \"" + log + "\" 2>&1";
        ProcessStartInfo info = new ProcessStartInfo("cmd.exe", "/d /s /c \"" + comando + "\"");
        info.WorkingDirectory = backend;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;

        string mysqld = Path.Combine(raiz, "mysql", "bin", "mysqld.exe");
        if (File.Exists(mysqld))
        {
            info.EnvironmentVariables["MYSQL_EXE"] = mysqld;
            info.EnvironmentVariables["MYSQL_BASE"] = Path.Combine(raiz, "mysql");
            info.EnvironmentVariables["MYSQL_DADOS"] = Path.Combine(dados, "mysql");
            info.EnvironmentVariables["MYSQL_LOG"] = Path.Combine(dados, "mysql-erro.log");
        }
        info.EnvironmentVariables["PARAR_ARQUIVO"] = arquivoParar;

        Process servidor = Process.Start(info);
        for (int i = 0; i < 120 && !Aberta() && !servidor.HasExited; i++) Thread.Sleep(500);

        if (!Aberta())
        {
            string fim = FimDoLog(log, 12);
            string onde = portatil ? "dados\\servidor.log e dados\\mysql-erro.log" : "backend\\servidor.log";
            Mensagem("O sistema nao iniciou." + (fim.Length > 0 ? "\n\nUltimas linhas do registro:\n" + fim : "") + "\n\nRegistro completo em " + onde + ".", Erro);
            return;
        }
        Abrir();
    }
}
