using System;
using System.Threading;
using System.Windows.Forms;

namespace LibertyTracker;

internal static class Program
{
    private const string NombreMutex = @"Local\LibertySellerTracker";
    private const string NombreMostrar = @"Local\LibertySellerTracker.Mostrar";

    [STAThread]
    private static int Main(string[] args)
    {
        // Para GitHub Actions: las pruebas del contador y un diagnóstico de lo que ve la app en ese Windows
        if (args.Length >= 1 && args[0] == "--pruebas") return Pruebas.Ejecutar(args.Length > 1 ? args[1] : null);
        if (args.Length >= 1 && args[0] == "--diagnostico") return Diagnostico.Ejecutar(args.Length > 1 ? args[1] : null);
        if (args.Length >= 1 && args[0] == "--ventanas") return Ventanas.Ejecutar(args.Length > 1 ? args[1] : null);
        if (args.Length >= 1 && args[0] == "--rendimiento") return Rendimiento.Ejecutar(args.Length > 1 ? args[1] : null);

        // Una sola a la vez: si ya está abierta, se le pide que enseñe su ventana
        using var mutex = new Mutex(true, NombreMutex, out bool primera);
        if (!primera)
        {
            try
            {
                using EventWaitHandle otra = EventWaitHandle.OpenExisting(NombreMostrar);
                otra.Set();
            }
            catch (Exception)
            {
                // la otra se está cerrando
            }
            return 0;
        }

        using var mostrar = new EventWaitHandle(false, EventResetMode.AutoReset, NombreMostrar);
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => Registro.Error("Fallo sin controlar", e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Registro.Error("Fallo grave", e.ExceptionObject as Exception);

        using (var app = new Aplicacion(mostrar))
        {
            Application.Run(app);
        }
        GC.KeepAlive(mutex);
        return 0;
    }
}
