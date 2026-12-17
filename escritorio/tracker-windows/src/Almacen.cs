using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace LibertyTracker;

/// <summary>La sesión de este ordenador: la llave que dio el ERP al entrar (la contraseña NO se guarda).</summary>
internal sealed class Sesion
{
    public string Token { get; set; } = "";
    public string Id { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Email { get; set; } = "";
    public string Servidor { get; set; } = "";
}

/// <summary>
/// LO QUE SE GUARDA EN EL ORDENADOR, en %LOCALAPPDATA%\LibertyTracker: la sesión cifrada con la protección de datos de
/// Windows (solo este usuario de Windows la puede abrir), el estado del contador y los últimos ajustes.
/// </summary>
internal static class Almacen
{
    private static readonly byte[] Entropia = Encoding.UTF8.GetBytes("LibertySellerTracker/sesion/v1");
    private static readonly object Cerrojo = new();

    private static string Ruta(string nombre) => Path.Combine(Config.Carpeta, nombre);

    public static Sesion? LeerSesion()
    {
        try
        {
            string r = Ruta("sesion.bin");
            if (!File.Exists(r)) return null;
            byte[] claro = ProtectedData.Unprotect(File.ReadAllBytes(r), Entropia, DataProtectionScope.CurrentUser);
            Sesion? s = JsonSerializer.Deserialize<Sesion>(claro);
            if (s == null || s.Token.Length < 20 || s.Id.Length == 0) return null;
            return string.Equals(s.Servidor, Config.Servidor, StringComparison.OrdinalIgnoreCase) ? s : null;
        }
        catch (Exception e)
        {
            Registro.Error("No se ha podido leer la sesión", e);
            return null;
        }
    }

    public static void GuardarSesion(Sesion s)
    {
        byte[] cifrado = ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(s), Entropia, DataProtectionScope.CurrentUser);
        Escribir("sesion.bin", cifrado);
    }

    public static void BorrarSesion() => Borrar("sesion.bin");

    public static EstadoGuardado? LeerEstado() => Leer<EstadoGuardado>("estado.json");

    public static void GuardarEstado(EstadoGuardado e) => GuardarEstado(JsonSerializer.SerializeToUtf8Bytes(e));

    public static void GuardarEstado(byte[] json) => Escribir("estado.json", json);

    public static void BorrarEstado() => Borrar("estado.json");

    /// <summary>El último correo con el que se entró, para no tener que escribirlo otra vez.</summary>
    public static string? LeerCorreo()
    {
        try
        {
            string r = Ruta("correo.txt");
            return File.Exists(r) ? File.ReadAllText(r).Trim() : null;
        }
        catch (Exception)
        {
            return null;
        }
    }

    public static void GuardarCorreo(string correo) => Escribir("correo.txt", Encoding.UTF8.GetBytes(correo.Trim()));

    public static Ajustes LeerAjustes() => Leer<Ajustes>("ajustes.json") ?? new Ajustes();

    public static void GuardarAjustes(Ajustes a) => Escribir("ajustes.json", JsonSerializer.SerializeToUtf8Bytes(a));

    private static T? Leer<T>(string nombre) where T : class
    {
        try
        {
            string r = Ruta(nombre);
            return File.Exists(r) ? JsonSerializer.Deserialize<T>(File.ReadAllBytes(r)) : null;
        }
        catch (Exception e)
        {
            Registro.Error("No se ha podido leer " + nombre, e);
            return null;
        }
    }

    /// <summary>Se escribe en un .tmp y se cambia de nombre: un apagón a mitad no deja el fichero roto.</summary>
    private static void Escribir(string nombre, byte[] datos)
    {
        lock (Cerrojo)
        {
            Directory.CreateDirectory(Config.Carpeta);
            string r = Ruta(nombre);
            string tmp = r + ".tmp";
            File.WriteAllBytes(tmp, datos);
            File.Move(tmp, r, true);
        }
    }

    private static void Borrar(string nombre)
    {
        lock (Cerrojo)
        {
            try
            {
                File.Delete(Ruta(nombre));
            }
            catch (Exception)
            {
                // ya no estaba
            }
        }
    }
}
