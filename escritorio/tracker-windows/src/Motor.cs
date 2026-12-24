using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace LibertyTracker;

/// <summary>Lo que enseña la ventana (una foto del estado, para el hilo de la interfaz).</summary>
internal sealed class EstadoUi
{
    public bool EnMarcha { get; init; }
    public bool Inactivo { get; init; }
    public double HoySeg { get; init; }
    public int? ActividadHora { get; init; }
    public PrimerPlano? Plano { get; init; }
    public long? UltimaCapturaMs { get; init; }
    public long? UltimaSyncOkMs { get; init; }
    public string? ErrorSync { get; init; }
    public int CapturasEnCola { get; init; }
    public int MinutosSinEnviar { get; init; }
    public Ajustes Ajustes { get; init; } = new();
}

/// <summary>
/// EL MOTOR: un hilo que cada segundo mira si hubo teclado o ratón, qué hay delante y si toca captura, y se lo pasa al
/// contador. Cada minuto manda lo nuevo al ERP (y recoge los ajustes); las capturas se suben aparte. Todo lo que se
/// mide se guarda en disco cada 30 s, así que un apagón o un cierre no pierden nada.
/// </summary>
internal sealed class Motor : IDisposable
{
    private const int Lote = 1500;

    private readonly object _c = new();
    private readonly object _cGuardar = new();
    private readonly Contador _contador = new();
    private readonly Planificador _planificador = new();
    private readonly VentanaActiva _ventana = new();
    private readonly Api _api;
    private readonly Sesion _sesion;
    private readonly ManualResetEventSlim _salir = new(false);
    private Thread? _hilo;
    private Ajustes _ajustes;
    private volatile bool _bloqueado;
    private volatile bool _syncPedida;
    private volatile string? _errorSync;
    private int _sincronizando;
    private int _subiendo;
    private int _sesionAnulada;
    private int _capturasEnCola;
    private long _tickPrevio;
    private long _ultimaSyncTick;
    private long _ultimoGuardadoTick;
    private long _proximaSubidaTick;
    private long _ultimaCapturaMs;
    private long _ultimaSyncOkMs;
    private uint _dwPrevio;
    private Win32.POINT _pos;
    private double _activoParadoSeg;
    private long _ultimoRecordatorioTick = long.MinValue / 2;
    private byte[]? _ultimoGuardado;

    public Motor(Sesion sesion)
    {
        _sesion = sesion;
        _api = new Api(Config.Servidor) { Token = sesion.Token };
        _ajustes = Almacen.LeerAjustes();
        _contador.InactivoTrasSeg = _ajustes.InactivoTrasMin * 60;
        EstadoGuardado? guardado = Almacen.LeerEstado();
        if (guardado != null) _contador.Importar(guardado, sesion.Id, Reloj.AhoraMs());
        _capturasEnCola = Cola.Cuantas(sesion.Id);
        SystemEvents.SessionSwitch += AlCambiarDeSesion;
    }

    /// <summary>La sesión se ha cerrado desde el ERP (o la llave ya no vale): hay que volver a entrar.</summary>
    public event Action? SesionAnulada;

    /// <summary>Un aviso para la bandeja (título, texto).</summary>
    public event Action<string, string>? Aviso;

    public Sesion Sesion => _sesion;

    public bool EnMarcha
    {
        get
        {
            lock (_c) return _contador.EnMarcha;
        }
    }

    public void Arrancar()
    {
        _tickPrevio = Environment.TickCount64;
        _dwPrevio = Win32.UltimaEntradaTick();
        Win32.GetCursorPos(out _pos);
        _ultimaSyncTick = Environment.TickCount64 - 55_000; // la primera, en unos segundos
        _hilo = new Thread(Bucle) { IsBackground = true, Name = "Contador" };
        _hilo.Start();
    }

    public void AplicarAjustesIniciales(Ajustes a)
    {
        lock (_c) AplicarAjustes(a);
    }

