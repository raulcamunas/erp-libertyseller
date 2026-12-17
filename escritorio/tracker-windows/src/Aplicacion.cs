using System;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LibertyTracker;

/// <summary>Abrir con Windows (solo la versión suelta; la de la Microsoft Store lo hace con su tarea de inicio).</summary>
internal static class Inicio
{
    private const string Clave = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string Nombre = "LibertySellerTracker";

    public static bool Disponible => !Config.Empaquetada && Environment.ProcessPath != null;

    public static bool Activado
    {
        get
        {
            try
            {
                using RegistryKey? k = Registry.CurrentUser.OpenSubKey(Clave);
                return k?.GetValue(Nombre) is string;
            }
            catch (Exception)
            {
                return false;
            }
        }
    }

    public static void Poner(bool si)
    {
        try
        {
            using RegistryKey k = Registry.CurrentUser.CreateSubKey(Clave);
            if (si) k.SetValue(Nombre, $"\"{Environment.ProcessPath}\"");
            else k.DeleteValue(Nombre, false);
        }
        catch (Exception e)
        {
            Registro.Error("Abrir con Windows", e);
        }
    }
}

/// <summary>
/// LA APP: el icono junto al reloj, la ventana de entrar o la principal y el motor. Sin sesión guardada pide el correo y
/// la contraseña; con sesión, abre la ventana principal (y si se cerró contando hace menos de 10 min, sigue contando).
/// </summary>
internal sealed class Aplicacion : ApplicationContext
{
    private readonly Control _ui;
    private readonly Bandeja _bandeja;
    private readonly RegisteredWaitHandle _espera;
    private readonly System.Windows.Forms.Timer _refresco = new() { Interval = 2000 };
    private Motor? _motor;
    private FormularioEntrar? _entrar;
    private FormularioPrincipal? _principal;
    private bool _saliendo;

    public Aplicacion(EventWaitHandle mostrar)
    {
        _ui = new Control();
        _ui.CreateControl();
        _ = _ui.Handle;

        _bandeja = new Bandeja();
        _bandeja.Abrir += Mostrar;
        _bandeja.EmpezarParar += EmpezarParar;
        _bandeja.Salir += () => _ = Salir();

        _espera = ThreadPool.RegisterWaitForSingleObject(mostrar, (_, _) => EnUi(Mostrar), null, Timeout.Infinite, false);
        SystemEvents.SessionEnding += AlApagar;

        _refresco.Tick += (_, _) => _bandeja.Poner(_motor?.Instantanea());
        _refresco.Start();

        Registro.Info($"Arranca la versión {Config.VersionApp} contra {Config.Servidor}");
        Sesion? s = Almacen.LeerSesion();
        if (s != null)
        {
            IniciarMotor(s, null);
            MostrarPrincipal(s);
        }
        else
        {
            MostrarEntrar(null);
        }
    }

    private void EnUi(Action a)
    {
        if (_ui.IsDisposed) return;
        try
        {
            _ui.BeginInvoke(a);
        }
        catch (InvalidOperationException)
        {
            // cerrándose
        }
    }

    private void IniciarMotor(Sesion s, Ajustes? a)
    {
        var m = new Motor(s);
        if (a != null) m.AplicarAjustesIniciales(a);
        m.SesionAnulada += () => EnUi(SesionAnulada);
        m.Aviso += (t, x) => EnUi(() => _bandeja.Aviso(t, x));
        m.Arrancar();
        _motor = m;
        _bandeja.Poner(m.Instantanea());
    }

    private void Mostrar()
    {
        if (_saliendo) return;
        if (_principal != null) _principal.Traer();
        else if (_entrar != null) _entrar.Traer();
        else MostrarEntrar(null);
    }

    private void MostrarEntrar(string? aviso)
    {
        if (_entrar != null)
        {
            _entrar.Traer();
            return;
        }
        var f = new FormularioEntrar(Entrar, Almacen.LeerCorreo(), aviso);
        f.FormClosed += (_, _) =>
        {
            if (ReferenceEquals(_entrar, f)) _entrar = null;
        };
        _entrar = f;
        f.Show();
        f.Activate();
    }

