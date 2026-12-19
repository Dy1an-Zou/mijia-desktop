using Mijia.Native;
using System.Text.Json;

static void Check(bool condition, string name)
{
    if (!condition) throw new Exception(name);
    Console.WriteLine("passed " + name);
}

var on = Wire.Value(true);
var off = Wire.Value(false);
Field power = new("p", "toggle", "电源", off, true);
Field level = new("b", "slider", "亮度", Wire.Value(50), false, Range: new(0, 100, 1, "%"));
Field tone = new("t", "slider", "色温", Wire.Value(3500), false, Range: new(2700, 6530, 100, "K"));
Projection gates = new("p", on, [new("b", true), new("t", true)]);
var sample = new Card("d", new("power", true, false), new("panel", "p", [power, level, tone], [gates]));
var device = new Device("d", "模拟灯", "light", "r", "示例房间", true, false);
var sends = new List<(Edit Edit, string Id, bool Confirm, TaskCompletionSource<Receipt> Reply)>();
var timers = new List<(int Ms, TaskCompletionSource Signal)>();
int changed = 0;
string? previewKey = null;
Task Delay(int ms, CancellationToken token)
{
    var t = new TaskCompletionSource();
    token.Register(() => t.TrySetCanceled());
    timers.Add((ms, t)); return t.Task;
}
Task<Receipt> Send(Edit edit, string id, bool confirm, CancellationToken token)
{
    var t = new TaskCompletionSource<Receipt>();
    sends.Add((edit, id, confirm, t));
    return t.Task;
}
void Timer(bool expire = false)
{
    var t = timers.First(t => !t.Signal.Task.IsCompleted && (t.Ms == 30_000) == expire);
    t.Signal.SetResult();
}
ControlLane Start(Card? card = null, Device? d = null)
{
    sends.Clear(); timers.Clear();
    var lane = new ControlLane(d ?? device, Send, key => { changed++; previewKey = key; }, Delay);
    lane.Observe(card ?? sample, 0);
    return lane;
}
double? Bright(ControlLane l) => l.Display.Panel!.Controls[1].Value.Number();
using (var lane = Start())
{
    var before = changed;
    var newer = sample with { Panel = sample.Panel! with { Revision = 1, ObservedAt = 200 } };
    Check(!lane.Observe(newer, lane.Revision) && changed == before, "unchanged readings do not repaint");
    Check(!lane.Set("b", Wire.Value(85)), "disabled dependent rejected");
    var start = lane.Revision;
    Check(lane.Switch(true) && lane.Display.Quick?.Selected == true && lane.Display.Panel!.Controls[1].Enabled, "instant power projection");
    Check(lane.Set("b", Wire.Value(70)) && Bright(lane) == 70 && sends.Count == 1, "dependent input before power acknowledgement");
    Check(lane.Set("b", Wire.Value(80)) && lane.Set("b", Wire.Value(91)), "coalesce unsent edits");
    Check(lane.Set("t", Wire.Value(4600)) && !lane.Set("t", Wire.Value(4651)), "enforce exact steps");
    sends[0].Reply.SetResult(new(false));
    Check(sends.Count == 2 && sends[1].Edit.Target.Number() == 91 && !sends[1].Confirm, "acknowledgement releases newest brightness only");
    sends[1].Reply.SetResult(new(false));
    Check(sends.Count == 3 && sends[2].Edit.Key == "t", "independent edit kept in order");
    Check(!lane.Observe(sample, start), "old refresh ignored");
    Timer();
    Check(sends.Count == 4 && sends[3].Confirm && sends[3].Id == sends[0].Id, "readback outside write queue");
    sends[3].Reply.SetException(new IOException());
    Check(!lane.Pending && lane.Display.Quick?.Selected == false && Bright(lane) == 50, "read error rolls back power and dependents together");
    sends[2].Reply.SetResult(new(false));
    Check(!lane.Pending && sends.Count == 4, "discard late dependent ack");
}
var running = sample with { Panel = sample.Panel! with { Controls = [power with { Value = on }, level with { Enabled = true }, tone with { Enabled = true }] }, Quick = new("power", true, true) };
using (var lane = Start(running))
{
    Check(lane.Set("b", Wire.Value(16), true) && Bright(lane) == 16 && sends.Count == 0, "synchronous preview with no transport");
    lane.CancelPreview();
    Check(Bright(lane) == 50 && sends.Count == 0, "cancel does not submit");
    lane.Set("b", Wire.Value(95));
    sends[0].Reply.SetResult(new(false));
    Timer();
    lane.Set("b", Wire.Value(15));
    sends[1].Reply.SetException(new TimeoutException());
    Check(Bright(lane) == 15 && sends.Count == 3, "older failure cannot overwrite reversal");
    sends[2].Reply.SetResult(new(false));
    Timer();
    sends[3].Reply.SetResult(new(false));
    Check(lane.Pending && Bright(lane) == 15, "older live reading is a mismatch");
    Timer(true);
    Check(!lane.Pending && Bright(lane) == 50 && sends.Count == 4, "30 second expiry without replay");
}
using (var lane = Start(running))
{
    lane.Set("b", Wire.Value(75));
    sends[0].Reply.SetResult(new(false));
    Timer();
    sends[1].Reply.SetResult(new(true));
    Check(!lane.Pending && Bright(lane) == 75, "explicit verification becomes confirmed display");
    lane.Set("b", Wire.Value(55));
    sends[2].Reply.SetException(new TimeoutException());
    Check(Bright(lane) == 75 && !lane.Pending && sends.Count == 3, "timeout rolls back to last confirmed reading without retry");
    lane.Set("b", Wire.Value(28)); lane.Dispose();
    int before = changed;
    sends[3].Reply.SetResult(new(false));
    Check(changed == before && !lane.Pending && !lane.Observe(sample, lane.Revision), "stale connection cannot repaint after disposal");
}
using (var lane = Start(running, device with { ReadOnly = true }))
    Check(!lane.Switch(false) && !lane.Set("b", Wire.Value(73)) && sends.Count == 0, "read-only device never submits");
