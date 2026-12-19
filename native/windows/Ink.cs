using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Windows.UI;
using Windows.UI.Text;
using H = Microsoft.UI.Xaml.HorizontalAlignment;
using V = Microsoft.UI.Xaml.VerticalAlignment;

namespace Mijia.Native;

internal sealed class Ink(bool dark)
{
    private readonly Dictionary<uint, SolidColorBrush> colors = [];
    private readonly FontFamily textFont = new("ms-appx:///Assets/MiSansVF.ttf#MiSans, Segoe UI Variable, Microsoft YaHei UI");
    private readonly FontFamily symbolFont = new("Segoe Fluent Icons, Segoe MDL2 Assets");
    internal bool Dark => dark;
    internal SolidColorBrush B(uint light, uint? night = null)
    {
        uint c = dark ? night ?? light : light;
        if (!colors.TryGetValue(c, out var brush))
            colors[c] = brush = new(Color.FromArgb(255, (byte)(c >> 16), (byte)(c >> 8), (byte)c));
        return brush;
    }
    internal SolidColorBrush Canvas => B(0xf3f1ec, 0x1e1e1c);
    internal SolidColorBrush Rail => B(0xebe8e1, 0x252522);
    internal SolidColorBrush Sheet => B(0xffffff, 0x2e2e2a);
    internal SolidColorBrush Text => B(0x211f1b, 0xf8f5ee);
    internal SolidColorBrush Sub => B(0x726c63, 0xbab5ac);
    internal SolidColorBrush Line => B(0xddd8cf, 0x454540);
    internal SolidColorBrush Muted => B(0xd9d4ca, 0x55554e);
    internal SolidColorBrush Green => B(0x008d70, 0x13b891);
    internal SolidColorBrush White => B(0xffffff);
    internal SolidColorBrush Clear { get; } = new(Microsoft.UI.Colors.Transparent);
    internal SolidColorBrush Accent(string kind) => kind switch
    {
        "light" => B(0xcb7909, 0xd88c22),
        "climate" => B(0x2b6ec8, 0x397fd9),
        "curtain" => B(0x107962, 0x13886f),
        _ => Green
    };
    internal SolidColorBrush Hint(string kind) => dark ? Text : kind switch
    {
        "light" => B(0xa45c06),
        "climate" => B(0x1e5bab),
        "curtain" => B(0x086c55),
        _ => Sub
    };
    internal SolidColorBrush Tint(string kind) => kind switch
    {
        "light" => B(0xfdf3e0, 0x433424),
        "climate" => B(0xe7f0fa, 0x23384e),
        _ => Sheet
    };
    internal SolidColorBrush Chip(string kind) => kind switch
    {
        "light" => B(0xfbe3b9, 0x59432a),
        "climate" => B(0xcfe1f6, 0x304860),
        "fan" or "curtain" => B(0xe1efe9, 0x24423a),
        _ => B(0xefece6, 0x3b3b35)
    };

    internal TextBlock Label(string text, double size = 14, Brush? color = null, int weight = 400)
    {
        return new TextBlock
        {
            Text = text,
            FontSize = size,
            Foreground = color ?? Text,
            FontFamily = textFont,
            FontWeight = new FontWeight { Weight = (ushort)weight },
            VerticalAlignment = V.Center,
            TextTrimming = TextTrimming.CharacterEllipsis,
            TextWrapping = TextWrapping.NoWrap,
            MaxLines = 1
        };
    }
    private static readonly Dictionary<string, string> Icons = ReadIcons();
    private static Dictionary<string, string> ReadIcons()
    {
        using var stream = typeof(Ink).Assembly.GetManifestResourceStream("OverviewIcons")!;
        return System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(stream)!;
    }
    internal FrameworkElement Icon(string glyph, Brush? color = null, double size = 17)
    {
        if (Icons.TryGetValue(glyph, out var commands))
        {
            var geometry = (Geometry)Microsoft.UI.Xaml.Markup.XamlBindingHelper.ConvertValue(typeof(Geometry), commands);
            var path = new Microsoft.UI.Xaml.Shapes.Path
            {
                Width = 24,
                Height = 24,
                Data = geometry,
                Stroke = color ?? Text,
                StrokeThickness = 1.8,
                StrokeLineJoin = PenLineJoin.Round,
                StrokeStartLineCap = PenLineCap.Round,
                StrokeEndLineCap = PenLineCap.Round
            };
            return new Viewbox { Width = size, Height = size, Child = path, VerticalAlignment = V.Center };
        }
        return new FontIcon
        {
            Glyph = glyph,
            Foreground = color ?? Text,
            FontSize = size,
            IsTextScaleFactorEnabled = false,
            FontFamily = symbolFont,
            VerticalAlignment = V.Center
        };
    }
    internal FrameworkElement Mark(string kind, bool active = true, int size = 40)
    {
        var glyph = Icons.ContainsKey(kind) ? kind : "device";
        var color = active ? (kind == "fan" ? Green : Hint(kind)) : Sub;
        return new Border
        {
            Background = active ? Chip(kind) : Clear,
            CornerRadius = new(size * .32),
            Width = size,
            Height = size,
            Child = Icon(glyph, color, size * .43),
            VerticalAlignment = V.Center
        };
    }
    internal Button Button(object content, Action action, string name, Brush? fill = null, double radius = 10, Thickness? padding = null)
    {
        var b = new Button
        {
            Content = content,
            Background = fill ?? Clear,
            Foreground = Text,
            BorderBrush = Clear,
            BorderThickness = new(0),
            CornerRadius = new(radius),
            Padding = padding ?? new Thickness(10, 5, 10, 5),
            MinHeight = 0,
            MinWidth = 0,
            VerticalContentAlignment = V.Center,
            HorizontalContentAlignment = H.Center,
            VerticalAlignment = V.Center,
            HorizontalAlignment = H.Stretch
        };
        b.Resources["ButtonBackgroundPointerOver"] = dark ? B(0x4b4943) : B(0xe8e4dc);
        b.Resources["ButtonBackgroundPressed"] = dark ? B(0x57544f) : B(0xddd7ce);
        AutomationProperties.SetName(b, name);
        b.Click += (_, _) => action();
        return b;
    }
    internal Button Action(string text, Action action, bool primary = false)
    {
        var b = Button(Label(text, 14, primary ? Canvas : Text, 600), action, text, primary ? Text : Chip(""), 12, new(17, 9, 17, 9));
        b.Height = 42;
        return b;
    }
    internal Button Glyph(string glyph, string name, Action action, double size = 18)
    {
        var b = Button(Icon(glyph, Sub, size), action, name, null, 10, new(0));
        b.Width = b.Height = 36;
        return b;
    }
    internal static Grid Row(params double[] widths)
    {
        var grid = new Grid();
        foreach (double width in widths)
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = width < 0 ? new GridLength(-width, GridUnitType.Star) : width == 0 ? GridLength.Auto : new GridLength(width) });
        return grid;
    }
    internal static void Place(Grid grid, FrameworkElement item, int column = 0, int row = 0)
    {
        Grid.SetColumn(item, column);
        Grid.SetRow(item, row);
        grid.Children.Add(item);
    }
    internal static StackPanel Stack(double gap = 0, bool horizontal = false, params UIElement[] items)
    {
        var s = new StackPanel { Spacing = gap, Orientation = horizontal ? Orientation.Horizontal : Orientation.Vertical };
        foreach (var item in items) s.Children.Add(item);
        return s;
    }
    internal static Border Box(UIElement child, Brush bg, int radius, Thickness padding) =>
        new() { Child = child, Background = bg, CornerRadius = new(radius), Padding = padding };
}
