using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System.Text.Json;
using H = Microsoft.UI.Xaml.HorizontalAlignment;
using V = Microsoft.UI.Xaml.VerticalAlignment;
using static Mijia.Native.Ink;
namespace Mijia.Native;

internal sealed partial class MainWindow
{
    private readonly Dictionary<string, ControlLane> lanes = [];
    // Keep at most one control tree per device in the current home/theme.
    // Only tiles in the active view take part in layout and change callbacks.
    private readonly Dictionary<string, Tile> roomTiles = [];
    private readonly Dictionary<string, Tile> tiles = [];
    private readonly Dictionary<string, Action<bool>> roomSelections = [];
    private TextBlock? roomHeading, emptyRoom;
    private readonly Dictionary<string, TextBlock> dots = [];
    private readonly HashSet<string> sceneBusy = [];
    private readonly HashSet<string> expanded = [];
    private Grid boardGrid = new() { ColumnSpacing = 14 };
    private StackPanel readingBadges = Stack(10, true);
    private readonly Dictionary<string, string> lastShapes = [];
    private ScrollViewer? scroll;
    private bool rendering;
    private bool batching, layoutChanged, readingsChanged, dotsChanged;
    private readonly List<FrameworkElement> sectionLabels = [];
    private string room = "*";
    private bool scenePage, loadingScenes;
    private StackPanel? sceneSlot;
    private TextBlock? scenesBadge;
    private bool settingsPage;
    private int columns = 3;
    private int compact;
    private HomeInfo? SelectedHome => homes.FirstOrDefault(h => h.Id == board?.HomeId);
    private Room[] Rooms()
    {
        var rooms = SelectedHome?.Rooms.ToList() ?? [];
        var ids = rooms.Select(r => r.Id).ToHashSet();
        foreach (var device in board?.Devices ?? [])
            if (ids.Add(device.RoomId))
                rooms.Add(new(device.RoomId, string.IsNullOrWhiteSpace(device.RoomName) ? "未分配" : device.RoomName));
        return rooms.ToArray();
    }

    private IEnumerable<ControlLane> LanesIn(string roomId)
    {
        var visible = lanes.Values.Where(l => roomId == "*" ? !l.Device.HomeHidden : l.Device.RoomId == roomId);
        if (board?.RoomOrders.TryGetValue(roomId, out var order) == true)
        {
            var rank = order.Select((did, index) => (did, index)).DistinctBy(x => x.did).ToDictionary(x => x.did, x => x.index);
            return visible.OrderBy(l => rank.GetValueOrDefault(l.Device.Did, int.MaxValue));
        }
        return visible;
    }

    private void UpdateSize(double width)
    {
        if (width <= 0) return;
        int next = width < 740 ? 2 : width < 1110 ? 1 : 0;
        double rail = next switch { 0 => 232, 1 => 184, _ => 60 };
        int count = Math.Clamp((int)((width - rail - (next == 0 ? 80 : 36) + 14) / 314), 1, 4);
        if (compact == next && columns == count) return;
        bool changeRail = compact != next;
        compact = next; columns = count;
        if (board == null || busy || rendering) return;
        if (changeRail) Render(true);
        else if (!scenePage && !settingsPage)
        {
            SetColumns();
            ArrangeTiles();
        }
    }

    private void SetColumns()
    {
        boardGrid.ColumnDefinitions.Clear();
        for (int i = 0; i < columns; i++)
            boardGrid.ColumnDefinitions.Add(new() { Width = new GridLength(1, GridUnitType.Star) });
    }

    private void LeaveRoom()
    {
        // Cancel keyboard timers as well as pointer drags before hiding a tile.
        foreach (var tile in tiles.Values) tile.LeaveView();
        tiles.Clear();
        lastShapes.Clear();
    }

    private void ShowRoom()
    {
        if (roomHeading == null || sceneSlot == null || emptyRoom == null) return;
        roomHeading.Text = room == "*" ? "全屋" : Rooms().FirstOrDefault(r => r.Id == room)?.Name ?? "全屋";
        sceneSlot.Children.Clear();
        SceneStrip(sceneSlot);
        foreach (var lane in LanesIn(room))
        {
            var id = lane.Device.Did;
            if (!roomTiles.TryGetValue(id, out var tile))
                roomTiles[id] = tile = new(lane, ink, () =>
                {
                    if (!expanded.Add(id)) expanded.Remove(id);
                    ArrangeTiles();
                });
            tiles[id] = tile;
        }
        foreach (var (id, tile) in roomTiles)
        {
            var visibility = tiles.ContainsKey(id) ? Visibility.Visible : Visibility.Collapsed;
            if (tile.Root.Visibility != visibility) tile.Root.Visibility = visibility;
        }
        emptyRoom.Visibility = tiles.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        ArrangeTiles();
    }

