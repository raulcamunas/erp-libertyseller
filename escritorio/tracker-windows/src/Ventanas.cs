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

        // Cómo llega al ERP una pantalla llena de letra pequeña (lo peor para un JPEG), tal cual la comprime la app
        using (Bitmap texto = PantallaDeTexto(1920, 1080))
        {
            Captura c = Capturador.Comprimir(texto, 1, false);
            File.WriteAllBytes(Path.Combine(carpeta, "captura-texto.jpg"), c.Grande);
            File.WriteAllBytes(Path.Combine(carpeta, "captura-texto-mini.jpg"), c.Mini);
        }
        return 0;
    }

    /// <summary>Una pantalla de ejemplo como la de un Excel lleno: letra de 9 pt de Windows (con ClearType) en una rejilla.</summary>
    public static Bitmap PantallaDeTexto(int ancho, int alto)
    {
        var bmp = new Bitmap(ancho, alto, System.Drawing.Imaging.PixelFormat.Format24bppRgb);
        using Graphics g = Graphics.FromImage(bmp);
        g.Clear(Color.White);
        using var verde = new SolidBrush(Color.FromArgb(33, 115, 70));
        g.FillRectangle(verde, 0, 0, ancho, 30);
        using var cinta = new SolidBrush(Color.FromArgb(243, 243, 243));
        g.FillRectangle(cinta, 0, 30, ancho, 60);
        using var f = new Font("Segoe UI", 9f);
        using var fb = new Font("Segoe UI", 9f, FontStyle.Bold);
        using var calibri = new Font("Calibri", 11f);
        TextRenderer.DrawText(g, "Inventario FBA - Excel    Archivo   Inicio   Insertar   Disposición de página   Fórmulas   Datos   Revisar   Vista", f, new Point(12, 7), Color.White);
        string[] cinta1 = { "Pegar", "Cortar", "Copiar", "Fuente", "Negrita", "Alinear", "Número", "Estilos", "Celdas", "Editar" };
        for (int i = 0; i < ancho / 64; i++) TextRenderer.DrawText(g, cinta1[i % cinta1.Length], f, new Point(10 + i * 64, 52), Color.FromArgb(40, 40, 40));
        string[] cab = { "SKU", "ASIN", "Producto", "Stock", "Vendidas", "PVP", "Coste", "Margen", "ACoS", "Pedidos" };
        var azar = new Random(3);
        using var rejilla = new Pen(Color.FromArgb(218, 220, 224));
        int cw = 74, rh = 20, x0 = 40, y0 = 100;
        for (int r = 0; y0 + (r + 1) * rh < alto - 40; r++)
        {
            for (int c = 0; x0 + (c + 1) * cw < ancho; c++)
            {
                int x = x0 + c * cw, y = y0 + r * rh;
                g.DrawRectangle(rejilla, x, y, cw, rh);
                string v = r == 0 ? cab[c % 10] : (c % 10) switch
                {
                    0 => "LS-" + azar.Next(1000, 9999),
                    1 => "B0" + azar.Next(10_000_000, 99_999_999),
                    2 => "Lámpara LED",
                    3 => azar.Next(0, 999).ToString(),
                    4 => azar.Next(0, 99).ToString(),
                    5 => (azar.NextDouble() * 90 + 5).ToString("0.00") + " €",
                    6 => (azar.NextDouble() * 40 + 2).ToString("0.00"),
                    7 => (azar.NextDouble() * 50 - 5).ToString("0.0") + " %",
                    8 => (azar.NextDouble() * 60 + 3).ToString("0.0") + "%",
                    _ => azar.Next(0, 40).ToString(),
                };
                TextRenderer.DrawText(g, v, r == 0 ? fb : calibri, new Point(x + 3, y + 2), c % 3 == 0 ? Color.FromArgb(31, 78, 121) : Color.Black);
            }
        }
        using var barra = new SolidBrush(Color.FromArgb(30, 30, 30));
        g.FillRectangle(barra, 0, alto - 40, ancho, 40);
        TextRenderer.DrawText(g, "11:21   17/12/2026", f, new Point(ancho - 130, alto - 28), Color.White);
        return bmp;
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
