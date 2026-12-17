using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>LibertyTracker.exe --diagnostico salida.txt: lo que ve la app en este Windows (para GitHub Actions o para un ordenador con problemas).</summary>
internal static class Diagnostico
{
    public static int Ejecutar(string? fichero)
    {
        var sb = new StringBuilder();
        void Linea(string s) => sb.AppendLine(s);
        Linea($"Liberty Seller Tracker {Config.VersionApp}");
        Linea($"Servidor: {Config.Servidor}");
        Linea($"Carpeta: {Config.Carpeta}");
        Linea($"Empaquetada (Store): {Config.Empaquetada}");
        Linea($"Windows: {RuntimeInformation.OSDescription} · .NET {Environment.Version}");
        Linea($"Equipo: {Environment.MachineName}");
        Probar("Pantallas", () =>
        {
            foreach (Screen s in Screen.AllScreens) Linea($"  {s.DeviceName} {s.Bounds.Width}×{s.Bounds.Height}{(s.Primary ? " (principal)" : "")}");
            Linea($"  Escritorio entero: {SystemInformation.VirtualScreen}");
        }, Linea);
        Probar("Última entrada", () => Linea($"  hace {Win32.MsDesde(Win32.UltimaEntradaTick())} ms"), Linea);
        Probar("Ventana de delante", () =>
        {
            using var v = new VentanaActiva();
            PrimerPlano? p = v.Leer();
            Linea(p == null ? "  ninguna" : $"  {p.App} · {p.Titulo} · {p.Dominio}");
        }, Linea);
        Probar("Captura", () =>
        {
            Captura c = Capturador.Tomar(false);
            Linea($"  {c.Ancho}×{c.Alto}, {c.Grande.Length / 1024} KB, miniatura {c.Mini.Length / 1024} KB, {c.Pantallas} pantalla(s)");
        }, Linea);
        Probar("ERP", () =>
        {
            using var api = new Api(Config.Servidor);
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            bool ok = api.Responde(cts.Token).GetAwaiter().GetResult();
            Linea(ok ? "  responde" : "  NO responde");
        }, Linea);
        string texto = sb.ToString();
        if (fichero != null) File.WriteAllText(fichero, texto);
        else Console.WriteLine(texto);
        return 0;
    }

    private static void Probar(string nombre, Action a, Action<string> linea)
    {
        linea(nombre + ":");
        try
        {
            a();
        }
        catch (Exception e)
        {
            linea($"  falla: {e.GetType().Name}: {e.Message}");
        }
    }
}
