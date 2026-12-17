using System;
using System.Collections.Generic;
using System.Text.Json.Nodes;

namespace LibertyTracker;

/// <summary>El cuerpo de /api/tracker/escritorio/sincronizar (los nombres cortos son los que lee lib/tracker/escritorio.ts).</summary>
internal static class Envio
{
    public static JsonObject Cuerpo(IEnumerable<Minuto> minutos, IEnumerable<Uso> usos, string estado, PrimerPlano? plano, string version)
    {
        var listaMinutos = new JsonArray();
        foreach (Minuto m in minutos)
        {
            int s = (int)Math.Clamp(Math.Round(m.S), 0, 60);
            int i = (int)Math.Clamp(Math.Round(m.I), 0, s);
            int a = (int)Math.Clamp(Math.Round(m.A), 0, s - i);
            int t = (int)Math.Clamp(Math.Round(m.T), 0, s);
            int r = (int)Math.Clamp(Math.Round(m.R), 0, s);
            (string? app, string? dom) = m.Principal();
            listaMinutos.Add(new JsonObject
            {
                ["m"] = Reloj.Iso(m.Ms),
                ["s"] = s,
                ["a"] = a,
                ["t"] = t,
                ["r"] = r,
                ["px"] = (long)Math.Round(Math.Min(m.Px, 10_000_000)),
                ["i"] = i,
                ["app"] = app,
                ["dom"] = dom,
            });
        }

        var listaUsos = new JsonArray();
        foreach (Uso u in usos)
        {
            listaUsos.Add(new JsonObject
            {
                ["ini"] = Reloj.Iso(u.Inicio),
                ["fin"] = Reloj.Iso(u.Fin),
                ["app"] = u.App,
                ["tit"] = u.Titulo,
                ["dom"] = u.Dominio,
                ["url"] = u.Url,
            });
        }

        return new JsonObject
        {
            ["version"] = version,
            ["estado"] = estado,
            ["ahora"] = new JsonObject
            {
                ["app"] = plano?.App,
                ["titulo"] = plano?.Titulo,
                ["dominio"] = plano?.Dominio,
            },
            ["minutos"] = listaMinutos,
            ["usos"] = listaUsos,
        };
    }
}
