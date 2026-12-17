using System;
using System.Globalization;
using System.Threading;

namespace LibertyTracker;

/// <summary>
/// La hora del ERP. Cada respuesta del servidor trae su «ahora» y de ahí sale la diferencia con el reloj de este
/// ordenador: así los minutos se apuntan a la hora buena aunque el reloj de Windows vaya adelantado o atrasado.
/// </summary>
internal static class Reloj
{
    private static long _desfaseMs;
    private static int _ajustado;

    public static long LocalMs() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    public static long AhoraMs() => LocalMs() + Interlocked.Read(ref _desfaseMs);

    public static void Ajustar(long servidorMs, long enviadoMs, long recibidoMs)
    {
        if (recibidoMs - enviadoMs > 20_000) return; // una respuesta tan lenta no sirve para medir
        long desfase = servidorMs - (enviadoMs + recibidoMs) / 2;
        bool primera = Interlocked.Exchange(ref _ajustado, 1) == 0;
        if (primera || Math.Abs(desfase - Interlocked.Read(ref _desfaseMs)) > 3000) Interlocked.Exchange(ref _desfaseMs, desfase);
    }

    /// <summary>«2026-12-17T10:42:00.000Z», lo que espera el ERP.</summary>
    public static string Iso(long ms) =>
        DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    public static DateTime Local(long ms) => DateTimeOffset.FromUnixTimeMilliseconds(ms).LocalDateTime;

    /// <summary>La medianoche de hoy en la hora de este ordenador.</summary>
    public static long InicioDeHoyMs() => new DateTimeOffset(DateTime.Today).ToUnixTimeMilliseconds();
}
