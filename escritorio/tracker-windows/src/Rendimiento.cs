using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>
/// LibertyTracker.exe --rendimiento salida.txt: CUÁNTO PESA LA APP EN UN ORDENADOR (lo usa GitHub Actions).
///
/// 1 · La app: 60 s haciendo lo mismo que de verdad (leer la ventana cada segundo, el contador, la ventana escondida
///     junto al reloj y una captura cada 20 s; la app real hace una cada 10 min): procesador y memoria.
/// 2 · El navegador: Chrome con una página que cambia sin parar (como Seller Central o un Excel en línea), cada vez uno
///     nuevo, midiendo cuánto procesador gasta según cómo le leamos la dirección. Leerla con UI Automation puede hacer
///     que Chrome encienda su modo de accesibilidad, y eso es lo que pagaría el empleado.
/// 3 · Que la dirección de una web normal se lee bien.
/// </summary>
internal static class Rendimiento
{
    private const string PaginaQueCambia =
        "data:text/html,<title>Panel</title><body style='font-family:sans-serif'><table id=t></table><script>" +
        "const t=document.getElementById('t');for(let r=0;r<60;r++){const f=t.insertRow();for(let c=0;c<12;c++)f.insertCell().textContent='0'}" +
        "setInterval(()=>{for(const c of t.querySelectorAll('td'))c.textContent=(Math.random()*1000).toFixed(2)},200)</script>";

    private static readonly StringBuilder Sb = new();
    private static DateTime _inicio;

    private static void Linea(string s) => Sb.AppendLine(s);

