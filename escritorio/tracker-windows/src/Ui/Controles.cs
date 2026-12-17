using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>Base de los controles dibujados a mano: sin parpadeo y con la escala de la pantalla (K = 1 a 100 %).</summary>
internal abstract class Pintado : Control
{
    protected Pintado()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
    }

    protected float K => DeviceDpi / 96f;

    protected static void Suave(Graphics g)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
    }
}

internal enum Variante
{
    Primario,
    Secundario,
    Fantasma,
    Peligro,
}

/// <summary>Un botón redondeado (naranja, gris, solo texto o rojo).</summary>
internal sealed class BotonPlano : Pintado, IButtonControl
{
    private bool _encima;
    private bool _pulsado;
    private bool _porDefecto;

    public BotonPlano()
    {
        Cursor = Cursors.Hand;
        TabStop = true;
        Font = Estilo.Negrita(10f);
        Size = new Size(120, 40);
        SetStyle(ControlStyles.Selectable | ControlStyles.StandardClick, true);
    }

    public Variante Variante { get; set; } = Variante.Primario;

    public DialogResult DialogResult { get; set; } = DialogResult.None;

    public void NotifyDefault(bool value)
    {
        _porDefecto = value;
        Invalidate();
    }

    public void PerformClick()
    {
        if (CanSelect && Enabled) OnClick(EventArgs.Empty);
    }

    protected override void OnClick(EventArgs e)
    {
        if (!Enabled) return;
        Form? f = FindForm();
        if (f != null && DialogResult != DialogResult.None) f.DialogResult = DialogResult;
        base.OnClick(e);
    }

    protected override void OnMouseEnter(EventArgs e)
    {
        _encima = true;
        Invalidate();
        base.OnMouseEnter(e);
    }

    protected override void OnMouseLeave(EventArgs e)
    {
        _encima = false;
        _pulsado = false;
        Invalidate();
        base.OnMouseLeave(e);
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left)
        {
            _pulsado = true;
            Focus();
            Invalidate();
        }
        base.OnMouseDown(e);
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        _pulsado = false;
        Invalidate();
        base.OnMouseUp(e);
    }

    protected override void OnKeyUp(KeyEventArgs e)
    {
        if (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter)
        {
            e.Handled = true;
            PerformClick();
        }
        base.OnKeyUp(e);
    }

    protected override void OnEnabledChanged(EventArgs e)
    {
        Cursor = Enabled ? Cursors.Hand : Cursors.Default;
        Invalidate();
        base.OnEnabledChanged(e);
    }

    protected override void OnTextChanged(EventArgs e)
    {
        Invalidate();
        base.OnTextChanged(e);
    }

    protected override void OnGotFocus(EventArgs e)
    {
        Invalidate();
        base.OnGotFocus(e);
    }

    protected override void OnLostFocus(EventArgs e)
    {
        Invalidate();
        base.OnLostFocus(e);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.Clear(BackColor);
        Suave(g);
        (Color fondo, Color texto, Color borde) = Colores();
        var r = new RectangleF(0.5f, 0.5f, Width - 1f, Height - 1f);
        using (GraphicsPath p = Estilo.Redondeado(r, 9 * K))
        {
            if (fondo.A > 0)
            {
                using var b = new SolidBrush(fondo);
                g.FillPath(b, p);
            }
            if (borde.A > 0)
            {
                using var pen = new Pen(borde, Math.Max(1f, K));
                g.DrawPath(pen, p);
            }
        }
        if (Focused && ShowFocusCues)
        {
            var rf = RectangleF.Inflate(r, -2 * K, -2 * K);
            using GraphicsPath p = Estilo.Redondeado(rf, 7 * K);
            using var pen = new Pen(Color.FromArgb(150, Estilo.Texto), Math.Max(1f, K)) { DashStyle = DashStyle.Dot };
            g.DrawPath(pen, p);
        }
        TextRenderer.DrawText(g, Text, Font, ClientRectangle, texto,
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
    }

    private (Color Fondo, Color Texto, Color Borde) Colores()
    {
        if (!Enabled)
        {
            return Variante == Variante.Fantasma
                ? (Color.Empty, Estilo.Texto3, Color.Empty)
                : (Estilo.Superficie2, Estilo.Texto3, Color.Empty);
        }
        switch (Variante)
        {
            case Variante.Primario:
                return (_pulsado ? Estilo.NaranjaOscuro : _encima ? Estilo.Naranja2 : Estilo.Naranja, Color.White, Color.Empty);
            case Variante.Peligro:
                {
                    Color c = _pulsado ? Estilo.Mezcla(Estilo.Rojo, Color.Black, 0.2f) : _encima ? Estilo.Mezcla(Estilo.Rojo, Color.White, 0.12f) : Estilo.Rojo;
                    return (c, Color.White, Color.Empty);
                }
            case Variante.Secundario:
                return (_pulsado ? Estilo.Superficie : _encima ? Estilo.Superficie3 : Estilo.Superficie2, Estilo.Texto, _porDefecto ? Estilo.Naranja : Estilo.Linea);
            default:
                return (_encima ? Estilo.Superficie2 : Color.Empty, _encima ? Estilo.Texto : Estilo.Texto2, Color.Empty);
        }
    }
}

