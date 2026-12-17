using System;
using System.Globalization;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;

namespace LibertyTracker;

internal sealed class ErrorApi : Exception
{
    public ErrorApi(string mensaje, int estado = 0, bool sinConexion = false, bool faltaMigracion = false) : base(mensaje)
    {
        Estado = estado;
        SinConexion = sinConexion;
        FaltaMigracion = faltaMigracion;
    }

    public int Estado { get; }
    public bool SinConexion { get; }
    public bool FaltaMigracion { get; }
}

/// <summary>Lo que decide el ERP (Tracker → Ajustes): cada cuánto las capturas, si desenfocadas y cuándo es inactivo.</summary>
internal sealed class Ajustes
{
    public int CapturasCadaMin { get; set; } = 10;
    public bool Desenfocar { get; set; }
    public int InactivoTrasMin { get; set; } = 5;
}

/// <summary>
/// HABLAR CON EL ERP (app.libertyseller.com/api/tracker/escritorio/*): entrar con correo y contraseña (devuelve una
/// llave propia de este ordenador), mandar minutos y usos, subir capturas y cerrar la sesión.
/// </summary>
internal sealed class Api : IDisposable
{
    private readonly HttpClient _http;

    public Api(string servidor)
    {
        _http = new HttpClient { BaseAddress = new Uri(servidor.TrimEnd('/') + "/"), Timeout = TimeSpan.FromSeconds(40) };
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("LibertyTracker/" + Config.VersionApp);
    }

    public string? Token { get; set; }

    public async Task<(Sesion Sesion, Ajustes Ajustes)> Entrar(string email, string password, CancellationToken ct)
    {
        var cuerpo = new JsonObject
        {
            ["email"] = email.Trim(),
            ["password"] = password,
            ["equipo"] = Environment.MachineName,
            ["sistema"] = RuntimeInformation.OSDescription,
            ["version"] = Config.VersionApp,
        };
        long enviado = Reloj.LocalMs();
        JsonNode j = await Pedir(HttpMethod.Post, "api/tracker/escritorio/sesion", Contenido(cuerpo), false, ct).ConfigureAwait(false);
        AjustarReloj(j, enviado);
        string token = Cadena(j["token"]) ?? throw new ErrorApi("El ERP ha contestado algo raro. Vuelve a probar.");
        JsonNode? u = j["usuario"];
        var sesion = new Sesion
        {
            Token = token,
            Id = Cadena(u?["id"]) ?? "",
            Nombre = Cadena(u?["nombre"]) ?? email,
            Email = Cadena(u?["email"]) ?? email,
            Servidor = Config.Servidor,
        };
        return (sesion, LeerAjustes(j["ajustes"]));
    }

    public async Task<Ajustes> Sincronizar(JsonObject cuerpo, CancellationToken ct)
    {
        long enviado = Reloj.LocalMs();
        JsonNode j = await Pedir(HttpMethod.Post, "api/tracker/escritorio/sincronizar", Contenido(cuerpo), true, ct).ConfigureAwait(false);
        AjustarReloj(j, enviado);
        return LeerAjustes(j["ajustes"]);
    }

    public async Task SubirCaptura(byte[] imagen, byte[] mini, string datos, CancellationToken ct)
    {
        using MultipartFormDataContent form = FormularioCaptura(imagen, mini, datos);
        await Pedir(HttpMethod.Post, "api/tracker/escritorio/captura", form, true, ct).ConfigureAwait(false);
    }

    /// <summary>
    /// El formulario de una captura, con las cabeceras como las escribe un navegador: name="…" y filename="…" entre
    /// comillas, sin filename* y el separador sin comillas. Lo que pone .NET de serie (name=imagen; filename*=utf-8''…)
    /// lo rechaza el lector de formularios de Node 20 en el servidor («Petición mal formada»).
    /// </summary>
    internal static MultipartFormDataContent FormularioCaptura(byte[] imagen, byte[] mini, string datos)
    {
        string separador = "LibertyTracker" + Guid.NewGuid().ToString("N");
        var form = new MultipartFormDataContent(separador);
        form.Headers.ContentType = MediaTypeHeaderValue.Parse("multipart/form-data; boundary=" + separador);
        form.Add(Parte(new ByteArrayContent(imagen), "imagen", "captura.jpg", "image/jpeg"));
        form.Add(Parte(new ByteArrayContent(mini), "mini", "mini.jpg", "image/jpeg"));
        form.Add(Parte(new ByteArrayContent(Encoding.UTF8.GetBytes(datos)), "datos", null, "text/plain; charset=utf-8"));
        return form;
    }