using (var lane = Start(running, device with { Online = false }))
    Check(!lane.Switch(false) && sends.Count == 0, "offline device never submits");
using (var lane = Start(new Card("d", new("power", true, true, Group: new("g", [new("a", true), new("b", false)])))))
{
    Check(lane.Switch(false) && lane.Display.Quick!.Group!.Members.All(m => m.Selected == false), "relay projection uses exact supplied members");
    Check(sends[0].Edit.Key == "$group", "group uses delegated route");
}
using (var lane = Start(new Card("d", new("power", true, true, Group: new("g", [new("a", null)])))))
    Check(!lane.Switch(false) && sends.Count == 0, "unknown relay not writable");
var presets = tone.Presets()!;
Check(presets.Select(o => o.Value.Number()).SequenceEqual(new double?[] { 2700, 4600, 6500 }), "Kelvin presets snap to supported steps");
var action = new Field("a", "action", "操作", Wire.Value("start"), true);
using (var lane = Start(new Card("d", Panel: new("action", null, [action]))))
{
    Check(lane.Set("a", action.Value) && !lane.Set("a", action.Value) && sends.Count == 1, "no duplicate actions");
    sends[0].Reply.SetException(new IOException());
    Check(!lane.Pending && sends.Count == 1, "uncertain action not replayed");
}

using (var lane = Start())
{
    lane.Dispose();
    Check(!lane.Writable && !lane.Switch(true), "disposed lane has no controls");
}
using (var lane = Start(sample with { Quick = new("curtain", true, true, Action: "close"), Panel = null }))
{
    Check(!lane.Curtain("open") && sends.Count == 0, "unadvertised curtain direction rejected");
    Check(lane.Curtain("close") && !lane.Curtain("close") && sends.Count == 1, "curtain shortcut is one action");
}
using (var lane = Start(sample with { Quick = new("power", true, true, ModeAllowed: false) }))
    Check(!lane.Switch(true) && !lane.Set("p", on) && sends.Count == 0, "mode blocked on both paths");
using (var lane = Start(sample with { Panel = sample.Panel! with { Revision = 11 } }))
{
    var older = sample with { Panel = sample.Panel! with { Revision = 10, Controls = [power with { Value = on }] } };
    Check(!lane.Observe(older, lane.Revision) && lane.Display.Panel!.Controls[0].Value.Bool() == false, "old device revision ignored");
    var blocked = sample with { Panel = sample.Panel! with { Revision = 12, Controls = [power with { ReadBlocked = true }] } };
    Check(lane.Observe(blocked, lane.Revision) && !lane.Switch(true), "read block overrides enabled");
}
using (var lane = Start())
{
    Check(lane.Switch(true) && lane.Set("b", Wire.Value(83)), "set up out of order confirmation");
    sends[0].Reply.SetResult(new(false));
    sends[1].Reply.SetResult(new(false));
    Timer(); Timer();
    sends[3].Reply.SetResult(new(true));
    sends[2].Reply.SetException(new IOException());
    Check(Bright(lane) == 50 && !lane.Pending, "failed prerequisite clears dependent early confirmation");
}

