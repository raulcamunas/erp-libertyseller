using System;
using System.IO;

namespace LibertyTracker;

/// <summary>Un registro de texto en la carpeta de la app (registro.log, como mucho 1 MB y el anterior en .1). Nunca falla.</summary>
internal static class Registro
{
    private static readonly object Cerrojo = new();

    public static void Info(string mensaje) => Escribir("INFO", mensaje);

    public static void Error(string mensaje, Exception? e = null) =>
        Escribir("ERROR", e == null ? mensaje : $"{mensaje}: {e.GetType().Name}: {e.Message}");

    private static void Escribir(string nivel, string mensaje)
    {
        try
        {
            lock (Cerrojo)
            {
                Directory.CreateDirectory(Config.Carpeta);
                string ruta = Path.Combine(Config.Carpeta, "registro.log");
                var info = new FileInfo(ruta);
                if (info.Exists && info.Length > 1_000_000) File.Move(ruta, ruta + ".1", true);
                File.AppendAllText(ruta, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {nivel} {mensaje}\r\n");
            }
        }
        catch (Exception)
        {
            // el registro nunca tumba la app
        }
    }
}
