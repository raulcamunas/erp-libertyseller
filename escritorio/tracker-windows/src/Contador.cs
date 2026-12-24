using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;

namespace LibertyTracker;

/// <summary>Lo que la persona tiene delante: el programa, el título de la ventana y, en un navegador, la web.</summary>
internal sealed class PrimerPlano
{
    public string? App { get; set; }
    public string? Titulo { get; set; }
    public string? Dominio { get; set; }
    public string? Url { get; set; }
    public string Clave => $"{App}\u0001{Dominio}\u0001{Titulo}";
}

/// <summary>Una muestra de un segundo (o de lo que haya pasado desde la anterior).</summary>
internal struct Muestra
{
    public long AhoraMs;
    public double Segundos;
    /// <summary>Hubo teclado o ratón desde la muestra anterior.</summary>
    public bool Entrada;
    /// <summary>Esa entrada movió el ratón (si no, cuenta como teclado).</summary>
    public bool Raton;
    public double Px;
    /// <summary>Milisegundos desde la última pulsación o movimiento (GetLastInputInfo).</summary>
    public long MsDesdeEntrada;
    public bool Bloqueado;
    public PrimerPlano? Plano;
}

internal sealed class Minuto
{
    public long Ms;
    public double S, A, T, R, I, Px;
    /// <summary>
    /// Segundos de un rato inactivo que acabó con el contador parado solo (una hora sin tocar nada): no salen en el contador
    /// que ve la persona. No se manda al ERP (allí ya va como inactivo).
    /// </summary>
    public double F;
    /// <summary>Segundos trabajados con cada programa (o web) delante: el que más, es el del minuto.</summary>
    public readonly Dictionary<string, double> Apps = new();
    public int Version = 1;
    public int VersionEnviada;

    public bool Pendiente => Version != VersionEnviada;

    public (string? App, string? Dominio) Principal()
    {
        string? mejor = null;
        double max = 0;
        foreach (KeyValuePair<string, double> kv in Apps)
        {
            if (kv.Value > max)
            {
                max = kv.Value;
                mejor = kv.Key;
            }
        }
        if (mejor == null) return (null, null);
        int i = mejor.IndexOf('\u0001');
        if (i < 0) return (mejor, null);
        return (mejor.Substring(0, i), i == mejor.Length - 1 ? null : mejor.Substring(i + 1));
    }

    public static string ClaveApp(string app, string? dominio) => dominio == null ? app : app + "\u0001" + dominio;
}

/// <summary>Un rato seguido con el mismo programa, la misma web y el mismo título (como mucho 5 minutos).</summary>
internal sealed class Uso
{
    public long Inicio { get; set; }
    public long Fin { get; set; }
    public string App { get; set; } = "";
    public string? Titulo { get; set; }
    public string? Dominio { get; set; }
    public string? Url { get; set; }

    [JsonIgnore]
    public string Clave => $"{App}\u0001{Dominio}\u0001{Titulo}";

    public Uso Copia() => new() { Inicio = Inicio, Fin = Fin, App = App, Titulo = Titulo, Dominio = Dominio, Url = Url };
}

internal sealed class MinutoGuardado
{
    public long M { get; set; }
    public double S { get; set; }
    public double A { get; set; }
    public double T { get; set; }
    public double R { get; set; }
    public double I { get; set; }
    public double Px { get; set; }
    public double F { get; set; }
    public string? App { get; set; }
    public string? Dom { get; set; }
    public bool Pendiente { get; set; }
}

/// <summary>Lo que se guarda en disco para no perder nada si se cierra la app o se apaga el ordenador.</summary>
internal sealed class EstadoGuardado
{
    public string Usuario { get; set; } = "";
    public bool EnMarcha { get; set; }
    public long UltimoTickMs { get; set; }
    public List<MinutoGuardado> Minutos { get; set; } = new();
    public List<Uso> Usos { get; set; } = new();
}

/// <summary>
/// EL CONTADOR (lógica pura, sin Windows: se prueba con --pruebas).
///
/// Cada segundo con el contador en marcha suma a su minuto: segundos (S), con teclado o ratón (A = T + R), inactivos (I)
/// y lo que se movió el ratón (Px). Cuando pasan los minutos de inactividad sin tocar nada (o se bloquea el ordenador),
/// lo contado DESDE LA ÚLTIMA ENTRADA pasa a inactivo, también hacia atrás, y los «usos» se cortan en ese momento.
/// Por eso un uso solo se manda cuando ya no puede cambiar (acaba antes de la última entrada) y los minutos se vuelven
/// a mandar si cambian (el ERP los guarda con upsert).
/// Tras una hora seguida inactivo, el contador se para solo.
/// La persona ve `ContadoEntre` (todo menos esa hora); el ERP recibe S e I y es allí donde se ve la inactividad.
/// </summary>
internal sealed class Contador
{
    public const long MaxUsoMs = 300_000;
    public const long MinUsoMs = 2_000;
    public const long PararTrasInactivoMs = 60 * 60_000;
    public const long ReanudarSiParadoMenosDeMs = 10 * 60_000;

