using System.Text.Json;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using Windows.System;
using H = Microsoft.UI.Xaml.HorizontalAlignment;
using V = Microsoft.UI.Xaml.VerticalAlignment;
using static Mijia.Native.Ink;

namespace Mijia.Native;

internal enum Section { Running, Cameras, Idle, Other, Offline }

// Stable visual for a single device. Pointer movement changes this card's
// bindings in place and never rebuilds the surrounding layout or the slider.
internal sealed class Tile
{
    internal readonly ControlLane Lane;
    internal readonly Border Root = new() { CornerRadius = new(18) };
    internal Device Device => Lane.Device;
    private Card Card => Lane.Display;
    private string Kind => Device.Kind;
    private readonly Ink ink;
    private readonly Action expand;
    private readonly List<Action> bindings = [];
    private readonly List<Action> cancelDrags = [];
    internal void LeaveView()
    {
        foreach (var cancel in cancelDrags) cancel();
        Lane.CancelPreview();
    }

    private bool applying;
    private string? structure;
    internal int Updates { get; private set; }
    internal bool Tall { get; set; }
    internal bool Expanded { get; set; }
    internal double Height { get; private set; }
    internal bool On => Power == true;
    private bool? Power => Lane.Power;
    private long paintedRevision = -1;
    internal bool NeedsRefresh => paintedRevision != Lane.Revision;
    internal Section Group => Kind == "camera" ? Section.Cameras : !Device.Online ? Section.Offline :
        Power switch { true => Section.Running, false => Section.Idle, _ => Section.Other };
    private Field? Lookup(string id) => Card.Panel?.Find(id);
    internal bool Detailed => Fields().Any();
    private IEnumerable<Field> Fields() => Card.Panel?.Controls.Where(c => c.Id != Card.Panel.HeaderControl &&
        (c.Kind is "choices" or "toggle" or "action" || (c.Kind is "slider" or "stepper" && c.Range?.Valid == true))) ?? [];

    internal Tile(ControlLane lane, Ink ink, Action expand)
    {
        Lane = lane; this.ink = ink; this.expand = expand;
        AutomationProperties.SetName(Root, Device.Name);
    }
    private string? CurtainAction => Card.Quick is { Kind: "curtain", Enabled: true } q &&
        q.Action is "open" or "close" or "pause" && !Fields().Any(f => f.Kind is "choices" or "action") ? q.Action : null;
    private readonly Dictionary<string, Action> sliderUpdates = [];
    private Action? caption;
    private string? levelOutsideCaption;
    private void BindSlider(string id, Action refresh)
    {
        bindings.Add(refresh);
        sliderUpdates[id] = sliderUpdates.GetValueOrDefault(id) + refresh;
    }
    internal bool UpdateSlider(string id)
    {
        if (!sliderUpdates.TryGetValue(id, out var refresh)) return false;
        Updates++;
        applying = true;
        try
        {
            if (id != levelOutsideCaption) caption?.Invoke();
            refresh();
            paintedRevision = Lane.Revision;
        }
        finally { applying = false; }
        return true;
    }
    internal void Update()
    {
        Updates++;
        var shape = $"{Tall}/{Expanded}/{Group}/{Card.Panel?.TemplateId}/{Card.Panel?.HeaderControl}/{Edit.CanSwitch(Card)}/{CurtainAction}/{Detailed}";
        if (Tall || Expanded) shape += string.Join(";", Fields().Select(f => $"{f.Id}/{f.Kind}/{f.Range}/{f.Label}/{f.Options?.Length}"));
        if (shape != structure)
        {
            structure = shape; bindings.Clear(); sliderUpdates.Clear(); cancelDrags.Clear(); caption = null;
            if (Kind == "camera") Camera();
            else if (Tall || Expanded) Large();
            else Compact();
        }
        applying = true;
        try
        {
            foreach (var apply in bindings) apply();
            paintedRevision = Lane.Revision;
        }
        finally { applying = false; }
    }

