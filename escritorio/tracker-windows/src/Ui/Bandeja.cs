using System;
using System.Drawing;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>
/// EL ICONO JUNTO AL RELOJ: siempre visible mientras la app está abierta. Verde = contando, ámbar = inactivo, gris =
/// parado. Con un clic se abre la ventana; con el botón derecho, Abrir / Empezar-Parar / Salir.
/// </summary>
internal sealed class Bandeja : IDisposable
{
    private sealed class ColoresMenu : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground => Estilo.Superficie;
        public override Color ImageMarginGradientBegin => Estilo.Superficie;
        public override Color ImageMarginGradientMiddle => Estilo.Superficie;
        public override Color ImageMarginGradientEnd => Estilo.Superficie;
        public override Color MenuBorder => Estilo.Linea;
        public override Color MenuItemBorder => Estilo.Superficie3;
        public override Color MenuItemSelected => Estilo.Superficie3;
        public override Color SeparatorDark => Estilo.Linea;
        public override Color SeparatorLight => Estilo.Superficie;
        public override Color CheckBackground => Estilo.Superficie3;
        public override Color CheckSelectedBackground => Estilo.Superficie3;
        public override Color CheckPressedBackground => Estilo.Superficie3;
    }

    private readonly NotifyIcon _icono;
    private readonly ContextMenuStrip _menu;
    private readonly ToolStripMenuItem _abrir;
    private readonly ToolStripMenuItem _empezar;
    private readonly Icon _verde;
    private readonly Icon _ambar;
    private readonly Icon _gris;
    private string _clave = "";

    public Bandeja()
    {
        Size tam = SystemInformation.SmallIconSize;
        _verde = Estilo.Icono("bandeja-verde.ico", tam);
        _ambar = Estilo.Icono("bandeja-ambar.ico", tam);
        _gris = Estilo.Icono("bandeja-gris.ico", tam);

        _menu = new ContextMenuStrip
        {
            Renderer = new ToolStripProfessionalRenderer(new ColoresMenu()) { RoundedEdges = false },
            ShowImageMargin = false,
            ShowCheckMargin = !Config.Empaquetada,
            Font = Estilo.Fuente(9.5f),
        };
        _abrir = new ToolStripMenuItem("Abrir Liberty Seller Tracker") { Font = Estilo.Negrita(9.5f) };
        _abrir.Click += (_, _) => Abrir?.Invoke();
        _empezar = new ToolStripMenuItem("Empezar") { Enabled = false };
        _empezar.Click += (_, _) => EmpezarParar?.Invoke();
        var salir = new ToolStripMenuItem("Salir");
        salir.Click += (_, _) => Salir?.Invoke();
        _menu.Items.Add(_abrir);
        _menu.Items.Add(_empezar);
        _menu.Items.Add(new ToolStripSeparator());
        if (Inicio.Disponible)
        {
            var inicio = new ToolStripMenuItem("Abrir al encender el ordenador") { CheckOnClick = true };
            _menu.Opening += (_, _) => inicio.Checked = Inicio.Activado;
            inicio.Click += (_, _) => Inicio.Poner(inicio.Checked);
            _menu.Items.Add(inicio);
            _menu.Items.Add(new ToolStripSeparator());
        }
        _menu.Items.Add(salir);
        foreach (ToolStripItem i in _menu.Items) i.ForeColor = Estilo.Texto;

        _icono = new NotifyIcon
        {
            Icon = _gris,
            Text = "Liberty Seller Tracker",
            ContextMenuStrip = _menu,
            Visible = true,
        };
        _icono.MouseClick += (_, e) =>
        {
            if (e.Button == MouseButtons.Left) Abrir?.Invoke();
        };
        _icono.BalloonTipClicked += (_, _) => Abrir?.Invoke();
    }

    public event Action? Abrir;

    public event Action? EmpezarParar;

    public event Action? Salir;

    public void Poner(EstadoUi? e)
    {
        string texto;
        Icon icono;
        if (e == null)
        {
            icono = _gris;
            texto = "Liberty Seller Tracker · sin entrar";
            _empezar.Enabled = false;
            _empezar.Text = "Empezar";
        }
        else
        {
            string hoy = Texto.Horas(e.HoySeg);
            icono = !e.EnMarcha ? _gris : e.Inactivo ? _ambar : _verde;
            string estado = !e.EnMarcha ? "Parado" : e.Inactivo ? "Inactivo" : "Trabajando";
            texto = $"Liberty Seller Tracker · {estado} · hoy {hoy}";
            _empezar.Enabled = true;
            _empezar.Text = e.EnMarcha ? "Parar el contador" : "Empezar a contar";
        }
        if (texto.Length > 120) texto = texto.Substring(0, 120);
        string clave = texto + icono.GetHashCode();
        if (clave == _clave) return;
        _clave = clave;
        _icono.Icon = icono;
        _icono.Text = texto;
    }

    public void Aviso(string titulo, string texto)
    {
        try
        {
            _icono.ShowBalloonTip(6000, titulo, texto, ToolTipIcon.None);
        }
        catch (Exception e)
        {
            Registro.Error("Aviso", e);
        }
    }

    public void Dispose()
    {
        _icono.Visible = false;
        _icono.Dispose();
        _menu.Dispose();
        _verde.Dispose();
        _ambar.Dispose();
        _gris.Dispose();
    }
}