    private void Render(bool keepScroll = false)
    {
        if (rendering || board == null || lifetime.IsCancellationRequested) return;
        rendering = true;
        try
        {
            var previous = keepScroll ? scroll?.VerticalOffset ?? 0 : 0;
            LeaveRoom();
            boardGrid.Children.Clear();
            root.Children.Clear();
            boardGrid = new Grid { ColumnSpacing = 14 };
            readingBadges = Stack(10, true);
            SetColumns();
            roomSelections.Clear(); dots.Clear(); sectionLabels.Clear();
            roomHeading = emptyRoom = summaryBlock = null;
            sceneSlot = null; scenesBadge = null;
            var frame = Row(compact switch { 0 => 232, 1 => 184, _ => 60 }, -1);
            var list = Stack();
            double margin = compact == 0 ? 40 : 18;
            list.Padding = new(margin, compact == 0 ? 32 : 18, margin, 36);
            scroll = new ScrollViewer
            {
                Content = list,
                HorizontalScrollMode = ScrollMode.Disabled,
                HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto
            };
            Place(frame, Sidebar(), 0);
            Place(frame, scroll, 1);
            root.Children.Add(frame);
            if (settingsPage) Settings(list);
            else if (scenePage) SceneList(list);
            else
            {
                var title = Row(-1, 0);
                var labels = Stack(9);
                roomHeading = ink.Label("", 30, ink.Text, 700);
                labels.Children.Add(roomHeading);
                var note = ink.Label("", 14, ink.Sub);
                labels.Children.Add(note);
                summaryBlock = note;
                Place(title, labels);
                var badges = Stack(8, true);
                badges.VerticalAlignment = V.Center;
                if (compact != 2) badges.Children.Add(readingBadges);
                badges.Children.Add(ink.Glyph("\uE72C", "刷新", () => _ = Reload(true), 16));
                Place(title, badges, 1);
                list.Children.Add(title);
                if (compact == 2)
                {
                    readingBadges.Margin = new(0, 12, 0, 0);
                    list.Children.Add(readingBadges);
                }
                else readingBadges.Margin = new(0);
                sceneSlot = Stack();
                list.Children.Add(sceneSlot);
                list.Children.Add(boardGrid);
                emptyRoom = ink.Label("这里还没有设备", 16, ink.Sub);
                emptyRoom.Margin = new(0, 36, 0, 0);
                list.Children.Add(emptyRoom);
                ShowRoom();
            }
            if (previous > 0)
            {
                var viewer = scroll;
                var page = room;
                DispatcherQueue.TryEnqueue(() =>
                {
                    if (scroll == viewer && room == page) viewer.ChangeView(null, previous, null, true);
                });
            }
        }
        finally { rendering = false; }
    }

