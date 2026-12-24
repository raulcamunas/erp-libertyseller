using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace LibertyTracker;

/// <summary>
/// LAS PRUEBAS (LibertyTracker.exe --pruebas resultado.txt): el contador con días inventados, el reparto de capturas,
/// limpiar títulos y direcciones, lo que se manda al ERP, comprimir capturas, la cola en disco y la sesión cifrada.
/// Devuelve 0 si todo va bien. Se lanzan en GitHub Actions en cada cambio.
/// </summary>
internal static class Pruebas
{
    private const long T0 = 1_800_000_000_000; // un minuto exacto (15 ene 2027)
    private static readonly StringBuilder Salida = new();
    private static int _bien;
    private static int _mal;

    private sealed class Sim
    {
        public Sim(Contador c)
        {
            C = c;
            T = T0;
            Ultima = T0;
        }

        public Contador C { get; }
        public long T { get; private set; }
        public long Ultima { get; private set; }

        public void Seg(int n, bool entrada, PrimerPlano? plano = null, bool bloqueado = false, double px = 12)
        {
            for (int i = 0; i < n; i++)
            {
                T += 1000;
                if (entrada) Ultima = T;
                C.Tick(new Muestra
                {
                    AhoraMs = T,
                    Segundos = 1,
                    Entrada = entrada,
                    Raton = entrada,
                    Px = entrada ? px : 0,
                    MsDesdeEntrada = T - Ultima,
                    Bloqueado = bloqueado,
                    Plano = plano,
                });
            }
        }
    }

    /// <summary>Dónde dejar los formularios de ejemplo para que el workflow los lea con Node (como el servidor)</summary>
    private static string? _carpetaFormularios;

    public static int Ejecutar(string? fichero)
    {
        _carpetaFormularios = fichero != null ? Path.GetDirectoryName(Path.GetFullPath(fichero)) : null;
        string carpetaOriginal = Config.Carpeta;
        string tmp = Path.Combine(Path.GetTempPath(), "LibertyTrackerPruebas-" + Guid.NewGuid().ToString("N"));
        Config.Carpeta = tmp;
        try
        {
            Grupo("Contador: trabajando", ContadorTrabajando);
            Grupo("Contador: inactividad hacia atrás", ContadorInactivo);
            Grupo("Contador: se para solo tras una hora", ContadorParaSolo);
            Grupo("Contador: bloquear el ordenador", ContadorBloqueo);
            Grupo("Contador: lo que ve la persona", ContadorLoQueVe);
            Grupo("Contador: usos de programas y webs", ContadorUsos);
            Grupo("Contador: minutos por enviar", ContadorPendientes);
            Grupo("Contador: guardar y cargar", ContadorGuardar);
            Grupo("Planificador de capturas", RepartoDeCapturas);
            Grupo("Textos y direcciones", Textos);
            Grupo("Lo que se manda al ERP", Envios);
            Grupo("Comprimir capturas", Capturas);
            Grupo("Cola de capturas en disco", ColaEnDisco);
            Grupo("Sesión cifrada", SesionCifrada);
            Grupo("Servidor del ERP", Servidor);
            Grupo("Formulario de la captura", FormularioDeCaptura);
        }
        finally
        {
            Config.Carpeta = carpetaOriginal;
            try
            {
                Directory.Delete(tmp, true);
            }
            catch (Exception)
            {
                // da igual
            }
        }
        string texto = $"{_bien} bien, {_mal} mal\r\n" + Salida;
        if (fichero != null) File.WriteAllText(fichero, texto);
        else Console.WriteLine(texto);
        return _mal == 0 ? 0 : 1;
    }