    public void Empezar()
    {
        lock (_c) _contador.Empezar(Reloj.AhoraMs());
        Registro.Info("Empieza el contador");
        _syncPedida = true;
        Guardar();
    }

    public void Parar()
    {
        lock (_c) _contador.Parar(Reloj.AhoraMs());
        Registro.Info("Se para el contador");
        _syncPedida = true;
        Guardar();
    }

    public EstadoUi Instantanea()
    {
        long ahora = Reloj.AhoraMs();
        long hoy = Reloj.InicioDeHoyMs();
        lock (_c)
        {
            return new EstadoUi
            {
                EnMarcha = _contador.EnMarcha,
                // La persona no ve si está inactiva ni se le descuenta (24 dic 2026): cuenta normal y la inactividad se ve en el ERP
                Inactivo = false,
                HoySeg = _contador.ContadoEntre(hoy, hoy + 86_400_000),
                ActividadHora = _contador.ActividadEntre(ahora - 3_600_000, ahora + 1),
                Plano = _contador.Plano,
                UltimaCapturaMs = _ultimaCapturaMs > 0 ? _ultimaCapturaMs : null,
                UltimaSyncOkMs = _ultimaSyncOkMs > 0 ? _ultimaSyncOkMs : null,
                ErrorSync = _errorSync,
                CapturasEnCola = _capturasEnCola,
                MinutosSinEnviar = _contador.MinutosSinEnviar,
                Ajustes = _ajustes,
            };
        }
    }

    private void Bucle()
    {
        while (!_salir.Wait(1000))
        {
            try
            {
                Paso();
            }
            catch (Exception e)
            {
                Registro.Error("Fallo en el contador", e);
            }
        }
    }

    private void Paso()
    {
        long tick = Environment.TickCount64;
        double dt = (tick - _tickPrevio) / 1000.0;
        _tickPrevio = tick;
        // más de 5 s sin pasar por aquí = el ordenador estuvo suspendido: ese hueco no cuenta
        double seg = dt > 5 || dt < 0 ? 0 : dt;

        uint dw = Win32.UltimaEntradaTick();
        bool entrada = dw != _dwPrevio;
        _dwPrevio = dw;
        long msDesde = Win32.MsDesde(dw);

        double px = 0;
        if (Win32.GetCursorPos(out Win32.POINT pos))
        {
            double dx = pos.X - _pos.X;
            double dy = pos.Y - _pos.Y;
            px = Math.Sqrt(dx * dx + dy * dy);
            if (px > 20_000) px = 0;
            _pos = pos;
        }

        bool bloqueado = _bloqueado;
        PrimerPlano? plano = null;
        if (!bloqueado)
        {
            try
            {
                plano = _ventana.Leer();
            }
            catch (Exception e)
            {
                Registro.Error("No se ha podido leer la ventana activa", e);
            }
        }
        long ahora = Reloj.AhoraMs();

        bool enMarcha, inactivo, paradoSolo, tocaCaptura = false;
        lock (_c)
        {
            bool antes = _contador.EnMarcha;
            _contador.Tick(new Muestra
            {
                AhoraMs = ahora,
                Segundos = seg,
                Entrada = entrada,
                Raton = entrada && px > 0,
                Px = px,
                MsDesdeEntrada = msDesde,
                Bloqueado = bloqueado,
                Plano = plano,
            });
            enMarcha = _contador.EnMarcha;
            inactivo = _contador.Inactivo;
            paradoSolo = antes && !enMarcha && _contador.ParadoPorInactividad;
            if (enMarcha && !inactivo && !bloqueado) tocaCaptura = _planificador.Toca(ahora, _ajustes.CapturasCadaMin);
        }

        if (paradoSolo)
        {
            Registro.Info("El contador se para solo tras una hora inactivo");
            Aviso?.Invoke("El contador se ha parado", "Llevabas una hora sin tocar el ordenador. Pulsa «Empezar» cuando vuelvas.");
            _syncPedida = true;
        }

        // Recordatorio: trabajando con el contador parado (unos 3 min de actividad), como mucho cada 30 min
        if (!enMarcha && !bloqueado)
        {
            if (msDesde < 20_000) _activoParadoSeg += seg;
            else _activoParadoSeg = Math.Max(0, _activoParadoSeg - seg / 3);
            if (_activoParadoSeg >= 180 && tick - _ultimoRecordatorioTick > 30 * 60_000)
            {
                _ultimoRecordatorioTick = tick;
                _activoParadoSeg = 0;
                Aviso?.Invoke("¿Estás trabajando?", "El contador está parado. Pulsa «Empezar» en Liberty Seller Tracker para que cuenten tus horas.");
            }
        }
        else
        {
            _activoParadoSeg = 0;
        }

        if (tocaCaptura) Capturar(ahora, plano);
        if (_syncPedida || tick - _ultimaSyncTick >= 60_000) LanzarSincronizacion();
        if (Volatile.Read(ref _capturasEnCola) > 0 && tick >= Interlocked.Read(ref _proximaSubidaTick)) LanzarSubida();
        if (tick - _ultimoGuardadoTick >= 30_000)
        {
            _ultimoGuardadoTick = tick;
            Guardar();
        }
    }