    private void MostrarPrincipal(Sesion s)
    {
        var f = new FormularioPrincipal(s, () => _motor?.Instantanea());
        f.EmpezarParar += EmpezarParar;
        f.CerrarSesion += () => _ = CerrarSesion();
        f.Escondida += () => _bandeja.Aviso("Sigue abierta aquí", "Liberty Seller Tracker sigue contando junto al reloj. Haz clic en el icono para abrirla.");
        f.FormClosed += (_, _) =>
        {
            if (ReferenceEquals(_principal, f)) _principal = null;
        };
        _principal = f;
        f.Show();
        f.Activate();
    }

    private async Task<string?> Entrar(string correo, string clave)
    {
        try
        {
            using var api = new Api(Config.Servidor);
            (Sesion s, Ajustes a) = await api.Entrar(correo, clave, CancellationToken.None);
            Almacen.GuardarSesion(s);
            Almacen.GuardarAjustes(a);
            Almacen.GuardarCorreo(correo);
            Registro.Info("Sesión abierta");
            IniciarMotor(s, a);
            _motor?.Empezar();
            MostrarPrincipal(s);
            FormularioEntrar? f = _entrar;
            _entrar = null;
            f?.Close();
            return null;
        }
        catch (ErrorApi e)
        {
            if (e.SinConexion) return "No hay conexión con el ERP. Revisa internet y vuelve a probar.";
            if (e.FaltaMigracion) return "El ERP todavía no está preparado para esta app. Avisa a tu responsable.";
            return e.Message;
        }
    }

    private void EmpezarParar()
    {
        Motor? m = _motor;
        if (m == null) return;
        if (m.EnMarcha) m.Parar();
        else m.Empezar();
        _principal?.Refrescar();
        _bandeja.Poner(m.Instantanea());
    }

    private async Task CerrarSesion()
    {
        Motor? m = _motor;
        if (m == null) return;
        if (!Dialogo.Preguntar(_principal, "¿Cerrar la sesión?",
                "Se para el contador y se manda al ERP lo que falte. Para volver a usar la app tendrás que entrar otra vez con tu correo y tu contraseña.",
                "Cerrar sesión", "Cancelar", true))
        {
            return;
        }
        _principal?.Ocupado(true);
        _motor = null;
        try
        {
            await m.Cerrar(true);
        }
        catch (Exception e)
        {
            Registro.Error("Cerrar la sesión", e);
        }
        m.Dispose();
        Almacen.BorrarSesion();
        Registro.Info("Sesión cerrada");
        FormularioPrincipal? f = _principal;
        _principal = null;
        if (f != null)
        {
            f.PermitirCierre = true;
            f.Close();
        }
        _bandeja.Poner(null);
        MostrarEntrar(null);
    }

    private void SesionAnulada()
    {
        Motor? m = _motor;
        if (m == null) return;
        _motor = null;
        m.Detener();
        m.Dispose();
        Almacen.BorrarSesion();
        FormularioPrincipal? f = _principal;
        _principal = null;
        if (f != null)
        {
            f.PermitirCierre = true;
            f.Close();
        }
        _bandeja.Poner(null);
        _bandeja.Aviso("Se ha cerrado tu sesión", "Tu sesión se ha cerrado desde el ERP. Vuelve a entrar con tu correo y tu contraseña.");
        MostrarEntrar("Tu sesión se ha cerrado desde el ERP. Vuelve a entrar.");
    }

    private async Task Salir()
    {
        if (_saliendo) return;
        Motor? m = _motor;
        if (m != null && m.EnMarcha && !Dialogo.Preguntar(_principal, "¿Salir de la app?",
                "El contador se parará y no contarán tus horas hasta que vuelvas a abrir Liberty Seller Tracker.",
                "Salir", "Seguir contando"))
        {
            return;
        }
        _saliendo = true;
        _principal?.Ocupado(true);
        if (m != null)
        {
            _motor = null;
            try
            {
                await m.Cerrar(false);
            }
            catch (Exception e)
            {
                Registro.Error("Salir", e);
            }
            m.Dispose();
        }
        Registro.Info("La app se cierra");
        Terminar();
    }

    private void AlApagar(object? sender, SessionEndingEventArgs e)
    {
        _motor?.ApagadoDeWindows();
    }

    private void Terminar()
    {
        SystemEvents.SessionEnding -= AlApagar;
        _espera.Unregister(null);
        _refresco.Stop();
        if (_principal != null)
        {
            _principal.PermitirCierre = true;
            _principal.Close();
        }
        _entrar?.Close();
        _bandeja.Dispose();
        ExitThread();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _refresco.Dispose();
            _ui.Dispose();
        }
        base.Dispose(disposing);
    }
}