    private static void FormularioDeCaptura()
    {
        byte[] jpg = { 0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9 };
        using var form = Api.FormularioCaptura(jpg, jpg, "{\"tomada\":\"2027-01-15T08:00:00.000Z\",\"app\":\"Año\"}");
        string tipo = form.Headers.ContentType?.ToString() ?? "";
        string cuerpo = Encoding.Latin1.GetString(form.ReadAsByteArrayAsync().GetAwaiter().GetResult());
        Ok(tipo.StartsWith("multipart/form-data; boundary=LibertyTracker", StringComparison.Ordinal) && !tipo.Contains('"'), $"separador sin comillas ({tipo})");
        Ok(cuerpo.Contains("form-data; name=\"imagen\"; filename=\"captura.jpg\""), "la imagen con name y filename entre comillas");
        Ok(cuerpo.Contains("form-data; name=\"mini\"; filename=\"mini.jpg\""), "la miniatura igual");
        Ok(cuerpo.Contains("form-data; name=\"datos\"\r\n"), "los datos con name entre comillas");
        Ok(!cuerpo.Contains("filename*") && !cuerpo.Contains("name=imagen"), "nada de filename* ni nombres sin comillas");
        string separador = tipo.Substring(tipo.IndexOf('=') + 1);
        Ok(cuerpo.StartsWith("--" + separador + "\r\n", StringComparison.Ordinal) && cuerpo.TrimEnd().EndsWith("--" + separador + "--", StringComparison.Ordinal), "empieza y acaba con el separador de la cabecera");
        Ok(cuerpo.Contains(Encoding.Latin1.GetString(Encoding.UTF8.GetBytes("\"app\":\"Año\""))), "los datos en UTF-8");
        Salida.AppendLine("  (cabeceras: " + string.Join(" | ", cuerpo.Split("\r\n").Where(l => l.StartsWith("Content-", StringComparison.Ordinal)).Take(3)) + ")");

        if (_carpetaFormularios != null)
        {
            // El de ahora y el de la 1.0.8 (lo que .NET pone de serie): el workflow los pasa por el lector de Node
            File.WriteAllBytes(Path.Combine(_carpetaFormularios, "formulario-nuevo.bin"), form.ReadAsByteArrayAsync().GetAwaiter().GetResult());
            File.WriteAllText(Path.Combine(_carpetaFormularios, "formulario-nuevo.tipo"), tipo);
            using var viejo = new System.Net.Http.MultipartFormDataContent();
            viejo.Add(new System.Net.Http.ByteArrayContent(jpg), "imagen", "captura.jpg");
            viejo.Add(new System.Net.Http.ByteArrayContent(jpg), "mini", "mini.jpg");
            viejo.Add(new System.Net.Http.StringContent("{}", Encoding.UTF8), "datos");
            File.WriteAllBytes(Path.Combine(_carpetaFormularios, "formulario-net.bin"), viejo.ReadAsByteArrayAsync().GetAwaiter().GetResult());
            File.WriteAllText(Path.Combine(_carpetaFormularios, "formulario-net.tipo"), viejo.Headers.ContentType?.ToString() ?? "");
        }
    }

    private static void Grupo(string nombre, Action prueba)
    {
        Salida.AppendLine("· " + nombre);
        try
        {
            prueba();
        }
        catch (Exception e)
        {
            _mal++;
            Salida.AppendLine($"  FALLA (excepción): {e}");
        }
    }

    private static void Ok(bool condicion, string que)
    {
        if (condicion)
        {
            _bien++;
            return;
        }
        _mal++;
        Salida.AppendLine("  FALLA: " + que);
    }

    private static void Cerca(double valor, double esperado, double margen, string que) =>
        Ok(Math.Abs(valor - esperado) <= margen, $"{que}: esperaba {esperado}, sale {valor}");

    private static Contador Nuevo(int inactivoSeg = 300)
    {
        var c = new Contador { InactivoTrasSeg = inactivoSeg };
        c.Empezar(T0);
        return c;
    }

    private static double Trabajado(Contador c) => c.TrabajadoEntre(T0 - 3_600_000, T0 + 48 * 3_600_000L);

    private static void ContadorTrabajando()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(600, true);
        Cerca(Trabajado(c), 600, 0.5, "10 minutos trabajando");
        Ok(c.Minutos.Count() == 10, "son 10 minutos");
        Ok(c.Minutos.All(m => Math.Abs(m.A - 60) < 0.01 && m.I == 0), "cada minuto con 60 s de actividad y nada inactivo");
        Ok(c.ActividadEntre(T0, T0 + 600_000) == 100, "actividad al 100 %");
        Ok(!c.Inactivo && c.EnMarcha, "sigue en marcha y activo");
        Ok(c.Minutos.First().Px > 0, "se apunta el movimiento del ratón");