    public static int Ejecutar(string? fichero)
    {
        _inicio = DateTime.Now;
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        int nucleos = Environment.ProcessorCount;
        Linea($"Ordenador de prueba: {nucleos} núcleos, pantalla {SystemInformation.VirtualScreen.Width}×{SystemInformation.VirtualScreen.Height}, {Environment.OSVersion.VersionString}");
        string? chrome = new[]
        {
            @"C:\Program Files\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        }.FirstOrDefault(File.Exists);
        try
        {
            LaApp(nucleos);
            if (chrome == null)
            {
                Linea("Sin Chrome en este Windows: no se mide el navegador");
            }
            else
            {
                Navegador(chrome, nucleos);
                Direccion(chrome);
            }
        }
        catch (Exception e)
        {
            Linea($"FALLA: {e.GetType().Name}: {e.Message}");
        }
        finally
        {
            CerrarNavegadores();
        }
        string texto = Sb.ToString();
        if (fichero != null) File.WriteAllText(fichero, texto);
        else Console.WriteLine(texto);
        return 0;
    }

    private static void LaApp(int nucleos)
    {
        Process yo = Process.GetCurrentProcess();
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
        var tiempos = new List<double>();
        var pesos = new List<int>();
        long pico = 0;
        TimeSpan cpu0 = yo.TotalProcessorTime;
        var reloj = Stopwatch.StartNew();
        contador.Empezar(Reloj.AhoraMs());
        for (int s = 1; s <= 60; s++)
        {
            uint dw = Win32.UltimaEntradaTick();
            Win32.GetCursorPos(out _);
            IntPtr h = Win32.GetForegroundWindow();
            Win32.GetWindowThreadProcessId(h, out uint pid);
            var plano = new PrimerPlano { App = Win32.RutaDeProceso(pid), Titulo = Win32.Titulo(h) };
            contador.Tick(new Muestra { AhoraMs = Reloj.AhoraMs(), Segundos = 1, Entrada = s % 3 == 0, MsDesdeEntrada = Win32.MsDesde(dw), Plano = plano });
            _ = contador.TrabajadoEntre(Reloj.InicioDeHoyMs(), Reloj.InicioDeHoyMs() + 86_400_000);
            if (s % 20 == 0)
            {
                var c = Stopwatch.StartNew();
                Captura cap = Capturador.Tomar(false);
                System.Runtime.GCSettings.LargeObjectHeapCompactionMode = System.Runtime.GCLargeObjectHeapCompactionMode.CompactOnce;
                GC.Collect(2, GCCollectionMode.Forced, true, true);
                tiempos.Add(c.Elapsed.TotalMilliseconds);
                pesos.Add(cap.Grande.Length);
            }
            yo.Refresh();
            pico = Math.Max(pico, yo.WorkingSet64);
            Bombear((int)Math.Max(0, s * 1000L - reloj.ElapsedMilliseconds));
        }
        double cpu = (yo.TotalProcessorTime - cpu0).TotalSeconds / reloj.Elapsed.TotalSeconds;
        yo.Refresh();
        Linea($"App trabajando (60 s, con 3 capturas): {cpu * 100 / nucleos:0.00} % del ordenador ({cpu * 100:0.0} % de un núcleo)");
        Linea($"Memoria de la app: {yo.WorkingSet64 / 1048576} MB ahora, {pico / 1048576} MB como mucho, {memInicio / 1048576} MB al empezar");
        Linea($"Una captura: {tiempos.Average():0} ms de media ({string.Join(", ", tiempos.Select(t => t.ToString("0")))} ms), {pesos.Average() / 1024:0} KB");
    }

    /// <summary>Cada forma de mirar al navegador, con un Chrome nuevo cada vez y la misma página que no para de cambiar.</summary>
    private static void Navegador(string chrome, int nucleos)
    {
        var formas = new (string Nombre, Action<IntPtr, int> Cada_segundo)[]
        {
            ("sin mirarlo", (_, _) => { }),
            ("solo título y programa cada segundo", (h, _) => SoloTitulo(h)),
            ("la app de antes (busca la barra por toda la ventana y la lee cada 5 s)", (h, s) => { SoloTitulo(h); if (s % 5 == 1) LeerViejo(h); }),
            ("la app (barra sin entrar en la página, leída cada 5 s)", (h, s) => { SoloTitulo(h); if (s % 5 == 1) LeerNuevo(h); }),
            ("barra leída una sola vez y luego solo título", (h, s) => { SoloTitulo(h); if (s == 1) LeerNuevo(h); }),
        };
        foreach ((string nombre, Action<IntPtr, int> cada) in formas)
        {
            _cacheViejo = null;
            _cacheNuevo = null;
            string perfil = Path.Combine(Path.GetTempPath(), "lt-nav-" + Guid.NewGuid().ToString("N"));
            DateTime desde = DateTime.Now;
            Abrir(chrome, perfil, PaginaQueCambia);
            IntPtr h = EsperarVentana("Panel", desde, 30_000);
            if (h == IntPtr.Zero)
            {
                Linea($"Chrome · {nombre}: no se ha abierto");
                continue;
            }
            Bombear(8000);
            double cpu0 = CpuNavegador();
            var reloj = Stopwatch.StartNew();
            for (int s = 1; s <= 40; s++)
            {
                try
                {
                    cada(h, s);
                }
                catch (Exception e)
                {
                    Linea($"  ({nombre}: {e.GetType().Name})");
                }
                Bombear((int)Math.Max(0, s * 1000L - reloj.ElapsedMilliseconds));
            }
            double cpu = (CpuNavegador() - cpu0) / reloj.Elapsed.TotalSeconds;
            Linea($"Chrome · {nombre}: {cpu * 100 / nucleos:0.00} % del ordenador, {MemoriaNavegador() / 1048576} MB");
            CerrarNavegadores();
            Bombear(2000);
        }
    }

    private static AutomationElement? _cacheViejo;
    private static AutomationElement? _cacheNuevo;

    private static void SoloTitulo(IntPtr h)
    {
        Win32.GetWindowThreadProcessId(h, out uint pid);
        _ = Win32.RutaDeProceso(pid);
        _ = Win32.Titulo(h);
    }

    private static string? LeerViejo(IntPtr h)
    {
        _cacheViejo ??= AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
        return _cacheViejo != null && _cacheViejo.TryGetCurrentPattern(ValuePattern.Pattern, out object p) ? ((ValuePattern)p).Current.Value : null;
    }

    private static string? LeerNuevo(IntPtr h)
    {
        _cacheNuevo ??= VentanaActiva.BuscarBarra(AutomationElement.FromHandle(h));
        return _cacheNuevo != null && _cacheNuevo.TryGetCurrentPattern(ValuePattern.Pattern, out object p) ? ((ValuePattern)p).Current.Value : null;
    }

    /// <summary>Que la app lee bien la dirección de una web de verdad, como lo hace la app (VentanaActiva).</summary>
    private static void Direccion(string chrome)
    {
        string perfil = Path.Combine(Path.GetTempPath(), "lt-nav-" + Guid.NewGuid().ToString("N"));
        DateTime desde = DateTime.Now;
        Abrir(chrome, perfil, "https://es.wikipedia.org/wiki/Amazon");
        IntPtr h = EsperarVentana("Wikipedia", desde, 30_000);
        if (h == IntPtr.Zero)
        {
            Linea("Dirección: la ventana de Wikipedia no se ha abierto");
            return;
        }
        Bombear(3000);
        var t = Stopwatch.StartNew();
        AutomationElement? barra = VentanaActiva.BuscarBarra(AutomationElement.FromHandle(h), out int vistos);
        Linea($"Barra de direcciones: {(barra == null ? "NO encontrada" : $"«{barra.Current.Name}»")} tras mirar {vistos} elementos en {t.ElapsedMilliseconds} ms");
        using var ventana = new VentanaActiva();
        string? url = null;
        t.Restart();
        while (url == null && t.ElapsedMilliseconds < 8000)
        {
            url = ventana.Leer(h)?.Url;
            Bombear(300);
        }
        Linea(url != null ? $"Dirección leída por la app: {url} (en {t.ElapsedMilliseconds} ms)" : "Dirección leída por la app: NINGUNA");
        if (barra == null) Arbol(AutomationElement.FromHandle(h), 0, 4);
    }

    /// <summary>Si no se encuentra la barra: los primeros niveles de la ventana, para ver dónde está.</summary>
    private static void Arbol(AutomationElement e, int nivel, int max)
    {
        if (nivel > max) return;
        TreeWalker w = TreeWalker.ControlViewWalker;
        AutomationElement? h = w.GetFirstChild(e);
        int n = 0;
        while (h != null && n++ < 12)
        {
            Linea($"  {new string(' ', nivel * 2)}{h.Current.ControlType.ProgrammaticName.Replace("ControlType.", "")} «{Texto.Cortar(h.Current.Name, 40)}»");
            if (h.Current.ControlType != ControlType.Document) Arbol(h, nivel + 1, max);
            h = w.GetNextSibling(h);
        }
    }

    private static void Abrir(string exe, string perfil, string url)
    {
        var info = new ProcessStartInfo(exe) { UseShellExecute = false };
        foreach (string a in new[] { "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-features=Translate", "--new-window", url }) info.ArgumentList.Add(a);
        Process.Start(info);
    }

    private static IntPtr EsperarVentana(string titulo, DateTime desde, int msMax)
    {
        var t = Stopwatch.StartNew();
        while (t.ElapsedMilliseconds < msMax)
        {
            foreach (Process p in Process.GetProcessesByName("chrome"))
            {
                try
                {
                    if (p.StartTime >= desde.AddSeconds(-1) && p.MainWindowHandle != IntPtr.Zero && p.MainWindowTitle.Contains(titulo, StringComparison.OrdinalIgnoreCase)) return p.MainWindowHandle;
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

    private static void CerrarNavegadores()
    {
        foreach (Process p in Process.GetProcessesByName("chrome"))
        {
            try
            {
                if (p.StartTime >= _inicio) p.Kill(true);
            }
            catch (Exception)
            {
                // ya cerrado
            }
        }
    }

    private static double CpuNavegador()
    {
        double total = 0;
        foreach (Process p in Process.GetProcessesByName("chrome"))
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

    private static long MemoriaNavegador()
    {
        long total = 0;
        foreach (Process p in Process.GetProcessesByName("chrome"))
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
}
