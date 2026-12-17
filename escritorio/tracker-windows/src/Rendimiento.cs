using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>
/// LibertyTracker.exe --rendimiento salida.txt: CUÁNTO PESA LA APP EN UN ORDENADOR (lo usa GitHub Actions).
///
/// Abre Chrome con una página que cambia sin parar (como Seller Central o un Excel en línea), mide 20 s cuánto
/// procesador gasta Chrome solo y luego hace 60 s lo mismo que la app trabajando: leer la ventana cada segundo, la
/// dirección cada 5 s, el contador, la ventana escondida junto al reloj y una captura cada 20 s (la app real, una cada
/// 10 min). Apunta el procesador y la memoria de la app, lo que tarda una captura y si Chrome gasta más por culpa nuestra.
/// </summary>
internal static class Rendimiento
{
    private const string PaginaQueCambia =
        "data:text/html,<title>Panel</title><body style='font-family:sans-serif'><table id=t></table><script>" +
        "const t=document.getElementById('t');for(let r=0;r<60;r++){const f=t.insertRow();for(let c=0;c<12;c++)f.insertCell().textContent='0'}" +
        "setInterval(()=>{for(const c of t.querySelectorAll('td'))c.textContent=(Math.random()*1000).toFixed(2)},200)</script>";

    public static int Ejecutar(string? fichero)
    {
        var sb = new StringBuilder();
        void Linea(string s) => sb.AppendLine(s);
        DateTime inicio = DateTime.Now;
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        int nucleos = Environment.ProcessorCount;
        Linea($"Ordenador de prueba: {nucleos} núcleos, pantalla {SystemInformation.VirtualScreen.Width}×{SystemInformation.VirtualScreen.Height}, {Environment.OSVersion.VersionString}");

        string? chrome = new[]
        {
            @"C:\Program Files\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        }.FirstOrDefault(File.Exists);
        string perfil = Path.Combine(Path.GetTempPath(), "lt-navegador-" + Guid.NewGuid().ToString("N"));
        string nombreProceso = chrome == null ? "chrome" : Path.GetFileNameWithoutExtension(chrome);
        IntPtr hwnd = IntPtr.Zero;
        try
        {
            if (chrome != null)
            {
                Abrir(chrome, perfil, PaginaQueCambia);
                hwnd = EsperarVentana(nombreProceso, "Panel", 30_000);
                Thread.Sleep(5000);
            }
            Linea(hwnd == IntPtr.Zero ? "Navegador: no se ha podido abrir (se mide solo la app)" : $"Navegador: {Path.GetFileName(chrome)} con una tabla de 720 celdas que cambia 5 veces por segundo");

            // 1 · El navegador solo, sin que la app lo mire
            (double cpuSoloNav, long memNavAntes) = MedirNavegador(nombreProceso, 20_000);
            Linea($"Navegador solo (20 s): {Pct(cpuSoloNav, nucleos)} del ordenador, {memNavAntes / 1048576} MB");

            // 2 · La app trabajando 60 s
            Process yo = Process.GetCurrentProcess();
            using var ventana = new VentanaActiva();
            var contador = new Contador();
            var estado = new EstadoUi { EnMarcha = true, HoySeg = 3600, ActividadHora = 70, Ajustes = new Ajustes() };
            using var formulario = new FormularioPrincipal(new Sesion { Nombre = "Prueba", Id = "x", Token = "x" }, () => estado);
            formulario.StartPosition = FormStartPosition.Manual;
            formulario.Location = new Point(-4000, -4000);
            formulario.ShowInTaskbar = false;
            formulario.Show();
            formulario.Hide(); // como la app de verdad: escondida junto al reloj
            Bombear(500);
            GC.Collect();
            yo.Refresh();
            long memInicio = yo.WorkingSet64;

            var tiemposCaptura = new List<double>();
            var pesosCaptura = new List<int>();
            string? urlLeida = null;
            double cpuNav0 = CpuNavegador(nombreProceso);
            TimeSpan cpu0 = yo.TotalProcessorTime;
            var reloj = Stopwatch.StartNew();
            long picoMemoria = 0;
            contador.Empezar(Reloj.AhoraMs());
            for (int s = 1; s <= 60; s++)
            {
                uint dw = Win32.UltimaEntradaTick();
                Win32.GetCursorPos(out _);
                PrimerPlano? p = ventana.Leer(hwnd);
                urlLeida ??= p?.Url;
                contador.Tick(new Muestra { AhoraMs = Reloj.AhoraMs(), Segundos = 1, Entrada = s % 3 == 0, MsDesdeEntrada = Win32.MsDesde(dw), Plano = p });
                _ = contador.TrabajadoEntre(Reloj.InicioDeHoyMs(), Reloj.InicioDeHoyMs() + 86_400_000);
                if (s % 20 == 0)
                {
                    var c = Stopwatch.StartNew();
                    Captura cap = Capturador.Tomar(false);
                    System.Runtime.GCSettings.LargeObjectHeapCompactionMode = System.Runtime.GCLargeObjectHeapCompactionMode.CompactOnce;
                    GC.Collect(2, GCCollectionMode.Forced, true, true);
                    tiemposCaptura.Add(c.Elapsed.TotalMilliseconds);
                    pesosCaptura.Add(cap.Grande.Length);
                }
                yo.Refresh();
                picoMemoria = Math.Max(picoMemoria, yo.WorkingSet64);
                Bombear((int)Math.Max(0, s * 1000L - reloj.ElapsedMilliseconds));
            }
            double segundos = reloj.Elapsed.TotalSeconds;
            double cpuApp = (yo.TotalProcessorTime - cpu0).TotalSeconds / segundos;
            double cpuNavConApp = (CpuNavegador(nombreProceso) - cpuNav0) / segundos;
            yo.Refresh();
            long memNavDespues = MemoriaNavegador(nombreProceso);

            Linea($"App trabajando (60 s, con 3 capturas): {Pct(cpuApp, nucleos)} del ordenador ({cpuApp * 100:0.0} % de un núcleo)");
            Linea($"Memoria de la app: {yo.WorkingSet64 / 1048576} MB ahora, {picoMemoria / 1048576} MB como mucho, {memInicio / 1048576} MB al empezar");
            if (tiemposCaptura.Count > 0)
            {
                Linea($"Una captura: {tiemposCaptura.Average():0} ms de media ({string.Join(", ", tiemposCaptura.Select(t => t.ToString("0")))} ms), {pesosCaptura.Average() / 1024:0} KB");
            }
            if (hwnd != IntPtr.Zero)
            {
                Linea($"Navegador mientras la app lo mira: {Pct(cpuNavConApp, nucleos)} del ordenador (solo: {Pct(cpuSoloNav, nucleos)}), {memNavDespues / 1048576} MB (antes {memNavAntes / 1048576} MB)");
                Linea($"Diferencia en el navegador: {(cpuNavConApp - cpuSoloNav) * 100 / nucleos:+0.00;-0.00} % del ordenador, {(memNavDespues - memNavAntes) / 1048576:+0;-0} MB");
            }

            // 3 · ¿Lee bien la dirección de una web normal?
            if (chrome != null)
            {
                Abrir(chrome, perfil, "https://es.wikipedia.org/wiki/Amazon");
                IntPtr hwnd2 = EsperarVentana(nombreProceso, "Wikipedia", 30_000);
                string? url = null;
                var t = Stopwatch.StartNew();
                while (hwnd2 != IntPtr.Zero && url == null && t.ElapsedMilliseconds < 8000)
                {
                    url = ventana.Leer(hwnd2)?.Url;
                    Bombear(300);
                }
                Linea(url != null ? $"Dirección leída: {url} (en {t.ElapsedMilliseconds} ms)" : "Dirección leída: NINGUNA");
            }
        }
        catch (Exception e)
        {
            Linea($"FALLA: {e.GetType().Name}: {e.Message}");
        }
        finally
        {
            // solo los que ha abierto esta prueba
            foreach (Process p in Process.GetProcessesByName(nombreProceso))
            {
                try
                {
                    if (p.StartTime >= inicio) p.Kill(true);
                }
                catch (Exception)
                {
                    // ya cerrado
                }
            }
        }

        string texto = sb.ToString();
        if (fichero != null) File.WriteAllText(fichero, texto);
        else Console.WriteLine(texto);
        return 0;
    }

    private static void Abrir(string exe, string perfil, string url)
    {
        var info = new ProcessStartInfo(exe) { UseShellExecute = false };
        foreach (string a in new[] { "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-features=Translate", "--new-window", url }) info.ArgumentList.Add(a);
        Process.Start(info);
    }

    private static IntPtr EsperarVentana(string proceso, string titulo, int msMax)
    {
        var t = Stopwatch.StartNew();
        while (t.ElapsedMilliseconds < msMax)
        {
            foreach (Process p in Process.GetProcessesByName(proceso))
            {
                try
                {
                    if (p.MainWindowHandle != IntPtr.Zero && p.MainWindowTitle.Contains(titulo, StringComparison.OrdinalIgnoreCase)) return p.MainWindowHandle;
                }
                catch (Exception)
                {
                    // se ha cerrado
                }
            }
            Bombear(500);
        }
        return IntPtr.Zero;
    }

    private static (double Cpu, long Memoria) MedirNavegador(string proceso, int ms)
    {
        double antes = CpuNavegador(proceso);
        var t = Stopwatch.StartNew();
        Bombear(ms);
        return ((CpuNavegador(proceso) - antes) / t.Elapsed.TotalSeconds, MemoriaNavegador(proceso));
    }

    private static double CpuNavegador(string proceso)
    {
        double total = 0;
        foreach (Process p in Process.GetProcessesByName(proceso))
        {
            try
            {
                total += p.TotalProcessorTime.TotalSeconds;
            }
            catch (Exception)
            {
                // se ha cerrado
            }
        }
        return total;
    }

    private static long MemoriaNavegador(string proceso)
    {
        long total = 0;
        foreach (Process p in Process.GetProcessesByName(proceso))
        {
            try
            {
                total += p.PrivateMemorySize64;
            }
            catch (Exception)
            {
                // se ha cerrado
            }
        }
        return total;
    }

    /// <summary>Esperar sin parar la cola de mensajes de Windows (los temporizadores de la ventana siguen vivos, como en la app).</summary>
    private static void Bombear(int ms)
    {
        var t = Stopwatch.StartNew();
        while (t.ElapsedMilliseconds < Math.Max(0, ms))
        {
            Application.DoEvents();
            Thread.Sleep(20);
        }
    }

    private static string Pct(double nucleosUsados, int nucleos) => $"{nucleosUsados * 100 / nucleos:0.00} %";
}