    private (double? Value, bool Live) Opening(Field field)
    {
        var value = field.Value.Number();
        bool live = Card.CurrentOpening is double actual && (!Lane.Projecting(field.Id) || actual == value);
        return (live ? Card.CurrentOpening : value, live);
    }
    private Limits? toneRange;
    private Option[]? toneOptions;
    private string Caption()
    {
        levelOutsideCaption = null;
        string? detail = Card.Caption;
        if (!Device.Online) detail = "离线";
        else if (!Lane.Available) detail = "状态暂不可用";
        else if (Card.Quick?.Group is { } group)
        {
            int n = group.Members.Count(m => m.Selected == true);
            detail = group.Members.Any(m => m.Selected == null) ? "状态未读取" : $"{group.Members.Length} 路中 {n} 路开";
        }
        else if (Kind == "curtain" && Fields().FirstOrDefault(c => c.Appearance == "curtain-position") is { } position)
        {
            var (n, live) = Opening(position);
            if (n != null) detail = live ? $"打开{n:0.#}%" : $"目标开度 {n:0.#}%";
        }
        else if (Power == false) detail = "已关闭";
        else if (Kind == "light" && Power == true)
        {
            var tone = Fields().FirstOrDefault(c => c.Label == "色温");
            var level = Fields().FirstOrDefault(c => c.Kind == "slider" && c.Range?.Unit == "%");
            if (toneRange != tone?.Range)
            {
                toneRange = tone?.Range;
                toneOptions = tone?.Presets();
            }
            double? kelvin = tone?.Value.Number();
            var name = kelvin is double k ? toneOptions?.MinBy(x => Math.Abs((x.Value.Number() ?? 0) - k))?.Label : null;
            if (level?.Value.Number() is { } b && (!Tall || name == null))
                detail = $"{DisplayNumber(level, b):0.#}%" + (name == null ? "" : " · " + name);
            else if (name != null)
            {
                // This layout shows brightness in the large reading and
                // only the tone in the subtitle. Other layouts show both.
                detail = name;
                if (Tall && level?.Id != tone?.Id) levelOutsideCaption = level?.Id;
            }
            else detail = "已开启";
        }
        else if (On && (Lane.Pending || detail is null or "已关闭" or "关"))
            detail = "已开启";
        var prefix = string.IsNullOrWhiteSpace(Device.RoomName) ? "" : Device.RoomName;
        return string.IsNullOrWhiteSpace(detail) ? prefix : prefix.Length == 0 ? detail : $"{prefix} · {detail}";
    }

