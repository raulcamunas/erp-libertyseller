using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows.Automation;

namespace LibertyTracker;

/// <summary>
/// QUÉ HAY DELANTE: la ventana activa, su programa (el nombre que da el propio .exe: «Google Chrome», «Microsoft Excel»)
/// y su título. En un navegador, además, la dirección: se lee de la barra de direcciones con UI Automation (la misma
/// tecnología que usan los lectores de pantalla) en un hilo aparte, para que un navegador lento no frene el contador.
/// </summary>
internal sealed class VentanaActiva : IDisposable
{
    private static readonly HashSet<string> Navegadores = new(StringComparer.OrdinalIgnoreCase)
    {
        "chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "chromium", "arc", "iexplore",
    };

    private sealed class Peticion
    {
        public Peticion(IntPtr hwnd, string titulo)
        {
            Hwnd = hwnd;
            Titulo = titulo;
            Creada = Environment.TickCount64;
        }

        public IntPtr Hwnd { get; }
        public string Titulo { get; }
        public long Creada { get; }
        public volatile string? Resultado;
        public readonly ManualResetEventSlim Hecho = new(false);
    }

    private readonly Dictionary<string, string> _nombres = new(StringComparer.OrdinalIgnoreCase);
    private readonly BlockingCollection<Peticion> _cola = new(new ConcurrentQueue<Peticion>(), 8);
    private readonly Thread _hilo;
    private Peticion? _enCurso;
    private IntPtr _ventana;
    private string? _titulo;
    private string? _url;
    private long _leidaTick;

    public VentanaActiva()
    {
        _hilo = new Thread(BucleUia) { IsBackground = true, Name = "Barra de direcciones" };
        _hilo.Start();
    }

    public PrimerPlano? Leer() => Leer(Win32.GetForegroundWindow());

