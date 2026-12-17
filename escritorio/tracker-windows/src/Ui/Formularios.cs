using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace LibertyTracker;

/// <summary>Ventana oscura de la app: barra de título oscura, sin maximizar y con el icono de Liberty Seller.</summary>
internal class FormularioBase : Form
{
    public FormularioBase()
    {
        BackColor = Estilo.Fondo;
        ForeColor = Estilo.Texto;
        Font = Estilo.Fuente(9.75f);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Icon = Estilo.IconoApp();
        Text = "Liberty Seller Tracker";
        DoubleBuffered = true;
    }

    protected void Escalar(int ancho, int alto)
    {
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(ancho, alto);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Win32.VentanaOscura(Handle);
    }

    public void Traer()
    {
        if (!Visible) Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
        BringToFront();
    }
}

/// <summary>Una pregunta de sí o no con el aspecto de la app.</summary>
internal sealed class Dialogo : FormularioBase
{
    private Dialogo(string titulo, string texto, string si, string no, bool peligro)
    {
        SuspendLayout();
        Escalar(400, 206);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MinimizeBox = false;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.CenterParent;
        Text = titulo;

        Label t = Estilo.Etiqueta(titulo, Estilo.Negrita(12.5f), Estilo.Texto);
        t.Bounds = new Rectangle(26, 22, 348, 30);
        Label x = Estilo.Etiqueta(texto, Estilo.Fuente(9.75f), Estilo.Texto2, ContentAlignment.TopLeft);
        x.AutoEllipsis = false;
        x.Bounds = new Rectangle(26, 58, 348, 76);
        var bNo = new BotonPlano { Text = no, Variante = Variante.Secundario, DialogResult = DialogResult.No, Bounds = new Rectangle(26, 146, 166, 40) };
        var bSi = new BotonPlano { Text = si, Variante = peligro ? Variante.Peligro : Variante.Primario, DialogResult = DialogResult.Yes, Bounds = new Rectangle(208, 146, 166, 40) };
        Controls.AddRange(new Control[] { t, x, bNo, bSi });
        CancelButton = bNo;
        AcceptButton = bSi;
        ResumeLayout(false);
        Shown += (_, _) => bNo.Focus();
    }

    public static bool Preguntar(Form? duenio, string titulo, string texto, string si, string no = "Cancelar", bool peligro = false)
    {
        using var d = new Dialogo(titulo, texto, si, no, peligro);
        Form? visible = duenio != null && duenio.Visible && duenio.WindowState != FormWindowState.Minimized ? duenio : null;
        if (visible == null) d.StartPosition = FormStartPosition.CenterScreen;
        return d.ShowDialog(visible) == DialogResult.Yes;
    }
}

/// <summary>ENTRAR: el correo y la contraseña del ERP. La contraseña no se guarda; el ERP da una llave para este ordenador.</summary>
internal sealed class FormularioEntrar : FormularioBase
{
    private readonly Func<string, string, Task<string?>> _intentar;
    private readonly CajaDeTexto _correo;
    private readonly CajaDeTexto _clave;
    private readonly BotonPlano _entrar;
    private readonly Label _error;
    private bool _ocupado;

    public FormularioEntrar(Func<string, string, Task<string?>> intentar, string? correo, string? aviso)
    {
        _intentar = intentar;
        SuspendLayout();
        Escalar(400, 560);
        MinimizeBox = true;

        var logo = new PictureBox { Image = Estilo.Logo(), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(164, 38, 72, 72) };
        Label titulo = Estilo.Etiqueta("Liberty Seller Tracker", Estilo.Negrita(15f), Estilo.Texto, ContentAlignment.MiddleCenter);
        titulo.Bounds = new Rectangle(0, 122, 400, 34);
        Label sub = Estilo.Etiqueta("Entra con tu correo y tu contraseña del ERP", Estilo.Fuente(9.75f), Estilo.Texto2, ContentAlignment.MiddleCenter);
        sub.Bounds = new Rectangle(0, 158, 400, 22);

        Label lCorreo = Estilo.Etiqueta("Correo", Estilo.Negrita(9f), Estilo.Texto2);
        lCorreo.Bounds = new Rectangle(36, 206, 328, 20);
        _correo = new CajaDeTexto { Bounds = new Rectangle(36, 228, 328, 46), Pista = "nombre@libertyseller.com" };
        Label lClave = Estilo.Etiqueta("Contraseña", Estilo.Negrita(9f), Estilo.Texto2);
        lClave.Bounds = new Rectangle(36, 286, 328, 20);
        _clave = new CajaDeTexto(true) { Bounds = new Rectangle(36, 308, 328, 46) };

        _error = Estilo.Etiqueta(aviso ?? "", Estilo.Fuente(9.25f), aviso != null ? Estilo.Ambar : Estilo.Rojo, ContentAlignment.MiddleLeft);
        _error.AutoEllipsis = false;
        _error.Bounds = new Rectangle(36, 360, 328, 44);

        _entrar = new BotonPlano { Text = "Entrar", Variante = Variante.Primario, Font = Estilo.Negrita(10.5f), Bounds = new Rectangle(36, 410, 328, 48) };
        _entrar.Click += async (_, _) => await Entrar();

        LinkLabel privacidad = Estilo.Enlace("Qué mide esta app y quién lo ve", Config.UrlPrivacidad);
        privacidad.TextAlign = ContentAlignment.MiddleCenter;
        privacidad.Bounds = new Rectangle(0, 476, 400, 22);
        Label version = Estilo.Etiqueta("Versión " + Config.VersionApp, Estilo.Fuente(8.25f), Estilo.Texto3, ContentAlignment.MiddleCenter);
        version.Bounds = new Rectangle(0, 520, 400, 20);

        Controls.AddRange(new Control[] { logo, titulo, sub, lCorreo, _correo, lClave, _clave, _error, _entrar, privacidad, version });
        AcceptButton = _entrar;
        ResumeLayout(false);

        if (!string.IsNullOrWhiteSpace(correo)) _correo.Valor = correo;
        Shown += (_, _) =>
        {
            if (_correo.Valor.Length > 0) _clave.Caja.Focus();
            else _correo.Caja.Focus();
        };
    }

