using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace LibertyTracker;

/// <summary>Lo que acompaña a una captura (lo lee /api/tracker/escritorio/captura).</summary>
internal sealed class DatosCaptura
{
    public string Tomada { get; set; } = "";
    public int Ancho { get; set; }
    public int Alto { get; set; }
    public int Pantallas { get; set; }
    public int? Actividad { get; set; }
    public string? App { get; set; }
    public string? Titulo { get; set; }
    public string? Dominio { get; set; }
    public bool Desenfocada { get; set; }
}

/// <summary>
/// LAS CAPTURAS POR SUBIR, en disco (capturas\&lt;usuario&gt;\&lt;ms&gt;.jpg, -m.jpg y .json): sin internet se guardan y se
/// suben al volver. Como mucho 500 y de los últimos 13 días (el ERP no acepta más viejas).
/// </summary>
internal static class Cola
{
    private static readonly JsonSerializerOptions Opciones = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public static string Carpeta(string usuario) => Path.Combine(Config.Carpeta, "capturas", usuario);

    public static void Guardar(string usuario, Captura c, long tomadaMs, DatosCaptura datos)
    {
        string dir = Carpeta(usuario);
        Directory.CreateDirectory(dir);
        string b = Path.Combine(dir, tomadaMs.ToString(CultureInfo.InvariantCulture));
        File.WriteAllBytes(b + "-m.jpg", c.Mini);
        File.WriteAllText(b + ".json", JsonSerializer.Serialize(datos, Opciones));
        // la grande, la última y de golpe: su .jpg es lo que dice que la captura está completa
        File.WriteAllBytes(b + ".tmp", c.Grande);
        File.Move(b + ".tmp", b + ".jpg", true);
    }

    /// <summary>Las capturas completas, de la más vieja a la más nueva (rutas sin extensión).</summary>
    public static List<string> Pendientes(string usuario)
    {
        string dir = Carpeta(usuario);
        if (!Directory.Exists(dir)) return new List<string>();
        return Directory.GetFiles(dir, "*.jpg")
            .Where(f => !f.EndsWith("-m.jpg", StringComparison.OrdinalIgnoreCase))
            .Select(f => f.Substring(0, f.Length - 4))
            .OrderBy(f => f, StringComparer.Ordinal)
            .ToList();
    }

    public static int Cuantas(string usuario) => Pendientes(usuario).Count;

    public static void Borrar(string baseRuta)
    {
        foreach (string ext in new[] { ".jpg", "-m.jpg", ".json", ".tmp" })
        {
            try
            {
                File.Delete(baseRuta + ext);
            }
            catch (Exception)
            {
                // si no se puede, se intentará la próxima vez
            }
        }
    }

    public static void Recortar(string usuario, long ahoraMs)
    {
        List<string> l = Pendientes(usuario);
        long caducado = ahoraMs - 13 * 86_400_000L;
        int sobran = Math.Max(0, l.Count - 500);
        for (int i = 0; i < l.Count; i++)
        {
            bool vieja = long.TryParse(Path.GetFileName(l[i]), NumberStyles.None, CultureInfo.InvariantCulture, out long ms) && ms < caducado;
            if (i < sobran || vieja) Borrar(l[i]);
        }
    }

    public static void BorrarTodo(string usuario)
    {
        try
        {
            string dir = Carpeta(usuario);
            if (Directory.Exists(dir)) Directory.Delete(dir, true);
        }
        catch (Exception e)
        {
            Registro.Error("No se han podido borrar las capturas", e);
        }
    }
}