    private readonly SortedDictionary<long, Minuto> _minutos = new();
    private readonly List<Uso> _usos = new();
    private Uso? _abierto;

    public int InactivoTrasSeg { get; set; } = 300;
    public bool EnMarcha { get; private set; }
    public bool Inactivo { get; private set; }
    public bool ParadoPorInactividad { get; private set; }
    public long EnMarchaDesdeMs { get; private set; }
    public long InactivoDesdeMs { get; private set; }
    public long UltimaEntradaMs { get; private set; }
    public long UltimoTickMs { get; private set; }
    public PrimerPlano? Plano { get; private set; }

    public IEnumerable<Minuto> Minutos => _minutos.Values;
    public int MinutosSinEnviar => _minutos.Values.Count(x => x.Pendiente);

    public static long InicioDelMinuto(long ms) => ms / 60_000 * 60_000;

    public void Empezar(long ahoraMs)
    {
        if (EnMarcha) return;
        EnMarcha = true;
        Inactivo = false;
        ParadoPorInactividad = false;
        EnMarchaDesdeMs = ahoraMs;
        UltimaEntradaMs = ahoraMs;
        UltimoTickMs = ahoraMs;
    }

    public void Parar(long ahoraMs, bool porInactividad = false)
    {
        if (!EnMarcha) return;
        // Una hora sin tocar nada no era trabajo (se fue y no paró): fuera del contador de la persona
        if (porInactividad && Inactivo) DescontarRato(InactivoDesdeMs, ahoraMs);
        CerrarUso();
        EnMarcha = false;
        Inactivo = false;
        ParadoPorInactividad = porInactividad;
        UltimoTickMs = ahoraMs;
    }

    public void Tick(in Muestra m)
    {
        Plano = m.Plano;
        if (!EnMarcha)
        {
            UltimoTickMs = m.AhoraMs;
            return;
        }

        long ultima = m.Entrada ? m.AhoraMs : m.AhoraMs - Math.Max(0, m.MsDesdeEntrada);
        if (ultima > UltimaEntradaMs) UltimaEntradaMs = Math.Min(ultima, m.AhoraMs);

        bool inactivoAhora = m.Bloqueado || m.AhoraMs - UltimaEntradaMs >= InactivoTrasSeg * 1000L;
        if (!Inactivo && inactivoAhora)
        {
            // Desde la última vez que tocó algo (al bloquear con Win+L, esa tecla es la última; si Windows se bloquea solo, mucho antes)
            EntrarEnInactivo(UltimaEntradaMs, m.AhoraMs);
        }
        else if (Inactivo && !inactivoAhora)
        {
            Inactivo = false;
        }

        if (m.Segundos > 0) Contar(in m);
        UltimoTickMs = m.AhoraMs;

        if (Inactivo && m.AhoraMs - InactivoDesdeMs >= PararTrasInactivoMs) Parar(m.AhoraMs, true);
    }

    private void Contar(in Muestra m)
    {
        double seg = Math.Min(m.Segundos, 5);
        long clave = InicioDelMinuto(m.AhoraMs - 1);
        if (!_minutos.TryGetValue(clave, out Minuto? mi))
        {
            mi = new Minuto { Ms = clave };
            _minutos[clave] = mi;
        }
        mi.S += seg;
        if (Inactivo)
        {
            mi.I += seg;
        }
        else
        {
            if (m.Entrada)
            {
                mi.A += seg;
                if (m.Raton) mi.R += seg;
                else mi.T += seg;
            }
            if (m.Plano?.App != null)
            {
                string k = Minuto.ClaveApp(m.Plano.App, m.Plano.Dominio);
                mi.Apps[k] = (mi.Apps.TryGetValue(k, out double v) ? v : 0) + seg;
            }
        }
        mi.Px += Math.Max(0, m.Px);
        mi.Version++;

        PrimerPlano? p = m.Plano;
        if (Inactivo || p == null || p.App == null)
        {
            CerrarUso();
            return;
        }
        long inicioTick = m.AhoraMs - (long)Math.Round(seg * 1000);
        if (_abierto != null && _abierto.Clave == p.Clave && m.AhoraMs - _abierto.Inicio <= MaxUsoMs && inicioTick - _abierto.Fin <= 5000)
        {
            _abierto.Fin = m.AhoraMs;
        }
        else
        {
            CerrarUso();
            _abierto = new Uso { Inicio = inicioTick, Fin = m.AhoraMs, App = p.App, Titulo = p.Titulo, Dominio = p.Dominio, Url = p.Url };
        }
    }