    private async Task Entrar()
    {
        if (_ocupado) return;
        string correo = _correo.Valor.Trim();
        string clave = _clave.Valor;
        if (correo.Length == 0 || !correo.Contains('@'))
        {
            Error("Escribe tu correo del ERP.");
            _correo.Caja.Focus();
            return;
        }
        if (clave.Length == 0)
        {
            Error("Escribe tu contraseña.");
            _clave.Caja.Focus();
            return;
        }
        _ocupado = true;
        _entrar.Enabled = false;
        _entrar.Text = "Entrando…";
        _error.Text = "";
        string? fallo;
        try
        {
            fallo = await _intentar(correo, clave);
        }
        catch (Exception e)
        {
            Registro.Error("Entrar", e);
            fallo = "Algo ha fallado al entrar. Vuelve a probar.";
        }
        if (IsDisposed) return;
        _ocupado = false;
        _entrar.Enabled = true;
        _entrar.Text = "Entrar";
        if (fallo != null)
        {
            Error(fallo);
            _clave.Valor = "";
            _clave.Caja.Focus();
        }
    }

    private void Error(string texto)
    {
        _error.ForeColor = Estilo.Rojo;
        _error.Text = texto;
    }
}

/// <summary>
/// LA VENTANA DE TODOS LOS DÍAS: el tiempo trabajado hoy, el botón de Empezar / Parar y lo que está midiendo (qué hay
/// delante, la actividad de la última hora, las capturas y si el ERP está al día). Al cerrarla se queda junto al reloj.
/// </summary>
internal sealed class FormularioPrincipal : FormularioBase
{
    private readonly Func<EstadoUi?> _leer;
    private readonly Label _hoy;
    private readonly Label _ayuda;
    private readonly Pildora _estado;
    private readonly BotonRedondo _boton;
    private readonly TarjetaDatos _datos;
    private readonly BotonPlano _cerrar;
    private readonly System.Windows.Forms.Timer _reloj = new() { Interval = 1000 };
    private bool _avisada;

    public FormularioPrincipal(Sesion sesion, Func<EstadoUi?> leer)
    {
        _leer = leer;
        SuspendLayout();
        Escalar(400, 640);
        MinimizeBox = true;

        var logo = new PictureBox { Image = Estilo.Logo(), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(24, 22, 36, 36) };
        Label app = Estilo.Etiqueta("Liberty Seller Tracker", Estilo.Negrita(10.5f), Estilo.Texto);
        app.Bounds = new Rectangle(70, 20, 180, 22);
        Label nombre = Estilo.Etiqueta(sesion.Nombre, Estilo.Fuente(9f), Estilo.Texto2);
        nombre.Bounds = new Rectangle(70, 41, 180, 20);
        _estado = new Pildora { Bounds = new Rectangle(248, 26, 128, 28) };
        var sep = new Separador { Bounds = new Rectangle(24, 78, 352, 1) };

        Label lHoy = Estilo.Etiqueta("TRABAJADO HOY", Estilo.Negrita(8f), Estilo.Texto3, ContentAlignment.MiddleCenter);
        lHoy.Bounds = new Rectangle(0, 100, 400, 18);
        _hoy = Estilo.Etiqueta("0:00:00", Estilo.Ligera(30f), Estilo.Texto, ContentAlignment.MiddleCenter);
        _hoy.Bounds = new Rectangle(0, 118, 400, 60);

        _boton = new BotonRedondo { Bounds = new Rectangle(122, 190, 156, 156) };
        _boton.Click += (_, _) => EmpezarParar?.Invoke();
        _ayuda = Estilo.Etiqueta("Pulsa para empezar a contar", Estilo.Fuente(9.25f), Estilo.Texto2, ContentAlignment.MiddleCenter);
        _ayuda.Bounds = new Rectangle(0, 350, 400, 22);

        _datos = new TarjetaDatos("Ahora", "Actividad · última hora", "Capturas", "ERP") { Bounds = new Rectangle(20, 388, 360, 180) };

        _cerrar = new BotonPlano { Text = "Cerrar sesión", Variante = Variante.Fantasma, Font = Estilo.Negrita(9f), Bounds = new Rectangle(14, 586, 128, 36) };
        _cerrar.Click += (_, _) => CerrarSesion?.Invoke();
        LinkLabel privacidad = Estilo.Enlace("Qué se mide", Config.UrlPrivacidad);
        privacidad.TextAlign = ContentAlignment.MiddleRight;
        privacidad.Bounds = new Rectangle(220, 586, 160, 36);

        Controls.AddRange(new Control[] { logo, app, nombre, _estado, sep, lHoy, _hoy, _boton, _ayuda, _datos, _cerrar, privacidad });
        ResumeLayout(false);

        _reloj.Tick += (_, _) =>
        {
            if (Visible && WindowState != FormWindowState.Minimized) Refrescar();
        };
        _reloj.Start();
        Shown += (_, _) => Refrescar();
    }

