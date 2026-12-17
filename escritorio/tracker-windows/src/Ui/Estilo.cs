using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>Los colores y letras de Liberty Seller (negro y naranja, como el ERP).</summary>
internal static class Estilo
{
    public static readonly Color Fondo = Color.FromArgb(14, 14, 14);
    public static readonly Color Superficie = Color.FromArgb(24, 23, 22);
    public static readonly Color Superficie2 = Color.FromArgb(34, 33, 31);
    public static readonly Color Superficie3 = Color.FromArgb(46, 44, 42);
    public static readonly Color Linea = Color.FromArgb(44, 42, 40);
    public static readonly Color Texto = Color.FromArgb(246, 243, 239);
    public static readonly Color Texto2 = Color.FromArgb(184, 174, 159);
    public static readonly Color Texto3 = Color.FromArgb(124, 117, 109);
    public static readonly Color Naranja = Color.FromArgb(242, 98, 18);
    public static readonly Color Naranja2 = Color.FromArgb(255, 138, 61);
    public static readonly Color NaranjaOscuro = Color.FromArgb(206, 80, 12);
    public static readonly Color Verde = Color.FromArgb(52, 199, 89);
    public static readonly Color Ambar = Color.FromArgb(245, 166, 35);
    public static readonly Color Rojo = Color.FromArgb(240, 96, 78);

    public static Font Fuente(float puntos) => new("Segoe UI", puntos, FontStyle.Regular, GraphicsUnit.Point);

    public static Font Negrita(float puntos) => new("Segoe UI Semibold", puntos, FontStyle.Regular, GraphicsUnit.Point);

    public static Font Ligera(float puntos) => new("Segoe UI Light", puntos, FontStyle.Regular, GraphicsUnit.Point);

    public static Color Mezcla(Color a, Color b, float t)
    {
        t = Math.Clamp(t, 0f, 1f);
        return Color.FromArgb(
            (int)Math.Round(a.R + (b.R - a.R) * t),
            (int)Math.Round(a.G + (b.G - a.G) * t),
            (int)Math.Round(a.B + (b.B - a.B) * t));
    }

    public static GraphicsPath Redondeado(RectangleF r, float radio)
    {
        var p = new GraphicsPath();
        float d = Math.Min(radio * 2, Math.Min(r.Width, r.Height));
        if (d <= 1)
        {
            p.AddRectangle(r);
            return p;
        }
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    private static Stream? Recurso(string nombre) => Assembly.GetExecutingAssembly().GetManifestResourceStream(nombre);

    public static Icon Icono(string nombre, Size? tam = null)
    {
        using Stream? s = Recurso(nombre);
        if (s == null) return (Icon)SystemIcons.Application.Clone();
        return tam.HasValue ? new Icon(s, tam.Value) : new Icon(s);
    }

    public static Icon IconoApp() => Icono("app.ico");

    public static Image? Logo()
    {
        using Stream? s = Recurso("icon.png");
        if (s == null) return null;
        using Image img = Image.FromStream(s);
        return new Bitmap(img);
    }

    public static void Abrir(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception e)
        {
            Registro.Error("No se ha podido abrir " + url, e);
        }
    }

    public static LinkLabel Enlace(string texto, string url)
    {
        var l = new LinkLabel
        {
            Text = texto,
            LinkColor = Naranja2,
            ActiveLinkColor = Naranja,
            VisitedLinkColor = Naranja2,
            LinkBehavior = LinkBehavior.HoverUnderline,
            Font = Fuente(9f),
            UseMnemonic = false,
        };
        l.LinkClicked += (_, _) => Abrir(url);
        return l;
    }

    public static Label Etiqueta(string texto, Font fuente, Color color, ContentAlignment alineacion = ContentAlignment.MiddleLeft) => new()
    {
        Text = texto,
        Font = fuente,
        ForeColor = color,
        TextAlign = alineacion,
        AutoSize = false,
        AutoEllipsis = true,
        UseMnemonic = false,
    };
}