    private void EntrarEnInactivo(long desde, long ahora)
    {
        desde = Math.Max(EnMarchaDesdeMs, Math.Min(desde, ahora));
        Inactivo = true;
        InactivoDesdeMs = desde;

        foreach (Minuto mi in _minutos.Values)
        {
            if (mi.Ms + 60_000 <= desde) continue;
            double despues = (Math.Min(mi.Ms + 60_000, ahora) - Math.Max(mi.Ms, desde)) / 1000.0;
            double pasar = Math.Min(mi.S - mi.I, despues);
            if (pasar <= 0) continue;
            mi.I += pasar;
            double queda = Math.Max(0, mi.S - mi.I);
            mi.A = Math.Min(mi.A, queda);
            mi.T = Math.Min(mi.T, queda);
            mi.R = Math.Min(mi.R, queda);
            double enApps = mi.Apps.Values.Sum();
            if (queda <= 0)
            {
                mi.Apps.Clear();
            }
            else if (enApps > queda)
            {
                foreach (string k in mi.Apps.Keys.ToList()) mi.Apps[k] *= queda / enApps;
            }
            mi.Version++;
        }

        if (_abierto != null)
        {
            if (_abierto.Fin > desde) _abierto.Fin = Math.Max(_abierto.Inicio, desde);
            CerrarUso();
        }
        for (int i = _usos.Count - 1; i >= 0; i--)
        {
            Uso u = _usos[i];
            if (u.Inicio >= desde)
            {
                _usos.RemoveAt(i);
                continue;
            }
            if (u.Fin > desde) u.Fin = desde;
            if (u.Fin - u.Inicio < MinUsoMs) _usos.RemoveAt(i);
        }
    }

    private void CerrarUso()
    {
        if (_abierto == null) return;
        if (_abierto.Fin - _abierto.Inicio >= MinUsoMs) _usos.Add(_abierto);
        _abierto = null;
    }

    private void DescontarRato(long desde, long hasta)
    {
        foreach (Minuto mi in _minutos.Values)
        {
            if (mi.Ms + 60_000 <= desde || mi.Ms >= hasta) continue;
            double dentro = (Math.Min(mi.Ms + 60_000, hasta) - Math.Max(mi.Ms, desde)) / 1000.0;
            mi.F = Math.Min(mi.I, mi.F + Math.Max(0, dentro));
        }
    }

    /// <summary>
    /// LO QUE VE LA PERSONA en «Trabajado hoy» (24 dic 2026, lo pidió Raúl): todo lo contado con el contador en marcha, también
    /// los ratos sin tocar nada y con el ordenador bloqueado; solo se quita la hora que hace que se pare solo. La inactividad
    /// se sigue midiendo y mandando igual: se ve en el ERP, no aquí.
    /// </summary>
    public double ContadoEntre(long desdeMs, long hastaMs)
    {
        double s = 0;
        foreach (Minuto m in _minutos.Values)
        {
            if (m.Ms >= desdeMs && m.Ms < hastaMs) s += Math.Max(0, m.S - m.F);
        }
        return s;
    }

    /// <summary>Segundos trabajados (con el contador en marcha y sin contar lo inactivo) en los minutos de [desde, hasta): lo que mide el ERP.</summary>
    public double TrabajadoEntre(long desdeMs, long hastaMs)
    {
        double s = 0;
        foreach (Minuto m in _minutos.Values)
        {
            if (m.Ms >= desdeMs && m.Ms < hastaMs) s += Math.Max(0, m.S - m.I);
        }
        return s;
    }

    /// <summary>Porcentaje de segundos con teclado o ratón sobre lo trabajado. Null si hay menos de 30 s trabajados.</summary>
    public int? ActividadEntre(long desdeMs, long hastaMs)
    {
        double t = 0, a = 0;
        foreach (Minuto m in _minutos.Values)
        {
            if (m.Ms + 60_000 <= desdeMs || m.Ms >= hastaMs) continue;
            t += Math.Max(0, m.S - m.I);
            a += m.A;
        }
        if (t < 30) return null;
        return (int)Math.Clamp(Math.Round(100 * a / t), 0, 100);
    }