    private TextBlock? summaryBlock;
    private FrameworkElement Sidebar()
    {
        int pad = compact == 2 ? 8 : 16;
        var rail = new Grid { Padding = new(pad, 22, pad, 12), Background = ink.Rail, BorderThickness = new(0, 0, 1, 0), BorderBrush = ink.Line };
        rail.RowDefinitions.Add(new() { Height = GridLength.Auto });
        rail.RowDefinitions.Add(new() { Height = new GridLength(1, GridUnitType.Star) });
        rail.RowDefinitions.Add(new() { Height = GridLength.Auto });
        var home = Row(0, -1, 0);
        home.ColumnSpacing = compact == 2 ? 0 : 10;
        var logo = Box(ink.Icon("home", ink.Canvas, 18), ink.Text, 10, new(0));
        logo.Width = logo.Height = 34;
        Place(home, logo);
        if (compact != 2)
        {
            string name = SelectedHome?.Name ?? "我的家庭";
            var text = Stack(1, false, ink.Label(name, 15, ink.Text, 650), ink.Label($"{lanes.Count} 台设备" + (link?.Preview == true && compact == 0 ? " · 模拟" : ""), 12, ink.Sub));
            Place(home, text, 1);
            Place(home, ink.Icon("\uE70D", ink.Sub, 12), 2);
        }
        var homesButton = ink.Button(home, () => { }, "切换家庭", null, 10, new(compact == 2 ? 4 : 10, 8, compact == 2 ? 4 : 10, 8));
        homesButton.HorizontalContentAlignment = H.Stretch;
        homesButton.Margin = new(0, 0, 0, 21);
        var choices = new MenuFlyout();
        foreach (var h in homes)
        {
            var item = new MenuFlyoutItem { Text = h.Name };
            item.Click += (_, _) => _ = SwitchHome(h.Id);
            choices.Items.Add(item);
        }
        homesButton.Flyout = choices;
        Place(rail, homesButton);
        var nav = Stack(2);
        void Entry(string key, string text, string glyph, int n, bool selected, Action action)
        {
            var line = Row(0, 0, -1, 0);
            TextBlock? label = null;
            if (compact == 2)
                Place(line, ink.Icon(glyph, selected ? ink.Green : ink.Text), 2);
            else
            {
                label = ink.Label(text, 15, ink.Text, selected ? 650 : 440);
                Place(line, label);
                if (key != "*" && key != "#")
                {
                    var dot = ink.Label("●", 9, ink.Green);
                    dot.Margin = new(8, 0, 0, 0);
                    dots[key] = dot;
                    Place(line, dot, 1);
                }
                var count = ink.Label(n.ToString(), 13, ink.Sub);
                if (key == "#") { scenesBadge = count; if (loadingScenes) count.Text = "…"; }
                Place(line, count, 3);
            }
            var btn = ink.Button(line, action, text, selected ? ink.Sheet : null, 11, new(compact == 2 ? 0 : 12, 0, compact == 2 ? 0 : 12, 0));
            if (key != "#") roomSelections[key] = active =>
            {
                btn.Background = active ? ink.Sheet : ink.Clear;
                if (label != null)
                    label.FontWeight = new Windows.UI.Text.FontWeight { Weight = (ushort)(active ? 650 : 440) };
                else
                {
                    line.Children.Clear();
                    Place(line, ink.Icon(glyph, active ? ink.Green : ink.Text), 2);
                }
            };
            btn.Height = 42;
            btn.HorizontalContentAlignment = H.Stretch;
            nav.Children.Add(btn);
        }
        Entry("*", "全屋", "home", lanes.Values.Count(l => !l.Device.HomeHidden), room == "*" && !scenePage && !settingsPage, () => Navigate("*"));
        Entry("#", "场景", "\uE945", scenes.Length, scenePage, () => Navigate("#"));
        if (compact != 2)
        {
            var header = ink.Label("房间", 12, ink.Sub);
            header.Margin = new(12, 18, 0, 3);
            nav.Children.Add(header);
            var sizes = lanes.Values.CountBy(l => l.Device.RoomId).ToDictionary();
            foreach (var r in Rooms())
                Entry(r.Id, r.Name, "\uE8B7", sizes.GetValueOrDefault(r.Id), r.Id == room && !scenePage && !settingsPage, () => Navigate(r.Id));
        }
        else
        {
            var menu = new MenuFlyout();
            foreach (var r in Rooms())
            {
                var item = new MenuFlyoutItem { Text = r.Name };
                item.Click += (_, _) => Navigate(r.Id);
                menu.Items.Add(item);
            }
            var btn = ink.Glyph("\uE8B7", "房间", () => { });
            btn.Flyout = menu;
            nav.Children.Add(btn);
        }
        Place(rail, new ScrollViewer { Content = nav, HorizontalScrollMode = ScrollMode.Disabled }, 0, 1);
        var bottom = Row(-1, 0);
        if (compact != 2)
        {
            var letter = Box(ink.Label("Mi", 13, ink.Text, 650), ink.Muted, 18, new(8));
            var account = ink.Button(Stack(10, true, letter, ink.Label(link?.Preview == true ? "模拟家庭" : "我的账号", 14, ink.Text, 520)), () => Navigate("@"), "我的账号", null, 10, new(8, 5, 4, 5));
            account.HorizontalContentAlignment = H.Left;
            Place(bottom, account);
        }
        Place(bottom, ink.Glyph("settings", "设置", () => Navigate("@"), 20), 1);
        Place(rail, bottom, 0, 2);
        if (scenePage || settingsPage) UpdateDots();
        return rail;
    }

    private void Navigate(string page)
    {
        if (busy || rendering || board == null) return;
        if (!scenePage && !settingsPage && page != "#" && page != "@")
        {
            if (page == room) return;
            rendering = true;
            try
            {
                LeaveRoom();
                roomSelections.GetValueOrDefault(room)?.Invoke(false);
                room = page;
                roomSelections.GetValueOrDefault(room)?.Invoke(true);
                expanded.Clear();
                ShowRoom();
                scroll?.ChangeView(null, 0, null, true);
            }
            finally { rendering = false; }
            return;
        }
        scenePage = page == "#"; settingsPage = page == "@";
        if (!scenePage && !settingsPage) room = page;
        expanded.Clear();
        Render();
    }