/// <summary>Un cuadro de texto oscuro y redondeado (se pone naranja al escribir).</summary>
internal sealed class CajaDeTexto : Pintado
{
    private readonly TextBox _caja;

    public CajaDeTexto(bool contrasena = false)
    {
        _caja = new TextBox
        {
            BorderStyle = BorderStyle.None,
            BackColor = Estilo.Superficie2,
            ForeColor = Estilo.Texto,
            Font = Estilo.Fuente(11f),
            UseSystemPasswordChar = contrasena,
        };
        Controls.Add(_caja);
        _caja.GotFocus += (_, _) => Invalidate();
        _caja.LostFocus += (_, _) => Invalidate();
        Cursor = Cursors.IBeam;
        Size = new Size(300, 46);
    }

    public TextBox Caja => _caja;

    public string Valor
    {
        get => _caja.Text;
        set => _caja.Text = value;
    }

    public string Pista
    {
        set => _caja.PlaceholderText = value;
    }

    protected override void OnClick(EventArgs e)
    {
        _caja.Focus();
        base.OnClick(e);
    }

    protected override void OnGotFocus(EventArgs e)
    {
        _caja.Focus();
        base.OnGotFocus(e);
    }

    protected override void OnLayout(LayoutEventArgs levent)
    {
        base.OnLayout(levent);
        int pad = (int)Math.Round(14 * K);
        _caja.Width = Math.Max(10, Width - 2 * pad);
        _caja.Location = new Point(pad, Math.Max(0, (Height - _caja.Height) / 2));
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.Clear(BackColor);
        Suave(g);
        var r = new RectangleF(0.5f, 0.5f, Width - 1f, Height - 1f);
        using GraphicsPath p = Estilo.Redondeado(r, 9 * K);
        using (var b = new SolidBrush(Estilo.Superficie2)) g.FillPath(b, p);
        using var pen = new Pen(_caja.Focused ? Estilo.Naranja : Estilo.Linea, Math.Max(1f, _caja.Focused ? 1.5f * K : K));
        g.DrawPath(pen, p);
    }
}

/// <summary>Una píldora con un punto de color: «● Trabajando».</summary>
internal sealed class Pildora : Pintado
{
    private string _texto = "";
    private Color _color = Estilo.Texto3;

    public Pildora()
    {
        Font = Estilo.Negrita(9f);
        Size = new Size(130, 28);
    }

    public bool AlaDerecha { get; set; } = true;

    public void Poner(string texto, Color color)
    {
        if (texto == _texto && color == _color) return;
        _texto = texto;
        _color = color;
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.Clear(BackColor);
        if (_texto.Length == 0) return;
        Suave(g);
        Size t = TextRenderer.MeasureText(g, _texto, Font, Size.Empty, TextFormatFlags.NoPadding | TextFormatFlags.SingleLine);
        float h = Height - 2;
        float w = Math.Min(Width - 2, t.Width + 34 * K);
        float x = AlaDerecha ? Width - w - 1 : (Width - w) / 2;
        var r = new RectangleF(x, 1, w, h);
        using (GraphicsPath p = Estilo.Redondeado(r, h / 2))
        {
            using var b = new SolidBrush(Estilo.Mezcla(BackColor, _color, 0.14f));
            g.FillPath(b, p);
            using var pen = new Pen(Estilo.Mezcla(BackColor, _color, 0.38f), Math.Max(1f, K));
            g.DrawPath(pen, p);
        }
        float rp = 4 * K;
        float cx = x + 14 * K;
        float cy = 1 + h / 2;
        using (var b = new SolidBrush(_color)) g.FillEllipse(b, cx - rp, cy - rp, rp * 2, rp * 2);
        var rt = new Rectangle((int)(cx + 10 * K), 0, (int)(x + w - (cx + 10 * K)), Height);
        TextRenderer.DrawText(g, _texto, Font, rt, Estilo.Texto, TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
    }
}

/// <summary>El botón grande de Empezar / Parar: naranja con ▶ parado; gris con ■ y un halo que late en marcha.</summary>
internal sealed class BotonRedondo : Pintado
{
    private readonly Timer _animacion = new() { Interval = 50 };
    private bool _formVigilado;
    private bool _enMarcha;
    private bool _inactivo;
    private bool _encima;
    private bool _pulsado;
    private float _fase;