    public event Action? EmpezarParar;

    public event Action? CerrarSesion;

    /// <summary>Se ha cerrado la ventana (sigue abierta junto al reloj): la primera vez se avisa.</summary>
    public event Action? Escondida;

    public bool PermitirCierre { get; set; }

    public void Ocupado(bool si)
    {
        _cerrar.Enabled = !si;
        _boton.Enabled = !si;
        if (si) _ayuda.Text = "Enviando lo último al ERP…";
    }

    public void Refrescar()
    {
        EstadoUi? e = _leer();
        if (e == null) return;
        long ahora = Reloj.AhoraMs();
        var t = TimeSpan.FromSeconds(Math.Max(0, e.HoySeg));
        _hoy.Text = $"{(int)t.TotalHours}:{t.Minutes:00}:{t.Seconds:00}";
        _boton.EnMarcha = e.EnMarcha;
        _boton.Inactivo = e.Inactivo;
        if (_boton.Enabled) _ayuda.Text = e.EnMarcha ? (e.Inactivo ? "Sin actividad: cuenta como inactivo · pulsa para parar" : "Contando · pulsa para parar") : "Pulsa para empezar a contar";
        if (!e.EnMarcha) _estado.Poner("Parado", Estilo.Texto3);
        else if (e.Inactivo) _estado.Poner("Inactivo", Estilo.Ambar);
        else _estado.Poner("Trabajando", Estilo.Verde);

        if (!e.EnMarcha) _datos.Poner(0, "El contador está parado", Estilo.Texto3);
        else if (e.Plano?.App == null) _datos.Poner(0, "—", Estilo.Texto3);
        else _datos.Poner(0, e.Plano.Dominio != null ? $"{e.Plano.App} · {e.Plano.Dominio}" : e.Plano.App);

        if (e.ActividadHora is int a)
        {
            Color c = a >= 50 ? Estilo.Verde : a >= 25 ? Estilo.Ambar : Estilo.Rojo;
            _datos.Poner(1, $"{a} %", c, a / 100f);
        }
        else
        {
            _datos.Poner(1, "—", Estilo.Texto3);
        }

        int cada = e.Ajustes.CapturasCadaMin;
        if (cada <= 0) _datos.Poner(2, "Desactivadas", Estilo.Texto3);
        else if (e.UltimaCapturaMs is long u) _datos.Poner(2, $"Una cada {cada} min · última {Texto.HaceCuanto(u, ahora)}");
        else _datos.Poner(2, $"Una cada {cada} min, en un momento al azar", Estilo.Texto2);

        string pendiente = e.MinutosSinEnviar > 2 || e.CapturasEnCola > 0
            ? $" · {Texto.Horas(e.MinutosSinEnviar * 60)} y {e.CapturasEnCola} capturas por enviar"
            : "";
        if (e.ErrorSync != null) _datos.Poner(3, e.ErrorSync + pendiente, Estilo.Ambar);
        else if (e.UltimaSyncOkMs is long s) _datos.Poner(3, "Al día · " + Texto.HaceCuanto(s, ahora), Estilo.Verde);
        else _datos.Poner(3, "Conectando…", Estilo.Texto2);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!PermitirCierre && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            if (!_avisada)
            {
                _avisada = true;
                Escondida?.Invoke();
            }
            return;
        }
        base.OnFormClosing(e);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _reloj.Dispose();
        base.Dispose(disposing);
    }
}