    private FrameworkElement Toggle(bool large)
    {
        var track = new Border { Width = 52, Height = 30, CornerRadius = new(15), Padding = new(3) };
        var thumb = new Ellipse { Width = 24, Height = 24, Fill = ink.White };
        track.Child = thumb;
        var btn = ink.Button(track, () => Lane.Switch(!On), Device.Name + " 电源", null, 18, new(0));
        bindings.Add(() =>
        {
            track.Background = On ? (large ? ink.Accent(Kind) : ink.Green) : ink.Muted;
            thumb.HorizontalAlignment = On ? H.Right : H.Left;
            btn.IsEnabled = Lane.Writable && Edit.CanSwitch(Card);
            AutomationProperties.SetName(btn, Device.Name + (On ? " 关闭" : " 开启"));
        });
        return btn;
    }
    private FrameworkElement Title(bool large)
    {
        var grid = Row(0, -1, 0);
        grid.ColumnSpacing = 12;
        var mark = ink.Mark(Kind, large || On, large ? 44 : 40);
        Place(grid, mark);
        var title = ink.Label(Device.Name, large ? 16 : 15, Group == Section.Offline ? ink.Sub : ink.Text, 650);
        var text = ink.Label("", 12, large ? ink.Hint(Kind) : ink.Sub);
        caption = () =>
        {
            var value = Caption();
            if (text.Text != value) text.Text = value;
        };
        bindings.Add(caption);
        var labels = Stack(2, false, title, text);
        labels.VerticalAlignment = V.Center;
        if (Detailed && (!large || !Tall || Fields().Count() > 2))
        {
            var btn = ink.Button(labels, expand, Device.Name + " 控制", null, 8, new(0));
            btn.HorizontalContentAlignment = H.Stretch;
            Place(grid, btn, 1);
        }
        else Place(grid, labels, 1);
        if (Edit.CanSwitch(Card)) Place(grid, Toggle(large), 2);
        else if (CurtainAction is { } action)
        {
            var button = ink.Action(action switch { "close" => "关闭", "pause" => "暂停", _ => "打开" }, () => Lane.Curtain(action));
            bindings.Add(() => button.IsEnabled = Lane.Writable && !Lane.Projecting("$curtain"));
            Place(grid, button, 2);
        }
        else if (Detailed && !large) Place(grid, ink.Glyph("\uE76C", "展开控制", expand, 13), 2);
        else if (Device.ReadOnly) Place(grid, ink.Icon("\uE72E", ink.Sub, 14), 2);
        return grid;
    }
    private void Compact()
    {
        bool idle = Group is Section.Idle or Section.Offline;
        Root.Background = idle ? ink.Clear : ink.Sheet;
        Root.BorderBrush = ink.Line;
        Root.BorderThickness = new(idle ? 1 : 0);
        Root.Padding = new(16, 0, 18, 0);
        Root.Child = Title(false);
        Height = idle ? 68 : 74;
    }
    private void Camera()
    {
        var preview = new Grid();
        var status = Stack(5, true, ink.Label("●", 10, Device.Online ? ink.Green : ink.Muted), ink.Label(Device.Online ? "在线" : "离线", 12, ink.White, 600));
        var badge = Box(status, ink.B(0x161614), 18, new(9, 4, 9, 4));
        badge.HorizontalAlignment = H.Left;
        badge.VerticalAlignment = V.Top;
        badge.Margin = new(12);
        preview.Children.Add(badge);
        preview.Children.Add(ink.Icon("camera", ink.B(0xa39988), 23));
        var label = Row(-1, 0);
        Place(label, ink.Label(Device.Name, 14, ink.Text, 600));
        Place(label, ink.Label(Device.RoomName, 12, ink.Sub), 1);
        var surface = Box(preview, ink.B(0x2a2722), 16, new(0));
        surface.Height = 154;
        Root.Child = Stack(8, false, surface, label);
        Height = 190;
    }
    private void Large()
    {
        var fields = Fields().ToArray();
        Root.Background = ink.Tint(Kind);
        Root.Padding = new(20);
        Root.BorderThickness = new(0);
        var area = new Grid();
        area.RowDefinitions.Add(new() { Height = GridLength.Auto });
        area.RowDefinitions.Add(new() { Height = new GridLength(1, GridUnitType.Star) });
        area.RowDefinitions.Add(new() { Height = GridLength.Auto });
        Place(area, Title(true));
        var primary = fields.FirstOrDefault(f => f.Kind is "slider" or "stepper" && f.Presets() == null);
        if (primary != null) Place(area, Level(primary), 0, 1);
        var commands = Stack(6);
        var extras = fields.Where(f => f != primary).OrderByDescending(f => f.Kind == "choices" || f.Presets() != null).ToList();
        if (!Expanded) extras = extras.Take(1).ToList();
        foreach (var extra in extras)
        {
            if (extra.Presets() != null || extra.Kind == "choices") commands.Children.Add(Choices(extra));
            else if (extra.Kind is "slider" or "stepper") commands.Children.Add(Level(extra));
            else
            {
                var button = ink.Action(extra.Label, () =>
                {
                    if (Lookup(extra.Id) is { } field)
                        Lane.Set(field.Id, field.Kind == "toggle" ? Wire.Value(field.Value.Bool() != true) : field.Value);
                });
                bindings.Add(() =>
                {
                    var field = Lookup(extra.Id);
                    button.IsEnabled = Lane.Writable && field?.Enabled == true;
                    if (button.Content is TextBlock label) label.Text = field?.Kind == "toggle" ? field.Label + (field.Value.Bool() == true ? " · 开" : " · 关") : field?.Label ?? "";
                });
                commands.Children.Add(button);
            }
        }
        Place(area, commands, 0, 2);
        Height = 260 + Math.Max(0, extras.Count - 1) * 48 + extras.Count(f => f.Kind is "slider" or "stepper" && f.Presets() == null) * 90;
        Root.Child = area;
    }
    private static double DisplayNumber(Field field, double n)
    {
        if (field.Appearance?.EndsWith("brightness", StringComparison.Ordinal) == true && field.Range is { Unit: "%", Valid: true } r && r.Max > 100)
            return Math.Clamp(Math.Round(100 * (n - r.Min) / (r.Max - r.Min)), 0, 100);
        return n;
    }
    private FrameworkElement Level(Field initial)
    {
        var range = initial.Range!;
        var area = Stack(0);
        area.Margin = new(0, 9, 0, 4);
        var number = ink.Label("", 43, ink.Text, 600);
        var unit = ink.Label(range.Unit, 17, ink.Hint(Kind), 600);
        unit.Margin = new(0, 0, 2, 8); unit.VerticalAlignment = V.Bottom;
        var title = ink.Label(initial.Label, 14, ink.Hint(Kind), 550);
        title.Margin = new(0, 0, 0, 9); title.VerticalAlignment = V.Bottom;
        var metric = Stack(4, true, number, unit, title);
        var id = initial.Id;
        bool curtain = initial.Appearance == "curtain-position";
        BindSlider(id, () =>
        {
            if (Lookup(id) is not { } field) return;
            double? value = field.Value.Number();
            if (curtain)
            {
                var opening = Opening(field);
                value = opening.Value;
                title.Text = opening.Live ? "当前开度" : "目标开度";
            }
            if (value is not double n) number.Text = "—";
            else
            {
                var display = DisplayNumber(field, n);
                number.Text = display is >= int.MinValue and <= int.MaxValue && display == (int)display
                    ? ((int)display).ToString() : display.ToString("0.##");
            }
        });
        if (initial.Kind == "stepper")
        {
            var row = Row(0, -1, 0);
            metric.HorizontalAlignment = H.Center;
            Place(row, metric, 1);
            foreach (int delta in new[] { -1, 1 })
            {
                var btn = ink.Button(ink.Icon(delta < 0 ? "\uE738" : "\uE710", ink.Hint(Kind), 14), () =>
                {
                    if (Lookup(id)?.Value.Number() is double current) Lane.Set(id, Wire.Value(range.Snap(current + delta * range.Step)));
                }, delta < 0 ? "调低" + initial.Label : "调高" + initial.Label, ink.Sheet, 22, new(0));
                btn.Width = btn.Height = 44;
                BindSlider(id, () =>
                {
                    var f = Lookup(id);
                    btn.IsEnabled = Lane.Writable && f?.Enabled == true && f.Value.Number() is double n && range.Accepts(n + delta * range.Step);
                });
                Place(row, btn, delta < 0 ? 0 : 2);
            }
            area.Children.Add(row);
            return area;
        }
        area.Children.Add(metric);
        var slider = new Slider
        {
            Minimum = range.Min,
            Maximum = range.Max,
            StepFrequency = range.Step,
            SmallChange = range.Step,
            LargeChange = range.Step * 5,
            IsThumbToolTipEnabled = false,
            HorizontalAlignment = H.Stretch,
            Height = 36,
            MinWidth = 0,
            Margin = new(0),
            Foreground = ink.Accent(Kind)
        };
        AutomationProperties.SetName(slider, Device.Name + " " + initial.Label);
        foreach (var key in new[] { "SliderThumbBackground", "SliderTrackValueFill", "SliderTrackValueFillPointerOver", "SliderThumbBackgroundPointerOver" })
            slider.Resources[key] = ink.Accent(Kind);
        bool dragging = false, dirty = false, acceptingSample = false;
        var timer = slider.DispatcherQueue.CreateTimer();
        timer.Interval = TimeSpan.FromMilliseconds(180);
        timer.IsRepeating = false;
        void Commit()
        {
            timer.Stop();
            if (!dirty) return;
            dirty = false;
            if (!Lane.Previewing(id)) return;
            if (!Lane.Set(id, Wire.Value(range.Snap(slider.Value)))) Lane.CancelPreview();
        }
        void Cancel()
        {
            timer.Stop(); dragging = false; dirty = false;
            if (Lane.Previewing(id)) Lane.CancelPreview();
        }
        cancelDrags.Add(Cancel);
        timer.Tick += (_, _) => Commit();
        slider.AddHandler(UIElement.PointerPressedEvent, new PointerEventHandler((_, _) => { dragging = true; timer.Stop(); }), true);
        slider.AddHandler(UIElement.PointerReleasedEvent, new PointerEventHandler((_, _) => { dragging = false; Commit(); }), true);
        slider.AddHandler(UIElement.PointerCanceledEvent, new PointerEventHandler((_, _) => Cancel()), true);
        slider.AddHandler(UIElement.PointerCaptureLostEvent, new PointerEventHandler((_, _) =>
        {
            if (dragging) slider.DispatcherQueue.TryEnqueue(() => { if (dragging) Cancel(); });
        }), true);
        slider.KeyDown += (_, e) => { if (e.Key == VirtualKey.Escape) { Cancel(); e.Handled = true; } };
        slider.Unloaded += (_, _) => { if (dirty && !slider.IsLoaded) Cancel(); };
        slider.ValueChanged += (_, e) =>
        {
            if (applying || !slider.IsEnabled) return;
            var n = range.Snap(e.NewValue);
            acceptingSample = true;
            try { dirty = Lane.Set(id, Wire.Value(n), true); }
            finally { acceptingSample = false; }
            if (dirty && !dragging) { timer.Stop(); timer.Start(); }
        };
        BindSlider(id, () =>
        {
            if (acceptingSample && Lane.Previewing(id) && Card.Panel?.AffectsOthers(id) == false) return;
            var f = Lookup(id);
            if (dirty && !Lane.Previewing(id)) { timer.Stop(); dirty = false; }
            slider.IsEnabled = Lane.Writable && f?.Enabled == true && f.Value.Number() != null;
            var value = curtain && f != null ? Opening(f).Value : f?.Value.Number();
            if (!dirty && value is double n) slider.Value = Math.Clamp(n, range.Min, range.Max);
        });
        if (curtain)
        {
            var track = new Grid { Height = 36, Margin = new(0, 8, 0, 5) };
            var drape = Row(-1, -1, -1);
            drape.Background = ink.Chip("");
            var shade = ink.B(0xa2cfc0, 0x498677);
            Place(drape, new Border { Background = shade, CornerRadius = new(9, 0, 0, 9) }, 0);
            Place(drape, new Border { Background = shade, CornerRadius = new(0, 9, 9, 0) }, 2);
            BindSlider(id, () =>
            {
                if (Lookup(id) is not { } f) return;
                var open = Math.Clamp((Opening(f).Value ?? 0) / 100, 0, 1);
                double side = 1 - .84 * open;
                bool left = f.CurtainOpening == "single-left", right = f.CurtainOpening == "single-right";
                drape.ColumnDefinitions[0].Width = new GridLength(right ? 0 : left ? 2 * side : side, GridUnitType.Star);
                drape.ColumnDefinitions[1].Width = new GridLength(2 - 2 * side, GridUnitType.Star);
                drape.ColumnDefinitions[2].Width = new GridLength(left ? 0 : right ? 2 * side : side, GridUnitType.Star);
            });
            track.Children.Add(drape);
            slider.Opacity = .12;
            slider.GotFocus += (_, _) => slider.Opacity = .85;
            slider.LostFocus += (_, _) => slider.Opacity = .12;
            track.Children.Add(slider); area.Children.Add(track);
        }
        else
        {
            var label = ink.Label("调节" + initial.Label, 12, ink.Hint(Kind));
            label.Margin = new(0, 5, 0, -4);
            area.Children.Add(label);
            area.Children.Add(slider);
        }
        return area;
    }

