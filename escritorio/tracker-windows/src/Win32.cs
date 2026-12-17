using System;
using System.Runtime.InteropServices;
using System.Text;

namespace LibertyTracker;

/// <summary>
/// Lo poco que se pide a Windows. La actividad sale de GetLastInputInfo (cuándo fue la última pulsación o movimiento,
/// sin saber cuál) y de la posición del ratón: nada de ganchos de teclado.
/// </summary>
internal static class Win32
{
    [StructLayout(LayoutKind.Sequential)]
    private struct LASTINPUTINFO
    {
        public uint cbSize;
        public uint dwTime;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT
    {
        public int X;
        public int Y;
    }

    private delegate bool EnumProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumChildWindows(IntPtr hWndParent, EnumProc lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint dwDesiredAccess, [MarshalAs(UnmanagedType.Bool)] bool bInheritHandle, uint dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CloseHandle(IntPtr hObject);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref uint lpdwSize);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

    /// <summary>El tick (Environment.TickCount) de la última pulsación o movimiento.</summary>
    public static uint UltimaEntradaTick()
    {
        var info = new LASTINPUTINFO { cbSize = (uint)Marshal.SizeOf<LASTINPUTINFO>() };
        return GetLastInputInfo(ref info) ? info.dwTime : 0;
    }

    public static long MsDesde(uint tick) => unchecked((uint)Environment.TickCount - tick);

    public static string Titulo(IntPtr hwnd)
    {
        int largo = GetWindowTextLength(hwnd);
        if (largo <= 0) return "";
        var sb = new StringBuilder(Math.Min(largo, 1000) + 1);
        GetWindowText(hwnd, sb, sb.Capacity);
        return sb.ToString();
    }

    public static string? RutaDeProceso(uint pid)
    {
        if (pid == 0) return null;
        IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (h == IntPtr.Zero) return null;
        try
        {
            var sb = new StringBuilder(1024);
            uint n = (uint)sb.Capacity;
            return QueryFullProcessImageName(h, 0, sb, ref n) ? sb.ToString() : null;
        }
        finally
        {
            CloseHandle(h);
        }
    }

    /// <summary>Las apps de la tienda (WhatsApp, Correo…) viven dentro de ApplicationFrameHost: el proceso de verdad es el de su ventana hija.</summary>
    public static uint ProcesoHijoUwp(IntPtr ventana, uint pidPadre)
    {
        uint encontrado = 0;
        EnumChildWindows(ventana, (hijo, _) =>
        {
            GetWindowThreadProcessId(hijo, out uint pid);
            if (pid != 0 && pid != pidPadre)
            {
                encontrado = pid;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return encontrado;
    }

    /// <summary>Barra de título oscura y esquinas redondeadas (Windows 11; en Windows 10 no hace nada).</summary>
    public static void VentanaOscura(IntPtr hwnd)
    {
        try
        {
            int si = 1;
            DwmSetWindowAttribute(hwnd, 20, ref si, sizeof(int));
            int redondas = 2;
            DwmSetWindowAttribute(hwnd, 33, ref redondas, sizeof(int));
        }
        catch (Exception)
        {
            // Windows antiguo: da igual
        }
    }
}