        Contador c2 = Nuevo();
        var s2 = new Sim(c2);
        for (int i = 0; i < 60; i++)
        {
            s2.Seg(1, true);
            s2.Seg(1, false);
        }
        Ok(c2.ActividadEntre(T0, T0 + 120_000) == 50, "un segundo sí y otro no = 50 %");
    }

    private static void ContadorInactivo()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(120, true);
        s.Seg(299, false);
        Ok(!c.Inactivo, "a los 4:59 sin tocar nada todavía no es inactivo");
        Cerca(Trabajado(c), 419, 0.5, "mientras tanto cuenta");
        s.Seg(1, false);
        Ok(c.Inactivo, "a los 5 minutos pasa a inactivo");
        Cerca(Trabajado(c), 120, 1, "y los 5 minutos sin tocar nada pasan a inactivos hacia atrás");
        s.Seg(300, false);
        Cerca(Trabajado(c), 120, 1, "sin tocar nada no suma");
        double inactivos = c.Minutos.Sum(m => m.I);
        Cerca(inactivos, 600, 1, "10 minutos inactivos");
        Ok(c.Minutos.All(m => m.A <= m.S - m.I + 0.01), "la actividad nunca pasa de lo trabajado");
        s.Seg(60, true);
        Ok(!c.Inactivo, "al tocar algo vuelve");
        Cerca(Trabajado(c), 180, 1, "y vuelve a contar");

        Contador c2 = Nuevo(60);
        var s2 = new Sim(c2);
        s2.Seg(30, true);
        s2.Seg(60, false);
        Ok(c2.Inactivo, "con el ajuste de 1 minuto, al minuto");
        Cerca(Trabajado(c2), 30, 1, "y cuenta solo lo de antes");
    }

    private static void ContadorParaSolo()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(60, true);
        s.Seg(3599, false);
        Ok(c.EnMarcha, "a los 59 min inactivo sigue en marcha");
        s.Seg(1, false);
        Ok(!c.EnMarcha && c.ParadoPorInactividad, "a la hora de inactividad se para solo");
        s.Seg(600, false);
        Cerca(Trabajado(c), 60, 1, "solo cuenta lo trabajado");
        Ok(c.Minutos.Sum(m => m.S) <= 3661, "parado ya no suma");
        c.Empezar(s.T);
        Ok(c.EnMarcha && !c.ParadoPorInactividad, "se puede volver a empezar");
    }

    private static void ContadorBloqueo()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(180, true);
        s.Seg(120, false, null, true);
        Ok(c.Inactivo, "bloqueado = inactivo al momento");
        Cerca(Trabajado(c), 180, 1, "lo bloqueado no cuenta como trabajado");
        Cerca(c.Minutos.Sum(m => m.I), 120, 1, "cuenta como inactivo");
        s.Seg(30, true);
        Ok(!c.Inactivo, "al desbloquear y tocar algo vuelve");
    }

    private static double Contado(Contador c) => c.ContadoEntre(T0 - 3_600_000, T0 + 48 * 3_600_000L);

    private static void ContadorLoQueVe()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(120, true);
        s.Seg(400, false);
        Ok(c.Inactivo, "para el ERP está inactivo");
        Cerca(Trabajado(c), 120, 1, "el ERP cuenta 2 minutos trabajados");
        Cerca(Contado(c), 520, 1, "la persona ve todo lo contado, también los ratos sin tocar nada");
        s.Seg(120, false, null, true);
        Cerca(Contado(c), 640, 1, "y lo bloqueado");
        s.Seg(60, true);
        Cerca(Contado(c), 700, 1, "y sigue sumando al volver");

        Contador c2 = Nuevo();
        var s2 = new Sim(c2);
        s2.Seg(600, true);
        s2.Seg(3600, false);
        Ok(!c2.EnMarcha && c2.ParadoPorInactividad, "a la hora sin tocar nada se para solo");
        Cerca(Contado(c2), 600, 1, "y esa hora no sale en su contador");
        Cerca(Trabajado(c2), 600, 1, "ni en el ERP");
        c2.Empezar(s2.T);
        s2.Seg(120, true);
        Cerca(Contado(c2), 720, 1, "al volver a empezar suma desde ahí");

        string json = JsonSerializer.Serialize(c2.Exportar("u1"));
        var c3 = new Contador();
        c3.Importar(JsonSerializer.Deserialize<EstadoGuardado>(json)!, "u1", s2.T + 60_000);
        Cerca(Contado(c3), Contado(c2), 0.01, "lo que ve se guarda y se carga igual");
    }

    private static void ContadorUsos()
    {
        var a = new PrimerPlano { App = "Microsoft Excel", Titulo = "Remesas.xlsx" };
        var b = new PrimerPlano { App = "Google Chrome", Titulo = "Inventario", Dominio = "sellercentral.amazon.es", Url = "https://sellercentral.amazon.es/inventory" };
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(30, true, a);
        s.Seg(30, true, b);
        var enviar = c.UsosParaEnviar(100);
        Ok(enviar.Count == 1, $"un uso cerrado (sale {enviar.Count})");
        if (enviar.Count == 1)
        {
            Ok(enviar[0].App == "Microsoft Excel", "el de Excel");
            Cerca((enviar[0].Fin - enviar[0].Inicio) / 1000.0, 30, 1, "de 30 s");
        }
        c.UsosEnviados(enviar);
        Ok(c.UsosParaEnviar(100).Count == 0, "una vez enviado no se repite");

        s.Seg(400, false, b);
        Ok(c.Inactivo, "inactivo con Chrome delante");
        var tras = c.UsosParaEnviar(100);
        Ok(tras.Count == 1, $"el rato de Chrome se corta en la última entrada (sale {tras.Count} usos)");
        if (tras.Count == 1)
        {
            Cerca((tras[0].Fin - tras[0].Inicio) / 1000.0, 30, 1, "Chrome 30 s, no 7 minutos");
            Ok(tras[0].Url == b.Url && tras[0].Dominio == b.Dominio, "con su dirección");
        }
        (string? app, string? dom) = c.Minutos.First().Principal();
        Ok(app == "Microsoft Excel" && dom == null, "el primer minuto es de Excel");

        Contador c2 = Nuevo();
        var s2 = new Sim(c2);
        s2.Seg(700, true, b);
        var largos = c2.UsosParaEnviar(100);
        Ok(largos.Count == 2 && largos.All(u => u.Fin - u.Inicio <= Contador.MaxUsoMs), "los ratos largos se parten en trozos de 5 min");
    }

    private static void ContadorPendientes()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(150, true);
        var p = c.MinutosPendientes(100);
        Ok(p.Count == 3, $"3 minutos por enviar (sale {p.Count})");
        c.MinutosEnviados(p);
        Ok(c.MinutosSinEnviar == 0, "enviados");
        s.Seg(5, true);
        Ok(c.MinutosSinEnviar == 1, "el minuto en curso vuelve a estar por enviar al cambiar");
        var p2 = c.MinutosPendientes(100);
        s.Seg(1, true);
        c.MinutosEnviados(p2);
        Ok(c.MinutosSinEnviar == 1, "si cambia mientras se envía, se vuelve a mandar");
        Ok(c.MinutosPendientes(1).Count == 1, "el lote respeta el máximo");
    }

    private static void ContadorGuardar()
    {
        Contador c = Nuevo();
        var s = new Sim(c);
        s.Seg(200, true, new PrimerPlano { App = "Slack" });
        c.MinutosEnviados(c.MinutosPendientes(2));
        string json = JsonSerializer.Serialize(c.Exportar("u1"));
        EstadoGuardado e = JsonSerializer.Deserialize<EstadoGuardado>(json)!;

        var c2 = new Contador();
        c2.Importar(e, "u1", s.T + 60_000);
        Cerca(Trabajado(c2), Trabajado(c), 0.01, "lo guardado se carga igual");
        Ok(c2.EnMarcha, "se cerró contando hace 1 min: sigue en marcha");
        Ok(c2.MinutosSinEnviar == 2, $"lo que faltaba por enviar sigue por enviar (sale {c2.MinutosSinEnviar})");
        Ok(c2.Minutos.First().Principal().App == "Slack", "con su programa");

        var c3 = new Contador();
        c3.Importar(e, "u1", s.T + 20 * 60_000);
        Ok(!c3.EnMarcha, "se cerró hace 20 min: no sigue en marcha");

        var c4 = new Contador();
        c4.Importar(e, "otra", s.T);
        Ok(Trabajado(c4) == 0 && !c4.EnMarcha, "lo de otra persona no se carga");

        EstadoGuardado soloPendientes = c.Exportar("u1", s.T + 1);
        Ok(soloPendientes.Minutos.Count == 2 && soloPendientes.Minutos.All(m => m.Pendiente), $"lo ya enviado de antes no se guarda en disco (guarda {soloPendientes.Minutos.Count})");

        c.Parar(s.T);
        string parado1 = JsonSerializer.Serialize(c.Exportar("u1"));
        s.Seg(120, false, null);
        string parado2 = JsonSerializer.Serialize(c.Exportar("u1"));
        Ok(parado1 == parado2, "parado y sin nada nuevo, lo guardado no cambia (no se reescribe el disco)");
    }

    private static void RepartoDeCapturas()
    {
        var p = new Planificador(7);
        int n = 0;
        for (long t = T0; t < T0 + 3_600_000; t += 1000)
        {
            if (p.Toca(t, 10)) n++;
        }
        Ok(n == 6, $"cada 10 min = 6 en una hora (salen {n})");

        var p2 = new Planificador(3);
        int m = 0;
        for (long t = T0; t < T0 + 3_600_000; t += 1000)
        {
            if (p2.Toca(t, 0)) m++;
        }
        Ok(m == 0, "con 0, ninguna");

        var p3 = new Planificador(11);
        var momentos = new System.Collections.Generic.List<long>();
        for (long t = T0; t < T0 + 6 * 3_600_000L; t += 1000)
        {
            if (p3.Toca(t, 10)) momentos.Add((t - T0) % 600_000);
        }
        Ok(momentos.Distinct().Count() > 20, "el momento dentro de cada tramo es al azar");
    }

    private static void Textos()
    {
        Ok(Texto.LimpiarTitulo("Inventario - Google Chrome", "Google Chrome") == "Inventario", "título de Chrome");
        Ok(Texto.LimpiarTitulo("Remesas.xlsx - Excel", "Microsoft Excel") == "Remesas.xlsx", "título de Excel");
        Ok(Texto.LimpiarTitulo("Inicio - Personal - Microsoft​ Edge", "Microsoft Edge") == "Inicio - Personal", "título de Edge");
        Ok(Texto.LimpiarTitulo("Google Chrome", "Google Chrome") == "Google Chrome", "si solo es el nombre, se queda");
        Ok(Texto.NormalizarUrl("amazon.es/dp/B0TEST") == "https://amazon.es/dp/B0TEST", "dirección sin https");
        Ok(Texto.NormalizarUrl("https://app.libertyseller.com/dashboard") == "https://app.libertyseller.com/dashboard", "dirección completa");
        Ok(Texto.NormalizarUrl("zapatillas rojas") == null, "lo que se está escribiendo no vale");
        Ok(Texto.NormalizarUrl("amaz") == null, "sin punto no vale");
        Ok(Texto.NormalizarUrl("chrome://settings") == null, "páginas internas no");
        Ok(Texto.NormalizarUrl("localhost:3000/x") == "https://localhost:3000/x", "localhost");
        Ok(Texto.NormalizarUrl("https://x.com/" + new string('a', 900))!.Length == 600, "como mucho 600 caracteres");
        Ok(Texto.DominioDe("https://www.Amazon.es/dp/1") == "amazon.es", "dominio sin www y en minúsculas");
        Ok(Texto.Horas(3 * 3600 + 5 * 60 + 40) == "3 h 05 min", "3 h 05 min");
        Ok(Texto.Horas(45 * 60) == "45 min", "45 min");
        Ok(Texto.HaceCuanto(T0, T0 + 30_000) == "hace un momento", "hace un momento");
        Ok(Texto.HaceCuanto(T0, T0 + 5 * 60_000) == "hace 5 min", "hace 5 min");
        Ok(Reloj.Iso(0) == "1970-01-01T00:00:00.000Z", "fecha ISO");
    }

    private static void Envios()
    {
        var m = new Minuto { Ms = T0, S = 60, I = 10, A = 55, T = 20, R = 35, Px = 1234.4 };
        m.Apps[Minuto.ClaveApp("Google Chrome", "amazon.es")] = 40;
        m.Apps[Minuto.ClaveApp("Slack", null)] = 10;
        var u = new Uso { Inicio = T0, Fin = T0 + 30_000, App = "Google Chrome", Titulo = "Inventario", Dominio = "amazon.es", Url = "https://amazon.es/x" };
        JsonObject j = Envio.Cuerpo(new[] { m }, new[] { u }, "trabajando", new PrimerPlano { App = "Slack" }, "1.0.7");
        JsonNode mm = j["minutos"]![0]!;
        Ok((string?)mm["m"] == "2027-01-15T08:00:00.000Z", $"minuto en ISO (sale {(string?)mm["m"]})");
        Ok((int)mm["s"]! == 60 && (int)mm["i"]! == 10, "segundos e inactivos");
        Ok((int)mm["a"]! == 50, "la actividad no pasa de lo trabajado (60 − 10)");
        Ok((long)mm["px"]! == 1234, "píxeles enteros");
        Ok((string?)mm["app"] == "Google Chrome" && (string?)mm["dom"] == "amazon.es", "el programa y la web del minuto");
        JsonNode uu = j["usos"]![0]!;
        Ok((string?)uu["ini"] == "2027-01-15T08:00:00.000Z" && (string?)uu["fin"] == "2027-01-15T08:00:30.000Z", "uso con inicio y fin");
        Ok((string?)uu["url"] == "https://amazon.es/x" && (string?)uu["tit"] == "Inventario", "uso con dirección y título");
        Ok((string?)j["estado"] == "trabajando" && (string?)j["ahora"]!["app"] == "Slack" && (string?)j["version"] == "1.0.7", "estado, lo de ahora y la versión");
    }

    private static void Capturas()
    {
        using var bmp = new Bitmap(3840, 2160);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            using var fondo = new LinearGradientBrush(new Rectangle(0, 0, 3840, 2160), Color.White, Color.SteelBlue, 30f);
            g.FillRectangle(fondo, 0, 0, 3840, 2160);
            var azar = new Random(1);
            using var f = new Font("Segoe UI", 22);
            for (int i = 0; i < 400; i++)
            {
                using var b = new SolidBrush(Color.FromArgb(azar.Next(256), azar.Next(256), azar.Next(256)));
                g.FillRectangle(b, azar.Next(3800), azar.Next(2100), azar.Next(20, 300), azar.Next(10, 120));
                g.DrawString("Inventario de Amazon " + i, f, Brushes.Black, azar.Next(3600), azar.Next(2100));
            }
        }
        Captura c = Capturador.Comprimir(bmp, 1, false);
        Ok(c.Grande.Length > 3 && c.Grande[0] == 0xFF && c.Grande[1] == 0xD8 && c.Grande[2] == 0xFF, "es un JPEG");
        Ok(c.Ancho == 2560 && c.Alto == 1440, $"un 4K se reduce a 2560×1440 (sale {c.Ancho}×{c.Alto})");
        Ok(c.Grande.Length < 2_900_000, $"la grande cabe en el límite del ERP ({c.Grande.Length / 1024} KB)");
        Ok(c.Mini.Length < 300_000 && c.Mini[0] == 0xFF, $"la miniatura cabe ({c.Mini.Length / 1024} KB)");
        Salida.AppendLine($"  (captura 4K: {c.Grande.Length / 1024} KB, miniatura {c.Mini.Length / 1024} KB)");

        Captura d = Capturador.Comprimir(bmp, 2, true);
        Ok(d.Ancho == 3840 && d.Pantallas == 2, $"con dos pantallas hasta 3840 (sale {d.Ancho})");
        Ok(d.Grande.Length < c.Grande.Length * 2, "desenfocada pesa poco");

        using Bitmap fullHd = Ventanas.PantallaDeTexto(1920, 1080);
        Captura h = Capturador.Comprimir(fullHd, 1, false);
        Ok(h.Ancho == 1920 && h.Alto == 1080, $"una pantalla de 1920×1080 va a su tamaño, sin reducir (sale {h.Ancho}×{h.Alto})");
        Ok(h.Grande.Length < 1_000_000, $"una hoja de cálculo llena de texto en 1920×1080 pesa menos de 1 MB ({h.Grande.Length / 1024} KB)");
        Ok(h.Mini.Length < 300_000, $"su miniatura cabe ({h.Mini.Length / 1024} KB)");
        Salida.AppendLine($"  (hoja de cálculo 1920×1080: {h.Grande.Length / 1024} KB, miniatura {h.Mini.Length / 1024} KB)");
    }

    private static void Servidor()
    {
        Ok(Config.LeerServidor("") == "https://app.libertyseller.com", "sin variable: el ERP");
        Ok(Config.LeerServidor("http://otro-servidor.com") == "https://app.libertyseller.com", "http a otra máquina: no (la contraseña iría en claro)");
        Ok(Config.LeerServidor("ftp://x.com") == "https://app.libertyseller.com", "otro protocolo: no");
        Ok(Config.LeerServidor("esto no es una dirección") == "https://app.libertyseller.com", "basura: el ERP");
        Ok(Config.LeerServidor("https://pruebas.libertyseller.com/") == "https://pruebas.libertyseller.com", "https a otro servidor: sí");
        Ok(Config.LeerServidor("http://localhost:3000") == "http://localhost:3000", "http en este mismo ordenador: sí");
    }

    private static void ColaEnDisco()
    {
        var c = new Captura { Grande = new byte[] { 0xFF, 0xD8, 0xFF, 1, 2 }, Mini = new byte[] { 0xFF, 0xD8, 0xFF, 3 }, Ancho = 10, Alto = 10, Pantallas = 1 };
        Cola.Guardar("u1", c, T0, new DatosCaptura { Tomada = Reloj.Iso(T0), Ancho = 10, Alto = 10, Pantallas = 1, Actividad = 80, App = "Slack" });
        Cola.Guardar("u1", c, T0 + 1000, new DatosCaptura { Tomada = Reloj.Iso(T0 + 1000) });
        var l = Cola.Pendientes("u1");
        Ok(l.Count == 2, $"dos por subir (salen {l.Count})");
        Ok(l.Count == 2 && l[0].EndsWith(T0.ToString(), StringComparison.Ordinal), "la más vieja primero");
        string json = l.Count > 0 ? File.ReadAllText(l[0] + ".json") : "";
        Ok(json.Contains("\"tomada\"") && json.Contains("\"actividad\":80") && json.Contains("\"app\":\"Slack\""), "los datos con los nombres del ERP");
        if (l.Count > 0) Cola.Borrar(l[0]);
        Ok(Cola.Cuantas("u1") == 1, "borrada al subir");
        Cola.Recortar("u1", T0 + 20 * 86_400_000L);
        Ok(Cola.Cuantas("u1") == 0, "las de hace más de 13 días se tiran");
        Ok(Cola.Cuantas("otra") == 0, "cada persona tiene su cola");
    }

    private static void SesionCifrada()
    {
        var s = new Sesion { Token = new string('a', 43), Id = "u1", Nombre = "Prueba", Email = "prueba@ejemplo.com", Servidor = Config.Servidor };
        Almacen.GuardarSesion(s);
        byte[] crudo = File.ReadAllBytes(Path.Combine(Config.Carpeta, "sesion.bin"));
        Ok(!Encoding.UTF8.GetString(crudo).Contains("aaaaaaaaaa"), "la llave no se guarda a la vista");
        Sesion? leida = Almacen.LeerSesion();
        Ok(leida != null && leida.Token == s.Token && leida.Nombre == "Prueba", "se lee igual");
        Almacen.BorrarSesion();
        Ok(Almacen.LeerSesion() == null, "y se borra");
        Almacen.GuardarCorreo(" prueba@ejemplo.com ");
        Ok(Almacen.LeerCorreo() == "prueba@ejemplo.com", "se recuerda el correo");
    }
}