    private IEnumerable<Scene> Pinned()
    {
        if (board?.Shortcuts.TryGetValue(room, out var saved) == true)
            return saved.SceneIds.Where(id => !saved.HiddenSceneIds.Contains(id)).Select(id => scenes.FirstOrDefault(s => s.Id == id)).OfType<Scene>();
        return room == "*" ? scenes.OrderByDescending(s => s.Common).Take(4) : scenes.Where(s => s.RoomIds.Contains(room)).Take(4);
    }

    private Button SceneButton(Scene scene, int index)
    {
        var color = index == 0 ? ink.Canvas : ink.Text;
        var glyph = scene.Name switch
        {
            var name when name.Contains("观影") || name.Contains("电影") => "cinema",
            var name when name.Contains("回家") => "home",
            var name when name.Contains("离家") => "leave",
            var name when name.Contains("睡") || name.Contains("晚安") => "sleep",
            _ => "\uE945"
        };
        var btn = ink.Button(Stack(9, true, ink.Icon(glyph, color, 15), ink.Label(scene.Name, 14, color, 600)),
            () => _ = RunScene(scene.Id), scene.Name, index == 0 ? ink.Text : ink.Sheet, 26, new(16, 0, 16, 0));
        btn.Height = 48; btn.MaxWidth = 205;
        btn.BorderBrush = index == 0 ? ink.Text : ink.Line;
        btn.BorderThickness = new(1);
        return btn;
    }

    private void SceneStrip(StackPanel page)
    {
        var rail = Stack(10, true);
        rail.Margin = new(0, 30, 0, 0);
        int i = 0;
        foreach (var scene in Pinned()) rail.Children.Add(SceneButton(scene, i++));
        var all = ink.Button(ink.Icon("\uE712", ink.Sub), () => Navigate("#"), "全部场景", null, 24, new(0));
        all.Width = all.Height = 48; all.BorderThickness = new(1); all.BorderBrush = ink.Line;
        rail.Children.Add(all);
        page.Children.Add(new ScrollViewer
        {
            Content = rail,
            HorizontalScrollMode = ScrollMode.Enabled,
            HorizontalScrollBarVisibility = ScrollBarVisibility.Auto,
            VerticalScrollMode = ScrollMode.Disabled,
            VerticalScrollBarVisibility = ScrollBarVisibility.Disabled
        });
    }
    private void SceneList(StackPanel page)
    {
        page.Children.Add(ink.Label("场景", 30, ink.Text, 700));
        var panel = Stack(12);
        panel.Margin = new(0, 28, 0, 0);
        if (loadingScenes) panel.Children.Add(new ProgressRing { IsActive = true, Width = 26, Height = 26 });
        else if (scenes.Length == 0) panel.Children.Add(ink.Label("暂无手动场景", 15, ink.Sub));
        foreach (var (scene, index) in scenes.Select((s, i) => (s, i)))
        {
            var btn = SceneButton(scene, index);
            btn.MaxWidth = double.PositiveInfinity;
            btn.Height = 58; btn.CornerRadius = new(14);
            btn.HorizontalContentAlignment = H.Left;
            panel.Children.Add(btn);
        }
        page.Children.Add(panel);
    }
    private async Task RunScene(string id)
    {
        if (busy || link == null || board == null || !sceneBusy.Add(id)) return;
        var at = epoch;
        try
        {
            await link.Read<JsonElement>(new { op = "scene", context = board.Context, sceneId = id }, lifetime.Token);
            await Task.Delay(900, lifetime.Token);
            if (at == epoch) await RefreshCards();
        }
        catch (Exception ex) { if (at == epoch) HandleDisconnect(ex); }
        finally { sceneBusy.Remove(id); }
    }
    private void UpdateDots()
    {
        if (dots.Count == 0) return;
        var active = lanes.Values.Where(l => l.Running).Select(l => l.Device.RoomId).ToHashSet();
        foreach (var (id, dot) in dots) dot.Opacity = active.Contains(id) ? 1 : 0;
    }
    private void Counters()
    {
        int active = tiles.Values.Count(t => t.Group == Section.Running);
        int cameras = tiles.Values.Count(t => t.Group == Section.Cameras && t.Device.Online);
        var total = room == "*" ? "" : $"共 {tiles.Count} 台  ·  ";
        if (summaryBlock != null) summaryBlock.Text = total + $"{active} 台设备在运行" + (cameras > 0 ? $"  ·  {cameras} 路摄像头在线" : "");
        UpdateDots();
    }