    private static HttpContent Parte(HttpContent c, string nombre, string? archivo, string tipo)
    {
        c.Headers.ContentType = MediaTypeHeaderValue.Parse(tipo);
        var d = new ContentDispositionHeaderValue("form-data") { Name = "\"" + nombre + "\"" };
        if (archivo != null) d.FileName = "\"" + archivo + "\"";
        c.Headers.ContentDisposition = d;
        return c;
    }

    public async Task Salir(CancellationToken ct)
    {
        await Pedir(HttpMethod.Delete, "api/tracker/escritorio/sesion", null, true, ct).ConfigureAwait(false);
    }

    public async Task<bool> Responde(CancellationToken ct)
    {
        try
        {
            using HttpResponseMessage r = await _http.GetAsync("api/version", ct).ConfigureAwait(false);
            return r.IsSuccessStatusCode;
        }
        catch (Exception)
        {
            return false;
        }
    }

    private async Task<JsonNode> Pedir(HttpMethod metodo, string ruta, HttpContent? contenido, bool conToken, CancellationToken ct)
    {
        using var peticion = new HttpRequestMessage(metodo, ruta) { Content = contenido };
        if (conToken && Token != null) peticion.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token);
        HttpResponseMessage r;
        try
        {
            r = await _http.SendAsync(peticion, ct).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new ErrorApi("El ERP no contesta", 0, sinConexion: true);
        }
        catch (HttpRequestException e)
        {
            throw new ErrorApi("Sin conexión con el ERP (" + e.Message + ")", 0, sinConexion: true);
        }
        using (r)
        {
            string texto = await r.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            JsonNode? j = null;
            try
            {
                j = string.IsNullOrWhiteSpace(texto) ? null : JsonNode.Parse(texto);
            }
            catch (JsonException)
            {
                // una página de error del proxy, no JSON
            }
            if (!r.IsSuccessStatusCode)
            {
                JsonObject? o = j as JsonObject;
                string mensaje = Cadena(o?["error"]) ?? $"El ERP ha contestado {(int)r.StatusCode}";
                bool falta = o?["faltaMigracion"] is JsonValue v && v.TryGetValue(out bool b) && b;
                throw new ErrorApi(mensaje, (int)r.StatusCode, false, falta);
            }
            return j ?? new JsonObject();
        }
    }

    private static StringContent Contenido(JsonObject o) => new(o.ToJsonString(), Encoding.UTF8, "application/json");

    private static string? Cadena(JsonNode? n) => n is JsonValue v && v.TryGetValue(out string? s) ? s : null;

    private static void AjustarReloj(JsonNode j, long enviado)
    {
        string? s = j is JsonObject o ? Cadena(o["ahora"]) : null;
        if (s != null && DateTimeOffset.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out DateTimeOffset d))
        {
            Reloj.Ajustar(d.ToUnixTimeMilliseconds(), enviado, Reloj.LocalMs());
        }
    }

    private static Ajustes LeerAjustes(JsonNode? a)
    {
        var r = new Ajustes();
        if (a is not JsonObject o) return r;
        if (o["capturasCadaMin"] is JsonValue c && c.TryGetValue(out int cada)) r.CapturasCadaMin = Math.Clamp(cada, 0, 60);
        if (o["desenfocar"] is JsonValue d && d.TryGetValue(out bool des)) r.Desenfocar = des;
        if (o["inactivoTrasMin"] is JsonValue i && i.TryGetValue(out int ina)) r.InactivoTrasMin = Math.Clamp(ina, 1, 60);
        return r;
    }

    public void Dispose() => _http.Dispose();
}