    private void Capturar(long ahora, PrimerPlano? plano)
    {
        try
        {
            bool desenfocar = _ajustes.Desenfocar;
            Captura c = Capturador.Tomar(desenfocar);
            int? actividad;
            lock (_c) actividad = _contador.ActividadEntre(ahora - 10 * 60_000, ahora + 1);
            Cola.Guardar(_sesion.Id, c, ahora, new DatosCaptura
            {
                Tomada = Reloj.Iso(ahora),
                Ancho = c.Ancho,
                Alto = c.Alto,
                Pantallas = c.Pantallas,
                Actividad = actividad,
                App = plano?.App,
                Titulo = plano?.Titulo,
                Dominio = plano?.Dominio,
                Desenfocada = desenfocar,
            });
            Cola.Recortar(_sesion.Id, ahora);
            // la captura de toda la pantalla pasa por memoria grande (decenas de MB con un 4K): se devuelve al momento
            // en vez de esperar a que .NET lo decida, para que la app no se quede ocupando RAM entre captura y captura
            GCSettings.LargeObjectHeapCompactionMode = GCLargeObjectHeapCompactionMode.CompactOnce;
            GC.Collect(2, GCCollectionMode.Forced, true, true);
            _ultimaCapturaMs = ahora;
            Volatile.Write(ref _capturasEnCola, Cola.Cuantas(_sesion.Id));
            Interlocked.Exchange(ref _proximaSubidaTick, 0);
        }
        catch (Exception e)
        {
            Registro.Error("No se ha podido hacer la captura", e);
        }
    }

    private void LanzarSincronizacion()
    {
        if (Interlocked.CompareExchange(ref _sincronizando, 1, 0) != 0) return;
        _syncPedida = false;
        _ultimaSyncTick = Environment.TickCount64;
        Task.Run(async () =>
        {
            try
            {
                await Sincronizar(CancellationToken.None).ConfigureAwait(false);
            }
            catch (Exception e)
            {
                Registro.Error("Sincronización", e);
            }
            finally
            {
                Volatile.Write(ref _sincronizando, 0);
            }
        });
    }