using (var lane = Start(running))
{
    var start = lane.Revision;
    lane.Set("b", Wire.Value(62));
    sends[0].Reply.SetResult(new(false)); Timer(); sends[1].Reply.SetResult(new(true));
    Check(!lane.Pending && !lane.Observe(running, start) && Bright(lane) == 62,
        "old poll after final acknowledgement cannot overwrite the confirmed level");
}
using (var lane = Start())
{
    lane.Switch(true); lane.Set("b", Wire.Value(89));
    sends[0].Reply.SetResult(new(false)); sends[1].Reply.SetResult(new(false));
    Timer(); Timer(); sends[3].Reply.SetResult(new(true));
    Check(lane.Pending && Bright(lane) == 89, "earlier dependent success remains visible");
    sends[2].Reply.SetResult(new(true));
    Check(!lane.Pending && Bright(lane) == 89 && lane.Display.Quick?.Selected == true,
        "prerequisite success releases earlier dependent confirmation");
}

using (var lane = Start(running))
{
    lane.Set("b", Wire.Value(18), true);
    Check(previewKey == "b", "independent brightness updates only its own controls");
    lane.Set("t", Wire.Value(4600), true);
    Check(previewKey == null, "moving to a second slider resets the first preview");
    lane.CancelPreview();
    Check(previewKey == null, "cancellation repaints the full control state");
}
var paired = running with { Panel = running.Panel! with { Projections = [new("b", Wire.Value(10), [new("t", false)])] } };
using (var lane = Start(paired))
{
    lane.Set("b", Wire.Value(10), true);
    Check(previewKey == null && !lane.Display.Panel!.Controls[2].Enabled, "linked slider changes include dependent fields");
}

using (var lane = Start(running))
{
    var baseline = lane.Display;
    Check(lane.Set("b", Wire.Value(82), true), "start an independent drag");
    var previous = lane.Display;
    var before = lane.Revision;
    Check(lane.Set("b", Wire.Value(82), true) && lane.Revision == before,
        "identical pointer samples do not refresh a card");
    Check(!lane.Set("b", Wire.Value(82.5), true) && !lane.Set("b", Wire.Value(101), true) &&
        !lane.Set("p", off, true) && !lane.Set("missing", Wire.Value(70), true) &&
        lane.Revision == before && Bright(lane) == 82 && sends.Count == 0,
        "invalid input cannot replace a valid preview");
    Check(lane.Set("b", Wire.Value(29), true) && Bright(lane) == 29 &&
        previous.Panel!.Controls[1].Value.Number() == 82 && baseline.Panel!.Controls[1].Value.Number() == 50,
        "subsequent drag samples leave previously observed cards intact");
    Check(lane.Set("t", Wire.Value(4000), true) && Bright(lane) == 50 &&
        lane.Display.Panel!.Controls[2].Value.Number() == 4000 && sends.Count == 0,
        "changing sliders discards the earlier uncommitted value");
    lane.CancelPreview();
    Check(!lane.Pending && Bright(lane) == 50 && sends.Count == 0, "long drag can be cancelled without a write");
}
using (var lane = Start(paired))
{
    Check(lane.Set("b", Wire.Value(10), true) && !lane.Display.Panel!.Controls[2].Enabled &&
        lane.Set("b", Wire.Value(11), true) && lane.Display.Panel!.Controls[2].Enabled,
        "sliding away from a gated value restores the original controls");
}
using (var lane = Start(running, device with { ReadOnly = true }))
    Check(!lane.Set("b", Wire.Value(20), true) && !lane.Pending && sends.Count == 0,
        "a read-only card cannot start a drag");
using (var lane = Start(running))
{
    lane.Set("b", Wire.Value(36));
    lane.Set("b", Wire.Value(90), true);
    lane.CancelPreview();
    Check(Bright(lane) == 36 && sends.Count == 1 && sends[0].Edit.Target.Number() == 36,
        "cancelling a drag preserves the already submitted value");
}

using (var lane = Start(running with { Quick = new("power", true, false) }))
    Check(lane.Running, "room status agrees with the displayed power control");
using (var lane = Start(new("d", new("curtain", true, false, Action: "pause"))))
    Check(lane.Running, "a moving curtain contributes to room activity");
using (var lane = Start(new("d", new("power", true, null, Group: new("g", [new("a", false), new("b", null)])))))
    Check(lane.Power == null && !lane.Running, "partially unknown relay status stays unknown");
using (var lane = Start(running, device with { Online = false }))
    Check(!lane.Running, "offline controls cannot light up a room indicator");
using (var lane = Start(running, device with { Kind = "camera" }))
    Check(!lane.Running, "security cameras are counted separately from running devices");
