using System.Runtime.InteropServices;
using Microsoft.UI.Dispatching;

namespace Mijia.Native;

// Use the WinUI window as the notification target. It keeps receiving shell
// messages, including TaskbarCreated, while AppWindow is hidden.
internal sealed partial class TrayIcon : IDisposable
{
    private const uint Add = 0, Modify = 1, Delete = 2, SetVersion = 4;
    private const uint Message = 1, Icon = 2, Tip = 4, ShowTip = 0x80;
    private const uint Select = 0x400, KeySelect = 0x401, ContextMenu = 0x7b;
    private const uint LeftUp = 0x202, RightUp = 0x205;
    private const uint Open = 1, Exit = 2;

    private readonly WindowProc procedure;
    private readonly uint taskbarCreated = RegisterWindowMessage("TaskbarCreated");
    private readonly uint callback = RegisterWindowMessage("Mijia.Native.Tray");
    private readonly Action open;
    private readonly Action quit;
    private readonly DispatcherQueueTimer retry = DispatcherQueue.GetForCurrentThread().CreateTimer();
    private readonly bool attached;
    private bool version4;
    private IconData data;

    internal TrayIcon(nint hwnd, Action open, Action quit)
    {
        this.open = open;
        this.quit = quit;
        retry.Interval = TimeSpan.FromSeconds(3);
        retry.Tick += (_, _) => EnsureIcon();
        procedure = HandleMessage;
        data = new()
        {
            Size = (uint)Marshal.SizeOf<IconData>(), Window = hwnd, Id = 1,
            Flags = Message | Icon | Tip | ShowTip, Callback = callback,
            Image = LoadImage(0, Path.Combine(AppContext.BaseDirectory, "icon.ico"), 1, 0, 0, 0x10),
            Tooltip = "米家", Version = 4
        };
#if NATIVE_VERIFY
        // Isolated WinUI checks can exercise Shell_NotifyIcon without showing an icon.
        data.Flags |= 8; // NIF_STATE
        data.State = data.StateMask = 1; // NIS_HIDDEN
#endif
        attached = callback != 0 && data.Image != 0 && SetWindowSubclass(hwnd, procedure, 1, 0);
    }

    internal bool EnsureIcon()
    {
        if (!attached || data.Image == 0) return false;
        // Explorer may have restarted since the last close. Never hide the
        // window on the strength of a stale "registered" flag.
        if (!Shell_NotifyIcon(Modify, ref data))
        {
            if (!Shell_NotifyIcon(Add, ref data))
            {
                // At Windows sign-in Explorer may still be starting.
                if (!retry.IsRunning) retry.Start();
                return false;
            }
            version4 = Shell_NotifyIcon(SetVersion, ref data);
        }
        retry.Stop();
        return true;
    }

    private nint HandleMessage(nint hwnd, uint msg, nuint wParam, nint lParam, nuint id, nuint context)
    {
        if (msg == callback)
        {
            uint code = (uint)lParam & 0xffff;
            if (code is Select or KeySelect or LeftUp) open();
            else if (code == ContextMenu || (!version4 && code == RightUp))
            {
                int x = (short)wParam, y = (short)(wParam >> 16);
                if (!version4 && GetCursorPos(out var cursor)) (x, y) = (cursor.X, cursor.Y);
                ShowMenu(hwnd, x, y);
            }
            return 0;
        }
        if (msg == taskbarCreated && taskbarCreated != 0) EnsureIcon();
        return DefSubclassProc(hwnd, msg, wParam, lParam);
    }

    private void ShowMenu(nint hwnd, int x, int y)
    {
        var menu = CreatePopupMenu();
        if (menu == 0) return;
        uint choice;
        try
        {
            AppendMenu(menu, 0, Open, "打开米家");
            AppendMenu(menu, 0x800, 0, null);
            AppendMenu(menu, 0, Exit, "退出并关闭后台");
            SetForegroundWindow(hwnd);
            const uint rightButton = 2, returnCommand = 0x100;
            choice = TrackPopupMenu(menu, rightButton | returnCommand, x, y, 0, hwnd, 0);
            PostMessage(hwnd, 0, 0, 0);
        }
        finally { DestroyMenu(menu); }
        DispatchCommand(choice);
    }

    private void DispatchCommand(uint choice)
    {
        if (choice == Open) open();
        else if (choice == Exit) quit();
    }

    public void Dispose()
    {
        retry.Stop();
        if (data.Image == 0) return;
        if (attached)
        {
            RemoveWindowSubclass(data.Window, procedure, 1);
            Shell_NotifyIcon(Delete, ref data);
        }
        DestroyIcon(data.Image);
        data.Image = 0;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct IconData
    {
        public uint Size;
        public nint Window;
        public uint Id, Flags, Callback;
        public nint Image;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Tooltip;
        public uint State, StateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string? Info;
        public uint Version;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string? InfoTitle;
        public uint InfoFlags;
        public Guid Guid;
        public nint BalloonIcon;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }
    private delegate nint WindowProc(nint hwnd, uint msg, nuint w, nint l, nuint id, nuint context);

    [DllImport("shell32", CharSet = CharSet.Unicode)] private static extern bool Shell_NotifyIcon(uint operation, ref IconData data);
    [DllImport("comctl32")] private static extern bool SetWindowSubclass(nint hwnd, WindowProc proc, nuint id, nuint context);
    [DllImport("comctl32")] private static extern bool RemoveWindowSubclass(nint hwnd, WindowProc proc, nuint id);
    [DllImport("comctl32")] private static extern nint DefSubclassProc(nint hwnd, uint msg, nuint w, nint l);
    [DllImport("user32", CharSet = CharSet.Unicode)] private static extern uint RegisterWindowMessage(string name);
    [DllImport("user32", CharSet = CharSet.Unicode)] private static extern nint LoadImage(nint instance, string file, uint type, int w, int h, uint flags);
    [DllImport("user32")] private static extern bool DestroyIcon(nint icon);
    [DllImport("user32")] private static extern nint CreatePopupMenu();
    [DllImport("user32", CharSet = CharSet.Unicode)] private static extern bool AppendMenu(nint menu, uint flags, nuint item, string? label);
    [DllImport("user32")] private static extern uint TrackPopupMenu(nint menu, uint flags, int x, int y, int reserved, nint hwnd, nint rect);
    [DllImport("user32")] private static extern bool DestroyMenu(nint menu);
    [DllImport("user32")] private static extern bool GetCursorPos(out Point point);
    [DllImport("user32")] internal static extern bool SetForegroundWindow(nint hwnd);
    [DllImport("user32", CharSet = CharSet.Unicode)] private static extern bool PostMessage(nint hwnd, uint msg, nuint w, nint l);
}