    public List<(Minuto Minuto, int Version)> MinutosPendientes(int max) =>
        _minutos.Values.Where(x => x.Pendiente).Take(max).Select(x => (x, x.Version)).ToList();

    /// <summary>Solo se dan por enviados si no han cambiado desde que se mandaron.</summary>
    public void MinutosEnviados(IEnumerable<(Minuto Minuto, int Version)> enviados)
    {
        foreach ((Minuto mi, int v) in enviados) mi.VersionEnviada = v;
    }

    /// <summary>Los usos que ya no pueden cambiar: con el contador parado o inactivo, todos; en marcha, los que acaban antes de la última entrada.</summary>
    public List<Uso> UsosParaEnviar(int max)
    {
        long limite = !EnMarcha || Inactivo ? long.MaxValue : UltimaEntradaMs + 2000;
        return _usos.Where(u => u.Fin <= limite).Take(max).ToList();
    }

    public void UsosEnviados(IEnumerable<Uso> enviados)
    {
        var enviadosSet = new HashSet<Uso>(enviados);
        _usos.RemoveAll(enviadosSet.Contains);
    }

    /// <summary>Fuera lo enviado de hace más de 36 h y todo lo de hace más de 13 días (el ERP ya no lo acepta).</summary>
    public void Limpiar(long ahoraMs)
    {
        long viejo = ahoraMs - 36 * 3_600_000L;
        long caducado = ahoraMs - 13 * 86_400_000L;
        foreach (long k in _minutos.Keys.ToList())
        {
            Minuto m = _minutos[k];
            if ((k < viejo && !m.Pendiente) || k < caducado) _minutos.Remove(k);
        }
        _usos.RemoveAll(u => u.Inicio < caducado);
    }

    /// <summary>
    /// Lo que se guarda en disco: los minutos por enviar y los que hagan falta para «trabajado hoy» (desde `desdeMs`); los
    /// ya enviados de antes no. Parado, el último tick no cuenta (solo sirve para seguir en marcha tras un reinicio): así el
    /// fichero no cambia y no se reescribe cada 30 s.
    /// </summary>
    public EstadoGuardado Exportar(string usuario, long desdeMs = long.MinValue)
    {
        var e = new EstadoGuardado { Usuario = usuario, EnMarcha = EnMarcha, UltimoTickMs = EnMarcha ? UltimoTickMs : 0 };
        foreach (Minuto m in _minutos.Values)
        {
            if (m.Ms < desdeMs && !m.Pendiente) continue;
            (string? app, string? dom) = m.Principal();
            e.Minutos.Add(new MinutoGuardado { M = m.Ms, S = m.S, A = m.A, T = m.T, R = m.R, I = m.I, Px = m.Px, F = m.F, App = app, Dom = dom, Pendiente = m.Pendiente });
        }
        e.Usos.AddRange(_usos.Select(u => u.Copia()));
        if (_abierto != null && _abierto.Fin - _abierto.Inicio >= MinUsoMs) e.Usos.Add(_abierto.Copia());
        return e;
    }

    /// <summary>Carga lo guardado (solo si es de la misma persona). Si se cerró con el contador en marcha hace menos de 10 min, sigue en marcha.</summary>
    public void Importar(EstadoGuardado e, string usuario, long ahoraMs)
    {
        if (e.Usuario != usuario) return;
        foreach (MinutoGuardado g in e.Minutos)
        {
            var m = new Minuto { Ms = g.M, S = g.S, A = g.A, T = g.T, R = g.R, I = g.I, Px = g.Px, F = Math.Min(g.F, g.I) };
            double trabajado = Math.Max(0, g.S - g.I);
            if (g.App != null && trabajado > 0) m.Apps[Minuto.ClaveApp(g.App, g.Dom)] = trabajado;
            m.VersionEnviada = g.Pendiente ? 0 : m.Version;
            _minutos[g.M] = m;
        }
        _usos.AddRange(e.Usos.Where(u => u.Fin - u.Inicio >= MinUsoMs && !string.IsNullOrEmpty(u.App)));
        if (e.EnMarcha && ahoraMs - e.UltimoTickMs <= ReanudarSiParadoMenosDeMs) Empezar(ahoraMs);
        Limpiar(ahoraMs);
    }
}
