using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>
/// LibertyTracker.exe --ventanas carpeta: dibuja las ventanas de la app con datos de ejemplo y las guarda en JPEG, para
/// ver cómo quedan sin tener un Windows delante (lo usa GitHub Actions).
/// </summary>
internal static class Ventanas
{
    public static int Ejecutar(string? carpeta)
    {
        carpeta ??= Path.Combine(Environment.CurrentDirectory, "ventanas");
        Directory.CreateDirectory(carpeta);
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        long ahora = Reloj.AhoraMs();

        using (var entrar = new FormularioEntrar((_, _) => System.Threading.Tasks.Task.FromResult<string?>(null), "daniela@libertyseller.com", null))
        {
            Guardar(entrar, Path.Combine(carpeta, "entrar.jpg"), null);
        }

        var trabajando = new EstadoUi
        {
            EnMarcha = true,
            HoySeg = 3 * 3600 + 25 * 60 + 7,
            ActividadHora = 72,
            Plano = new PrimerPlano { App = "Google Chrome", Dominio = "sellercentral.amazon.es", Titulo = "Inventario" },
            UltimaCapturaMs = ahora - 3 * 60_000,
            UltimaSyncOkMs = ahora - 20_000,
            Ajustes = new Ajustes { CapturasCadaMin = 10, InactivoTrasMin = 5 },
        };
        var sesion = new Sesion { Nombre = "Daniela Pérez", Email = "daniela@libertyseller.com", Id = "x", Token = "x", Servidor = Config.Servidor };
        using (var principal = new FormularioPrincipal(sesion, () => trabajando))
        {
            Guardar(principal, Path.Combine(carpeta, "principal.jpg"), principal.Refrescar);
        }

        var parado = new EstadoUi
        {
            EnMarcha = false,
            HoySeg = 41 * 60,
            ActividadHora = null,
            ErrorSync = "Sin conexión",
            MinutosSinEnviar = 12,
            CapturasEnCola = 2,
            Ajustes = new Ajustes { CapturasCadaMin = 10, InactivoTrasMin = 5 },
        };
        using (var principal2 = new FormularioPrincipal(sesion, () => parado))
        {
            Guardar(principal2, Path.Combine(carpeta, "parado.jpg"), principal2.Refrescar);
        }
        return 0;
    }

    private static void Guardar(Form f, string ruta, Action? antes)
    {
        f.FormBorderStyle = FormBorderStyle.None;
        f.StartPosition = FormStartPosition.Manual;
        f.ShowInTaskbar = false;
        f.Location = new Point(-4000, -4000);
        f.Show();
        Application.DoEvents();
        antes?.Invoke();
        Application.DoEvents();
        using var bmp = new Bitmap(f.ClientSize.Width, f.ClientSize.Height);
        f.DrawToBitmap(bmp, new Rectangle(0, 0, bmp.Width, bmp.Height));
        File.WriteAllBytes(ruta, Capturador.Jpeg(bmp, 82));
        f.Hide();
    }
}