    private void Readings()
    {
        readingBadges.Children.Clear();
        var data = tiles.Values.Where(t => t.Device.Online && t.Device.Kind == "sensor" && t.Lane.Available).Select(t => t.Lane.Display).ToArray();
        void Badge(string icon, string name, string value, string kind)
        {
            var inner = Stack(8, true, ink.Icon(icon, ink.Accent(kind), 15), ink.Label(name, 12, ink.Sub), ink.Label(value, 18, ink.Text, 650));
            readingBadges.Children.Add(Box(inner, ink.Sheet, 12, new(14, 9, 14, 9)));
        }
        if (data.Select(d => d.Temperature).FirstOrDefault(x => x != null) is double temp) Badge("temperature", "室内", $"{temp:0.#}°", "light");
        if (data.Select(d => d.Humidity).FirstOrDefault(x => x != null) is double hum) Badge("humidity", "湿度", $"{hum:0.#}%", "climate");
    }

    private void ArrangeTiles()
    {
        // Moving a single device between groups must not detach every card.
        // Preserve focus, pointer capture and unsent previews on other rows.
        foreach (var label in sectionLabels) boardGrid.Children.Remove(label);
        sectionLabels.Clear();
        boardGrid.RowDefinitions.Clear();
        int row = 0;
        var large = new HashSet<string>();
        foreach (var group in tiles.Values.GroupBy(t => t.Group).OrderBy(g => g.Key))
        {
            var groupName = group.Key switch { Section.Running => "正在运行", Section.Idle => "已关闭 · 待机", Section.Cameras => "安防", Section.Offline => "离线", _ => "其他设备" };
            string count = group.Key == Section.Cameras ? $"{group.Count(t => t.Device.Online)} 路在线" : group.Count().ToString();
            var title = Stack(7, true, ink.Label(groupName, 17, ink.Text, 650), ink.Label(count, 15, ink.Sub));
            title.Margin = new(0, 29, 0, 14);
            boardGrid.RowDefinitions.Add(new() { Height = GridLength.Auto });
            sectionLabels.Add(title);
            Grid.SetColumnSpan(title, columns); Place(boardGrid, title, 0, row++);
            foreach (var t in group)
            {
                bool wasExpanded = t.Expanded, wasTall = t.Tall;
                t.Expanded = expanded.Contains(t.Device.Did);
                t.Tall = group.Key == Section.Running && (t.Device.Kind is "light" or "climate" or "curtain")
                    && t.Detailed && large.Add(t.Device.Kind);
                if (t.NeedsRefresh || wasExpanded != t.Expanded || wasTall != t.Tall) t.Update();
                lastShapes[t.Device.Did] = LayoutKey(t);
            }
            foreach (var category in group.GroupBy(t => t.Tall || t.Expanded).OrderByDescending(g => g.Key))
            {
                bool first = true;
                foreach (var cells in category.Chunk(columns))
                {
                    int padding = first && (category.Key || !group.Any(t => t.Tall || t.Expanded)) ? 0 : 14;
                    first = false;
                    double height = cells.Max(t => t.Height);
                    boardGrid.RowDefinitions.Add(new() { Height = new GridLength(height + padding) });
                    for (int column = 0; column < cells.Length; column++)
                    {
                        var tile = cells[column];
                        tile.Root.Margin = new(0, padding, 0, 0);
                        Grid.SetColumn(tile.Root, column);
                        Grid.SetRow(tile.Root, row);
                        // Parent can stay null until the next layout pass, even for a
                        // child just added after returning from settings.
                        if (!boardGrid.Children.Contains(tile.Root)) boardGrid.Children.Add(tile.Root);
                    }
                    row++;
                }
            }
        }
        Counters();
        Readings();
    }
    private static string LayoutKey(Tile t) => $"{t.Group}:{t.Detailed}:{t.Height}";
    private void Changed(string id, string? slider)
    {
        if (rendering || busy || lifetime.IsCancellationRequested) return;
        if (!tiles.TryGetValue(id, out var tile)) dotsChanged = true;
        else
        {
            if (slider != null && tile.UpdateSlider(slider)) return;
            tile.Update();
            layoutChanged |= lastShapes.GetValueOrDefault(id) != LayoutKey(tile);
            readingsChanged |= tile.Device.Kind == "sensor";
        }
        if (!batching) FinishChanges();
    }
    private void FinishChanges()
    {
        if (layoutChanged) ArrangeTiles();
        else
        {
            if (readingsChanged) Readings();
            if (dotsChanged) UpdateDots();
        }
        layoutChanged = readingsChanged = dotsChanged = false;
    }
}
