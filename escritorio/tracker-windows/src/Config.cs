using System;
using System.IO;
using System.Reflection;

namespace LibertyTracker;

/// <summary>Dónde está el ERP, dónde guarda la app sus cosas y qué versión es.</summary>
internal static class Config
{
    /// <summary>El ERP. Para probar contra otro: variable de entorno LIBERTY_TRACKER_URL.</summary>
    public static string Servidor { get; } = LeerServidor();

    /// <summary>%LOCALAPPDATA%\LibertyTracker (en el paquete de la Store, Windows lo redirige solo a su carpeta).</summary>
    public static string Carpeta { get; set; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LibertyTracker");

    public static string VersionApp { get; } = LeerVersion();

    public static string UrlPrivacidad => Servidor + "/privacidad/tracker";

    /// <summary>Instalada desde la Microsoft Store (MSIX): Windows la arranca solo al entrar y no se toca el registro.</summary>
    public static bool Empaquetada => AppContext.BaseDirectory.Contains(@"\WindowsApps\", StringComparison.OrdinalIgnoreCase);

    private const string ServidorPorDefecto = "https://app.libertyseller.com";

    /// <summary>
    /// Otro servidor solo para probar, y solo con https (o http en este mismo ordenador): la contraseña viaja al servidor
    /// al entrar, así que una variable de entorno no puede mandarla en claro a otra máquina.
    /// </summary>
    internal static string LeerServidor(string? propio = null)
    {
        propio ??= Environment.GetEnvironmentVariable("LIBERTY_TRACKER_URL");
        if (string.IsNullOrWhiteSpace(propio)) return ServidorPorDefecto;
        if (!Uri.TryCreate(propio.Trim(), UriKind.Absolute, out Uri? u)) return ServidorPorDefecto;
        bool local = u.IsLoopback && u.Scheme == Uri.UriSchemeHttp;
        if (u.Scheme != Uri.UriSchemeHttps && !local) return ServidorPorDefecto;
        return u.GetLeftPart(UriPartial.Path).TrimEnd('/');
    }

    private static string LeerVersion()
    {
        System.Version? v = Assembly.GetEntryAssembly()?.GetName().Version;
        return v == null ? "1.0.0" : $"{v.Major}.{v.Minor}.{v.Build}";
    }
}
