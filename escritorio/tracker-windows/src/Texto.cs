using System;
using System.Collections.Generic;

namespace LibertyTracker;

/// <summary>Limpiar títulos y direcciones y escribir duraciones.</summary>
internal static class Texto
{
    private static readonly string[] Navegadores = { "Google Chrome", "Mozilla Firefox", "Microsoft Edge", "Brave", "Opera", "Vivaldi", "Chromium", "Firefox" };
    private static readonly string[] Separadores = { " - ", " — ", " – " };

    public static string? Cortar(string? s, int max)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        string t = s.Trim();
        return t.Length <= max ? t : t.Substring(0, max);
    }

    /// <summary>«Inventario - Google Chrome» → «Inventario»; «Remesas.xlsx - Excel» → «Remesas.xlsx».</summary>
    public static string LimpiarTitulo(string titulo, string? app)
    {
        string t = titulo.Replace("​", "").Replace("‎", "").Replace("‏", "").Trim();
        foreach (string sufijo in Sufijos(app))
        {
            foreach (string sep in Separadores)
            {
                string fin = sep + sufijo;
                if (t.Length > fin.Length && t.EndsWith(fin, StringComparison.OrdinalIgnoreCase)) return t.Substring(0, t.Length - fin.Length).Trim();
            }
        }
        return t;
    }

    private static IEnumerable<string> Sufijos(string? app)
    {
        if (!string.IsNullOrWhiteSpace(app))
        {
            yield return app;
            int i = app.LastIndexOf(' ');
            if (i > 0 && i < app.Length - 1) yield return app.Substring(i + 1);
        }
        foreach (string s in Navegadores) yield return s;
    }

    /// <summary>Lo que hay en la barra de direcciones, como dirección completa. Lo que se está escribiendo (con espacios, sin punto) no vale.</summary>
    public static string? NormalizarUrl(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor)) return null;
        string v = valor.Trim();
        if (v.Length > 2000 || v.IndexOfAny(new[] { ' ', '\t', '\r', '\n' }) >= 0) return null;
        if (!v.Contains("://", StringComparison.Ordinal))
        {
            string host = v.Split('/', '?', '#')[0];
            if (!host.Contains('.') && !host.StartsWith("localhost", StringComparison.OrdinalIgnoreCase)) return null;
            v = "https://" + v;
        }
        if (!Uri.TryCreate(v, UriKind.Absolute, out Uri? u)) return null;
        if (u.Scheme != Uri.UriSchemeHttp && u.Scheme != Uri.UriSchemeHttps) return null;
        string s = u.AbsoluteUri;
        return s.Length > 600 ? s.Substring(0, 600) : s;
    }

    /// <summary>«https://www.amazon.es/dp/X» → «amazon.es».</summary>
    public static string? DominioDe(string? url)
    {
        if (url == null || !Uri.TryCreate(url, UriKind.Absolute, out Uri? u)) return null;
        string h = u.Host.ToLowerInvariant();
        if (h.StartsWith("www.", StringComparison.Ordinal)) h = h.Substring(4);
        return h.Length == 0 ? null : h;
    }

    /// <summary>«3 h 05 min», «45 min».</summary>
    public static string Horas(double segundos)
    {
        int minutos = (int)Math.Floor(Math.Max(0, segundos) / 60);
        int h = minutos / 60;
        int m = minutos % 60;
        return h > 0 ? $"{h} h {m:00} min" : $"{m} min";
    }

    public static string HaceCuanto(long ms, long ahoraMs)
    {
        long s = Math.Max(0, (ahoraMs - ms) / 1000);
        if (s < 60) return "hace un momento";
        if (s < 3600) return $"hace {s / 60} min";
        return $"hace {s / 3600} h";
    }
}