    public BotonRedondo()
    {
        Cursor = Cursors.Hand;
        TabStop = true;
        SetStyle(ControlStyles.Selectable | ControlStyles.StandardClick, true);
        Size = new Size(150, 150);
        _animacion.Tick += (_, _) =>
        {
            Form? f = FindForm();
            if (!Visible || f == null || !f.Visible || f.WindowState == FormWindowState.Minimized)
            {
                _animacion.Enabled = false;
                return;
            }
            _fase += 0.11f;
            if (_fase > Math.PI * 2) _fase -= (float)(Math.PI * 2);
            Invalidate();
        };
    }

    public bool EnMarcha
    {
        get => _enMarcha;
        set
        {
            if (_enMarcha == value) return;
            _enMarcha = value;
            Animar();
            Invalidate();
        }
    }

    /// <summary>
    /// El halo solo late con la ventana a la vista: con la app junto al reloj (lo normal) el temporizador está apagado y
    /// no despierta al procesador 20 veces por segundo.
    /// </summary>
    private void Animar()
    {
        Form? f = FindForm();
        _animacion.Enabled = _enMarcha && Visible && f != null && f.Visible && f.WindowState != FormWindowState.Minimized;
    }

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        Animar();
    }

    protected override void OnParentChanged(EventArgs e)
    {
        base.OnParentChanged(e);
        Form? f = FindForm();
        if (f != null && !_formVigilado)
        {
            _formVigilado = true;
            f.Resize += (_, _) => Animar();
        }
        Animar();
    }

    public bool Inactivo
    {
        get => _inactivo;
        set
        {
            if (_inactivo == value) return;
            _inactivo = value;
            Invalidate();
        }
    }

    protected override void OnMouseEnter(EventArgs e)
    {
        _encima = true;
        Invalidate();
        base.OnMouseEnter(e);
    }

    protected override void OnMouseLeave(EventArgs e)
    {
        _encima = false;
        _pulsado = false;
        Invalidate();
        base.OnMouseLeave(e);
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left)
        {
            _pulsado = true;
            Invalidate();
        }
        base.OnMouseDown(e);
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        _pulsado = false;
        Invalidate();
        base.OnMouseUp(e);
    }

    protected override void OnKeyUp(KeyEventArgs e)
    {
        if (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter)
        {
            e.Handled = true;
            OnClick(EventArgs.Empty);
        }
        base.OnKeyUp(e);
    }

    protected override void OnGotFocus(EventArgs e)
    {
        Invalidate();
        base.OnGotFocus(e);
    }

    protected override void OnLostFocus(EventArgs e)
    {
        Invalidate();
        base.OnLostFocus(e);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.Clear(BackColor);
        Suave(g);
        float pad = 12 * K;
        float d = Math.Min(Width, Height) - pad * 2;
        float cx = Width / 2f;
        float cy = Height / 2f;
        var c = new RectangleF(cx - d / 2, cy - d / 2, d, d);
        float hundido = _pulsado ? 0.97f : 1f;
        c = new RectangleF(cx - d * hundido / 2, cy - d * hundido / 2, d * hundido, d * hundido);

        if (_enMarcha)
        {
            Color acento = _inactivo ? Estilo.Ambar : Estilo.Verde;
            float pulso = (float)(0.5 + 0.5 * Math.Sin(_fase));
            float halo = 4 * K + 4 * K * pulso;
            using (var pen = new Pen(Color.FromArgb((int)(30 + 50 * (1 - pulso)), acento), 5 * K))
            {
                g.DrawEllipse(pen, RectangleF.Inflate(c, halo, halo));
            }
            using (var b = new SolidBrush(_encima ? Estilo.Superficie3 : Estilo.Superficie2)) g.FillEllipse(b, c);
            using (var pen = new Pen(acento, 3 * K)) g.DrawEllipse(pen, RectangleF.Inflate(c, -1.5f * K, -1.5f * K));
            float l = d * 0.25f;
            using GraphicsPath p = Estilo.Redondeado(new RectangleF(cx - l / 2, cy - l / 2, l, l), 5 * K);
            using var bt = new SolidBrush(Estilo.Texto);
            g.FillPath(bt, p);
        }
        else
        {
            Color fondo = _pulsado ? Estilo.NaranjaOscuro : _encima ? Estilo.Naranja2 : Estilo.Naranja;
            using (var pen = new Pen(Color.FromArgb(46, Estilo.Naranja), 5 * K)) g.DrawEllipse(pen, RectangleF.Inflate(c, 5 * K, 5 * K));
            using (var b = new SolidBrush(fondo)) g.FillEllipse(b, c);
            float l = d * 0.30f;
            float ox = d * 0.035f;
            var tri = new[]
            {
                new PointF(cx - l * 0.42f + ox, cy - l / 2),
                new PointF(cx + l * 0.58f + ox, cy),
                new PointF(cx - l * 0.42f + ox, cy + l / 2),
            };
            using GraphicsPath p = new();
            p.AddPolygon(tri);
            using var b2 = new SolidBrush(Color.White);
            using var pen2 = new Pen(Color.White, 4 * K) { LineJoin = LineJoin.Round };
            g.FillPath(b2, p);
            g.DrawPath(pen2, p);
        }

        if (Focused && ShowFocusCues)
        {
            using var pen = new Pen(Color.FromArgb(140, Estilo.Texto), Math.Max(1f, K)) { DashStyle = DashStyle.Dot };
            g.DrawEllipse(pen, RectangleF.Inflate(c, 9 * K, 9 * K));
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _animacion.Dispose();
        base.Dispose(disposing);
    }
}