    private async Task<bool> Sincronizar(CancellationToken ct)
    {
        List<(Minuto Minuto, int Version)> minutos;
        List<Uso> usos;
        JsonObject cuerpo;
        lock (_c)
        {
            minutos = _contador.MinutosPendientes(Lote);
            usos = _contador.UsosParaEnviar(Lote);
            string estado = !_contador.EnMarcha ? "parado" : _contador.Inactivo || _bloqueado ? "inactivo" : "trabajando";
            cuerpo = Envio.Cuerpo(minutos.Select(x => x.Minuto), usos, estado, _contador.EnMarcha ? _contador.Plano : null, Config.VersionApp);
        }
        try
        {
            Ajustes a = await _api.Sincronizar(cuerpo, ct).ConfigureAwait(false);
            lock (_c)
            {
                _contador.MinutosEnviados(minutos);
                _contador.UsosEnviados(usos);
                _contador.Limpiar(Reloj.AhoraMs());
                AplicarAjustes(a);
            }
            Interlocked.Exchange(ref _ultimaSyncOkMs, Reloj.AhoraMs());
            _errorSync = null;
            if (minutos.Count >= Lote || usos.Count >= Lote) _syncPedida = true;
            return true;
        }
        catch (ErrorApi e) when (e.Estado == 401)
        {
            Anulada();
            return false;
        }
        catch (ErrorApi e)
        {
            _errorSync = e.SinConexion ? "Sin conexión" : e.FaltaMigracion ? "El ERP aún no está preparado" : e.Message;
            return false;
        }
    }

    private void AplicarAjustes(Ajustes a)
    {
        bool cambia = a.CapturasCadaMin != _ajustes.CapturasCadaMin || a.Desenfocar != _ajustes.Desenfocar || a.InactivoTrasMin != _ajustes.InactivoTrasMin;
        _ajustes = a;
        _contador.InactivoTrasSeg = a.InactivoTrasMin * 60;
        if (cambia)
        {
            Registro.Info($"Ajustes nuevos: capturas cada {a.CapturasCadaMin} min, inactivo tras {a.InactivoTrasMin} min, desenfocar {a.Desenfocar}");
            try
            {
                Almacen.GuardarAjustes(a);
            }
            catch (Exception e)
            {
                Registro.Error("No se han podido guardar los ajustes", e);
            }
        }
    }

    private void LanzarSubida()
    {
        if (Interlocked.CompareExchange(ref _subiendo, 1, 0) != 0) return;
        Task.Run(async () =>
        {
            try
            {
                await SubirCapturas(CancellationToken.None).ConfigureAwait(false);
            }
            catch (Exception e)
            {
                Registro.Error("Subida de capturas", e);
                Interlocked.Exchange(ref _proximaSubidaTick, Environment.TickCount64 + 120_000);
            }
            finally
            {
                Volatile.Write(ref _capturasEnCola, Cola.Cuantas(_sesion.Id));
                Volatile.Write(ref _subiendo, 0);
            }
        });
    }

    private async Task SubirCapturas(CancellationToken ct)
    {
        foreach (string b in Cola.Pendientes(_sesion.Id).Take(30))
        {
            byte[] grande, mini;
            string datos;
            try
            {
                grande = File.ReadAllBytes(b + ".jpg");
                mini = File.ReadAllBytes(b + "-m.jpg");
                datos = File.ReadAllText(b + ".json");
            }
            catch (IOException)
            {
                Cola.Borrar(b);
                continue;
            }
            try
            {
                await _api.SubirCaptura(grande, mini, datos, ct).ConfigureAwait(false);
                Cola.Borrar(b);
            }
            catch (ErrorApi e) when (e.Estado == 401)
            {
                Anulada();
                return;
            }
            catch (ErrorApi e) when (e.Estado == 400 || e.Estado == 413 || e.Estado == 415)
            {
                Registro.Error($"El ERP rechaza una captura ({e.Estado}): {e.Message}");
                Cola.Borrar(b);
            }
            catch (ErrorApi e)
            {
                Interlocked.Exchange(ref _proximaSubidaTick, Environment.TickCount64 + (e.SinConexion ? 60_000 : 180_000));
                return;
            }
        }
    }