    /// <summary>Lo mismo con una ventana concreta (la prueba de rendimiento la usa con un Chrome que no está delante).</summary>
    public PrimerPlano? Leer(IntPtr hwnd)
    {
        if (hwnd == IntPtr.Zero) return null;
        Win32.GetWindowThreadProcessId(hwnd, out uint pid);
        string? ruta = Win32.RutaDeProceso(pid);
        if (ruta != null && Path.GetFileName(ruta).Equals("ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase))
        {
            uint hijo = Win32.ProcesoHijoUwp(hwnd, pid);
            if (hijo != 0) ruta = Win32.RutaDeProceso(hijo) ?? ruta;
        }
        string titulo = Win32.Titulo(hwnd);
        string exe = ruta == null ? "" : Path.GetFileNameWithoutExtension(ruta);
        string app = ruta == null ? "Windows" : NombreDe(ruta);
        var plano = new PrimerPlano
        {
            App = Texto.Cortar(app, 120),
            Titulo = Texto.Cortar(Texto.LimpiarTitulo(titulo, app), 300),
        };
        if (Navegadores.Contains(exe))
        {
            string? url = Url(hwnd, titulo);
            if (url != null)
            {
                plano.Url = url;
                plano.Dominio = Texto.DominioDe(url);
            }
        }
        return plano;
    }

    private string NombreDe(string ruta)
    {
        if (_nombres.TryGetValue(ruta, out string? guardado)) return guardado;
        string nombre = Path.GetFileNameWithoutExtension(ruta);
        try
        {
            FileVersionInfo v = FileVersionInfo.GetVersionInfo(ruta);
            string? d = string.IsNullOrWhiteSpace(v.FileDescription) ? v.ProductName : v.FileDescription;
            if (!string.IsNullOrWhiteSpace(d)) nombre = d.Trim();
        }
        catch (Exception)
        {
            // sin descripción: el nombre del .exe
        }
        if (_nombres.Count > 500) _nombres.Clear();
        _nombres[ruta] = nombre;
        return nombre;
    }

    /// <summary>
    /// La dirección de la pestaña de delante. Se vuelve a leer al cambiar de ventana o de título y, si no, cada 5 s.
    /// Al cambiar de página se espera la lectura nueva un momento (casi siempre llega en menos de 100 ms).
    /// </summary>
    private string? Url(IntPtr hwnd, string titulo)
    {
        long ahora = Environment.TickCount64;
        if (_enCurso != null && (_enCurso.Hecho.IsSet || ahora - _enCurso.Creada > 5000)) Recoger();
        bool misma = hwnd == _ventana && titulo == _titulo;
        if (misma && ahora - _leidaTick < 5000) return _url;
        if (_enCurso == null)
        {
            var p = new Peticion(hwnd, titulo);
            if (_cola.TryAdd(p)) _enCurso = p;
        }
        if (!misma && _enCurso != null && _enCurso.Hwnd == hwnd && _enCurso.Titulo == titulo && _enCurso.Hecho.Wait(400)) Recoger();
        return hwnd == _ventana && titulo == _titulo ? _url : null;
    }

    private void Recoger()
    {
        Peticion? p = _enCurso;
        if (p == null) return;
        _enCurso = null;
        bool mismaPagina = p.Hwnd == _ventana && p.Titulo == _titulo;
        _ventana = p.Hwnd;
        _titulo = p.Titulo;
        _leidaTick = Environment.TickCount64;
        string? leida = p.Hecho.IsSet ? p.Resultado : null;
        if (leida != null) _url = leida;
        else if (!mismaPagina) _url = null;
    }

    private void BucleUia()
    {
        var cache = new Dictionary<IntPtr, (AutomationElement? Elemento, long Cuando)>();
        try
        {
            foreach (Peticion p in _cola.GetConsumingEnumerable())
            {
                try
                {
                    p.Resultado = LeerConUia(p.Hwnd, cache);
                }
                catch (Exception)
                {
                    cache.Remove(p.Hwnd);
                }
                finally
                {
                    p.Hecho.Set();
                }
                if (cache.Count > 64) cache.Clear();
            }
        }
        catch (Exception e)
        {
            Registro.Error("Lectura de direcciones", e);
        }
    }

    /// <summary>La barra de direcciones es el primer cuadro de texto de la ventana del navegador (Chrome, Edge, Firefox…).</summary>
    private static string? LeerConUia(IntPtr hwnd, Dictionary<IntPtr, (AutomationElement? Elemento, long Cuando)> cache)
    {
        long ahora = Environment.TickCount64;
        if (!cache.TryGetValue(hwnd, out (AutomationElement? Elemento, long Cuando) c) || (c.Elemento == null && ahora - c.Cuando > 30_000))
        {
            c = (BuscarBarra(AutomationElement.FromHandle(hwnd)), ahora);
            cache[hwnd] = c;
        }
        if (c.Elemento == null) return null;
        try
        {
            if (c.Elemento.TryGetCurrentPattern(ValuePattern.Pattern, out object patron))
            {
                return Texto.NormalizarUrl(((ValuePattern)patron).Current.Value);
            }
        }
        catch (ElementNotAvailableException)
        {
            cache.Remove(hwnd);
        }
        return null;
    }

    /// <summary>
    /// Busca la barra por niveles en la interfaz del navegador SIN entrar nunca en la página (el «Document»): recorrer la
    /// página entera es lento en una web pesada (Seller Central, un Excel en línea) y puede hacer que el navegador active
    /// su modo de accesibilidad completo, que lo frena. Con la barra escondida (pantalla completa) no se encuentra nada en
    /// vez de leer un cuadro de texto de la web. Se busca una vez por ventana; luego solo se lee su valor.
    /// </summary>
    internal static AutomationElement? BuscarBarra(AutomationElement raiz) => BuscarBarra(raiz, out _);

    internal static AutomationElement? BuscarBarra(AutomationElement raiz, out int vistos)
    {
        TreeWalker walker = TreeWalker.ControlViewWalker;
        var cola = new Queue<(AutomationElement Elemento, int Nivel)>();
        cola.Enqueue((raiz, 0));
        vistos = 0;
        while (cola.Count > 0 && vistos < 500)
        {
            (AutomationElement e, int nivel) = cola.Dequeue();
            AutomationElement? hijo = walker.GetFirstChild(e);
            while (hijo != null && vistos < 500)
            {
                vistos++;
                ControlType tipo = hijo.Current.ControlType;
                if (tipo == ControlType.Edit) return hijo;
                if (tipo != ControlType.Document && nivel < 12) cola.Enqueue((hijo, nivel + 1));
                hijo = walker.GetNextSibling(hijo);
            }
        }
        return null;
    }

    public void Dispose()
    {
        try
        {
            _cola.CompleteAdding();
        }
        catch (ObjectDisposedException)
        {
        }
    }
}
