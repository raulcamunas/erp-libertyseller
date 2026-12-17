using System;

namespace LibertyTracker;

/// <summary>
/// CUÁNDO TOCA UNA CAPTURA: el tiempo se parte en tramos de N minutos (alineados al reloj) y en cada tramo se elige un
/// momento al azar. Se hace la primera vez que se pregunta a partir de ese momento con la persona trabajando; si no
/// trabaja en lo que queda de tramo, ese tramo se queda sin captura. N = 0, ninguna.
/// </summary>
internal sealed class Planificador
{
    private readonly Random _azar;
    private long _tramo = -1;
    private int _cadaMin = -1;
    private long _momento;
    private bool _hecha;

    public Planificador(int? semilla = null)
    {
        _azar = semilla.HasValue ? new Random(semilla.Value) : new Random();
    }

    public bool Toca(long ahoraMs, int cadaMin)
    {
        if (cadaMin <= 0) return false;
        long largo = cadaMin * 60_000L;
        long tramo = ahoraMs / largo;
        if (tramo != _tramo || cadaMin != _cadaMin)
        {
            _tramo = tramo;
            _cadaMin = cadaMin;
            _hecha = false;
            _momento = tramo * largo + (long)(_azar.NextDouble() * Math.Max(1, largo - 15_000));
        }
        if (_hecha || ahoraMs < _momento) return false;
        _hecha = true;
        return true;
    }
}
