using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Windows.Forms;

namespace LibertyTracker;

internal sealed class Captura
{
    public byte[] Grande { get; set; } = Array.Empty<byte>();
    public byte[] Mini { get; set; } = Array.Empty<byte>();
    public int Ancho { get; set; }
    public int Alto { get; set; }
    public int Pantallas { get; set; }
}

/// <summary>
/// LA CAPTURA DE PANTALLA: todas las pantallas juntas en JPEG de calidad 70, más una miniatura de 480 px para el ERP.
/// Una pantalla normal (1920×1080 o menos) va a su tamaño real: reducirla emborrona la letra de un Excel o de un correo.
/// Solo se reduce lo que pasa de 2560 px de ancho con una pantalla (un 4K) o de 3840 con varias. Pesa unos 150–450 KB
/// en 1920×1080. Si la empresa lo pide, desenfocada.
/// </summary>
internal static class Capturador
{
    public const int MaxAnchoUna = 2560;
    public const int MaxAnchoVarias = 3840;
    public const int MaxAlto = 2160;
    public const long Calidad = 70;

    public static Captura Tomar(bool desenfocar)
    {
        Rectangle r = SystemInformation.VirtualScreen;
        int pantallas = Math.Max(1, Screen.AllScreens.Length);
        using var bmp = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.CopyFromScreen(r.Left, r.Top, 0, 0, r.Size, CopyPixelOperation.SourceCopy);
        }
        return Comprimir(bmp, pantallas, desenfocar);
    }

    public static Captura Comprimir(Bitmap bmp, int pantallas, bool desenfocar)
    {
        int maxAncho = pantallas > 1 ? MaxAnchoVarias : MaxAnchoUna;
        using Bitmap grande = Redimensionar(bmp, maxAncho, MaxAlto);
        if (desenfocar) Desenfocar(grande);
        byte[] jpg = Jpeg(grande, Calidad);
        // el ERP acepta hasta 3 MB: una pantalla enorme y muy cargada baja de calidad antes que perderse
        if (jpg.Length > 2_800_000) jpg = Jpeg(grande, 50);
        if (jpg.Length > 2_800_000) jpg = Jpeg(grande, 35);
        using Bitmap mini = Redimensionar(grande, 480, 480);
        return new Captura { Grande = jpg, Mini = Jpeg(mini, 65), Ancho = grande.Width, Alto = grande.Height, Pantallas = pantallas };
    }

    public static Bitmap Redimensionar(Image img, int maxAncho, int maxAlto)
    {
        double k = Math.Min(1.0, Math.Min((double)maxAncho / img.Width, (double)maxAlto / img.Height));
        int w = Math.Max(1, (int)Math.Round(img.Width * k));
        int h = Math.Max(1, (int)Math.Round(img.Height * k));
        var b = new Bitmap(w, h, PixelFormat.Format24bppRgb);
        using Graphics g = Graphics.FromImage(b);
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.CompositingQuality = CompositingQuality.HighSpeed;
        g.SmoothingMode = SmoothingMode.None;
        using var atributos = new ImageAttributes();
        atributos.SetWrapMode(WrapMode.TileFlipXY);
        g.DrawImage(img, new Rectangle(0, 0, w, h), 0, 0, img.Width, img.Height, GraphicsUnit.Pixel, atributos);
        return b;
    }

    /// <summary>Se reduce a 1/14 y se vuelve a ampliar: se ve qué programa es, pero no se lee nada.</summary>
    private static void Desenfocar(Bitmap b)
    {
        int w = Math.Max(1, b.Width / 14);
        int h = Math.Max(1, b.Height / 14);
        using var pequena = new Bitmap(w, h, PixelFormat.Format24bppRgb);
        using (Graphics g = Graphics.FromImage(pequena))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBilinear;
            g.DrawImage(b, new Rectangle(0, 0, w, h));
        }
        using (Graphics g = Graphics.FromImage(b))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBilinear;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.DrawImage(pequena, new Rectangle(0, 0, b.Width, b.Height));
        }
    }

    public static byte[] Jpeg(Image img, long calidad)
    {
        ImageCodecInfo codec = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
        using var parametros = new EncoderParameters(1);
        parametros.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, calidad);
        using var ms = new MemoryStream();
        img.Save(ms, codec, parametros);
        return ms.ToArray();
    }
}