/// <summary>Una tarjeta con filas «Título ……… valor» (y una barrita si la fila es un porcentaje).</summary>
internal sealed class TarjetaDatos : Pintado
{
    private sealed class Fila
    {
        public string Titulo = "";
        public string Valor = "";
        public Color Color = Estilo.Texto;
        public float? Barra;
    }

    private readonly List<Fila> _filas = new();
    private readonly Font _fuenteTitulo = Estilo.Fuente(9f);
    private readonly Font _fuenteValor = Estilo.Negrita(9.5f);

    public TarjetaDatos(params string[] titulos)
    {
        foreach (string t in titulos) _filas.Add(new Fila { Titulo = t });
        Size = new Size(360, 44 * titulos.Length);
    }

    public void Poner(int fila, string valor, Color? color = null, float? barra = null)
    {
        Fila f = _filas[fila];
        Color c = color ?? Estilo.Texto;
        if (f.Valor == valor && f.Color == c && f.Barra == barra) return;
        f.Valor = valor;
        f.Color = c;
        f.Barra = barra;
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.Clear(BackColor);
        Suave(g);
        var r = new RectangleF(0.5f, 0.5f, Width - 1f, Height - 1f);
        using (GraphicsPath p = Estilo.Redondeado(r, 14 * K))
        {
            using var b = new SolidBrush(Estilo.Superficie);
            g.FillPath(b, p);
            using var pen = new Pen(Estilo.Linea, Math.Max(1f, K));
            g.DrawPath(pen, p);
        }
        if (_filas.Count == 0) return;
        float h = (Height - 2) / (float)_filas.Count;
        int pad = (int)Math.Round(18 * K);
        using var linea = new Pen(Estilo.Linea, Math.Max(1f, K));
        for (int i = 0; i < _filas.Count; i++)
        {
            Fila f = _filas[i];
            int y = (int)Math.Round(1 + i * h);
            int alto = (int)Math.Round(h);
            if (i > 0) g.DrawLine(linea, pad, y, Width - pad, y);
            TextFormatFlags ft = TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            int anchoTitulo = Math.Min(TextRenderer.MeasureText(g, f.Titulo, _fuenteTitulo, Size.Empty, TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix).Width, (int)(Width * 0.5f));
            TextRenderer.DrawText(g, f.Titulo, _fuenteTitulo, new Rectangle(pad, y, anchoTitulo + 2, alto), Estilo.Texto3, ft);
            int izq = pad + anchoTitulo + (int)Math.Round(14 * K);
            var rv = new Rectangle(izq, y, Width - pad - izq, alto);
            TextFormatFlags fv = TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            TextRenderer.DrawText(g, f.Valor, _fuenteValor, rv, f.Color, fv);
            if (f.Barra is float v)
            {
                Size tv = TextRenderer.MeasureText(g, f.Valor, _fuenteValor, Size.Empty, TextFormatFlags.NoPadding | TextFormatFlags.SingleLine);
                float bw = 72 * K;
                float bh = 6 * K;
                float bx = Width - pad - tv.Width - 12 * K - bw;
                float by = y + alto / 2f - bh / 2;
                using (GraphicsPath p = Estilo.Redondeado(new RectangleF(bx, by, bw, bh), bh / 2))
                using (var b = new SolidBrush(Estilo.Superficie3))
                {
                    g.FillPath(b, p);
                }
                float lleno = Math.Clamp(v, 0f, 1f) * bw;
                if (lleno >= bh)
                {
                    using GraphicsPath p = Estilo.Redondeado(new RectangleF(bx, by, lleno, bh), bh / 2);
                    using var b = new SolidBrush(f.Color);
                    g.FillPath(b, p);
                }
            }
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _fuenteTitulo.Dispose();
            _fuenteValor.Dispose();
        }
        base.Dispose(disposing);
    }
}

/// <summary>Una línea fina de separación.</summary>
internal sealed class Separador : Control
{
    public Separador()
    {
        BackColor = Estilo.Linea;
        Height = 1;
    }
}