    private void Anulada()
    {
        if (Interlocked.Exchange(ref _sesionAnulada, 1) != 0) return;
        Registro.Info("La sesión ya no vale (se ha cerrado desde el ERP)");
        SesionAnulada?.Invoke();
    }

    public void Guardar()
    {
        try
        {
            // un guardado a la vez (lo llaman el hilo del contador y la ventana): uno viejo no pisa a uno nuevo
            lock (_cGuardar)
            {
                EstadoGuardado e;
                long desde = Math.Min(Reloj.InicioDeHoyMs(), Reloj.AhoraMs() - 2 * 3_600_000L);
                lock (_c) e = _contador.Exportar(_sesion.Id, desde);
                byte[] json = JsonSerializer.SerializeToUtf8Bytes(e);
                // igual que lo último guardado (parado, sin nada nuevo): no se toca el disco
                if (_ultimoGuardado != null && json.AsSpan().SequenceEqual(_ultimoGuardado)) return;
                Almacen.GuardarEstado(json);
                _ultimoGuardado = json;
            }
        }
        catch (Exception ex)
        {
            Registro.Error("No se ha podido guardar el estado", ex);
        }
    }

    /// <summary>La sesión ya no vale: se para el hilo y se guarda todo (si vuelve a entrar la misma persona, se manda lo pendiente).</summary>
    public void Detener()
    {
        _salir.Set();
        _hilo?.Join(3000);
        Guardar();
    }

    /// <summary>Windows se apaga: se guarda todo tal cual (si vuelve en menos de 10 min, el contador sigue en marcha).</summary>
    public void ApagadoDeWindows()
    {
        _salir.Set();
        Guardar();
    }

    /// <summary>Salir de la app o cerrar la sesión: se para el contador, se manda lo último y, al cerrar sesión, se borra todo lo de esta persona.</summary>
    public async Task Cerrar(bool cerrarSesion)
    {
        lock (_c) _contador.Parar(Reloj.AhoraMs());
        _salir.Set();
        _hilo?.Join(3000);
        SystemEvents.SessionSwitch -= AlCambiarDeSesion;
        Guardar();
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(cerrarSesion ? 20 : 8));
        for (int i = 0; i < 50 && Volatile.Read(ref _sincronizando) == 1; i++) await Task.Delay(100).ConfigureAwait(false);
        bool enviado = false;
        try
        {
            enviado = await Sincronizar(cts.Token).ConfigureAwait(false);
        }
        catch (Exception e)
        {
            Registro.Error("Último envío", e);
        }
        if (cerrarSesion)
        {
            try
            {
                if (Volatile.Read(ref _subiendo) == 0) await SubirCapturas(cts.Token).ConfigureAwait(false);
            }
            catch (Exception e)
            {
                Registro.Error("Últimas capturas", e);
            }
            try
            {
                await _api.Salir(cts.Token).ConfigureAwait(false);
            }
            catch (Exception e)
            {
                Registro.Error("Cerrar la sesión en el ERP", e);
            }
            Almacen.BorrarEstado();
            Cola.BorrarTodo(_sesion.Id);
            if (!enviado) Registro.Info("Se cierra la sesión con minutos sin enviar");
        }
        else
        {
            Guardar();
        }
    }

    private void AlCambiarDeSesion(object? sender, SessionSwitchEventArgs e)
    {
        switch (e.Reason)
        {
            case SessionSwitchReason.SessionLock:
            case SessionSwitchReason.ConsoleDisconnect:
            case SessionSwitchReason.RemoteDisconnect:
                _bloqueado = true;
                break;
            case SessionSwitchReason.SessionUnlock:
            case SessionSwitchReason.ConsoleConnect:
            case SessionSwitchReason.RemoteConnect:
            case SessionSwitchReason.SessionLogon:
                _bloqueado = false;
                break;
        }
    }

    public void Dispose()
    {
        SystemEvents.SessionSwitch -= AlCambiarDeSesion;
        _ventana.Dispose();
        _api.Dispose();
    }
}