    private FrameworkElement Choices(Field field)
    {
        var presets = field.Presets();
        var options = presets ?? field.Options ?? [];
        var row = Row(Enumerable.Repeat(-1d, options.Length).ToArray());
        row.ColumnSpacing = 6;
        for (int index = 0; index < options.Length; index++)
        {
            int slot = index;
            // A mode refresh may replace the enum but keep the option count.
            Option? Resolve() => presets?[slot] ?? Lookup(field.Id)?.Options?.ElementAtOrDefault(slot);
            var label = ink.Label(options[slot].Label, 13, null, 600);
            var b = ink.Button(label, () =>
            {
                if (Resolve() is { } option) Lane.Set(field.Id, option.Value);
            }, options[slot].Label, ink.Chip(Kind), 10, new(2));
            b.Height = 36;
            bindings.Add(() =>
            {
                if (Lookup(field.Id) is not { } f || Resolve() is not { } option) { b.IsEnabled = false; return; }
                if (label.Text != option.Label) { label.Text = option.Label; AutomationProperties.SetName(b, option.Label); }
                var selected = f.Value.Same(option.Value);
                if (presets != null && f.Value.Number() is double n)
                    selected = presets.MinBy(o => Math.Abs(o.Value.Number()!.Value - n)) == option;
                b.IsEnabled = Lane.Writable && f.Enabled;
                b.Background = selected ? ink.Accent(Kind) : ink.Chip(Kind);
                label.Foreground = selected ? ink.White : ink.Hint(Kind);
            });
            Place(row, b, index);
        }
        return row;
    }
}
