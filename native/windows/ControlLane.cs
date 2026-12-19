using System.Text.Json;
namespace Mijia.Native;

// One lane per logical device on the UI dispatcher. The Rust layer additionally
// serializes aliases of the same physical device. No timer ever resends a write.
internal delegate Task<Receipt> Exchange(Edit edit, string id, bool confirm, CancellationToken token);

internal sealed class ControlLane : IDisposable
{
    private sealed class Work(Edit edit, Work? power)
    {
        internal bool Verified;
        internal readonly string Id = Guid.NewGuid().ToString("N");
        internal readonly Edit Edit = edit;
        internal readonly Work? Power = power;
        internal readonly CancellationTokenSource Done = new();
    }

    private readonly Exchange transport;
    // A non-null id marks a single slider preview with no dependent changes.
    private readonly Action<string?> changed;
    private readonly Func<int, CancellationToken, Task> wait;
    private readonly List<Work> unsent = [];
    private readonly Dictionary<string, Work> active = [];
    private readonly Dictionary<string, Edit> confirmed = [];
    private readonly CancellationTokenSource life = new();
    private bool pumping;
    // Pointer samples stay local until release, without building a command.
    private readonly record struct Sample(string Key, JsonElement Target);
    private Sample? preview;
    private Card observed;
    private Card? view;
    internal Device Device { get; }
    internal bool Available { get; private set; }
    internal bool Pending => active.Count != 0 || preview != null;
    internal long Revision { get; private set; }
    internal Card Display => view ??= Project();
    internal bool Writable => !life.IsCancellationRequested && Device.Online && !Device.ReadOnly && Available && observed.Quick?.ModeAllowed != false;
    // Use the same state for the room dot, the running count, and the card.
    internal bool Running => Device.Online && Device.Kind != "camera" && Power == true;
    internal bool? Power
    {
        get
        {
            var card = Display;
            if (card.Quick?.Group is { } group)
            {
                if (group.Members.Any(m => m.Selected == true)) return true;
                return group.Members.Length == 0 || group.Members.Any(m => m.Selected == null) ? null : false;
            }
            if (card.Quick is { Kind: "curtain", Action: "pause" }) return true;
            if (card.Panel is { HeaderControl: { } key } panel && panel.Find(key) is { Kind: "toggle" } power)
                return power.Value.Bool() ?? card.Quick?.Selected;
            return card.Quick?.Selected;
        }
    }

    internal bool Previewing(string id) => preview?.Key == id;
    internal bool Projecting(string id) => Previewing(id) || active.ContainsKey(id);
    internal ControlLane(Device device, Exchange transport, Action<string?> changed, Func<int, CancellationToken, Task>? delay = null)
    {
        Device = device;
        observed = new(device.Did);
        this.transport = transport;
        this.changed = changed;
        wait = delay ?? Task.Delay;
    }

    // The request's start revision protects a newer user action or readback.
    // Only the explicit confirmation endpoint accepts or rejects an intention.
    internal bool Observe(Card card, long started)
    {
        if (life.IsCancellationRequested || card.Did != Device.Did || started != Revision || Pending) return false;
        if (card.Panel is { Revision: > 0 } next && observed.Panel is { } old && next.Revision < old.Revision) return false;
        bool unchanged = Available && confirmed.Count == 0 && EqualContent(observed, card);
        observed = card;
        if (unchanged) { view = null; return false; }
        confirmed.Clear();
        Available = true;
        Changed();
        return true;
    }

    // Observation timestamps can advance even when no visible values change.
    // Keep the newer baseline without repainting unaffected controls.
    private static bool EqualContent(Card a, Card b)
    {
        if (a.Caption != b.Caption || a.Temperature != b.Temperature || a.Humidity != b.Humidity || a.CurrentOpening != b.CurrentOpening) return false;
        if (a.Quick?.Group is { } g)
        {
            if (b.Quick?.Group is not { } other || other.Id != g.Id || !other.Members.SequenceEqual(g.Members) ||
               (a.Quick with { Group = null }) != (b.Quick with { Group = null })) return false;
        }
        else if (a.Quick != b.Quick) return false;
        if (a.Panel == null || b.Panel == null) return a.Panel == b.Panel;
        if (a.Panel.TemplateId != b.Panel.TemplateId || a.Panel.HeaderControl != b.Panel.HeaderControl) return false;
        if (a.Panel.Controls.Length != b.Panel.Controls.Length) return false;
        for (int i = 0; i < a.Panel.Controls.Length; i++)
        {
            var f = a.Panel.Controls[i]; var h = b.Panel.Controls[i];
            if (f.Id != h.Id || f.Kind != h.Kind || f.Label != h.Label || f.Range != h.Range ||
                f.Enabled != h.Enabled || f.ReadBlocked != h.ReadBlocked || f.CurtainOpening != h.CurtainOpening ||
                f.Appearance != h.Appearance || f.State != h.State || !f.Value.Same(h.Value)) return false;
            var left = f.Options ?? []; var right = h.Options ?? [];
            if (left.Length != right.Length || left.Where((o, j) => o.Label != right[j].Label || !o.Value.Same(right[j].Value)).Any()) return false;
        }
        return true;
    }

    internal void Unavailable()
    {
        if (life.IsCancellationRequested) return;
        Available = false;
        preview = null;
        foreach (var w in active.Values) w.Done.Cancel();
        active.Clear();
        unsent.Clear();
        Changed();
    }

    private void Changed(string? slider = null)
    {
        Revision++;
        view = null;
        changed(slider);
    }

    private Card Project()
    {
        var quick = observed.Quick;
        var template = observed.Panel;
        var controls = template?.Controls.ToArray();
        if (controls != null && template != null)
        {
            for (int i = 0; i < controls.Length; i++)
                if (controls[i].ReadBlocked || !Writable || controls[i].Kind == "reading")
                    controls[i] = controls[i] with { Enabled = false };
        }
        void Apply(string key, JsonElement target, bool power = false, bool action = false)
        {
            if (power && quick != null)
            {
                var group = quick.Group;
                if (group != null) group = group with { Members = group.Members.Select(m => m with { Selected = target.Bool() }).ToArray() };
                quick = quick with { Selected = target.Bool(), Group = group };
            }
            if (controls == null || template == null) return;
            var projection = template.Match(key, target);
            for (int i = 0; i < controls.Length; i++)
            {
                var c = controls[i];
                if (c.ReadBlocked || c.Kind == "reading") continue;
                if (c.Id == key && !action) c = c with { Value = target };
                if (projection != null)
                {
                    foreach (var patch in projection.Controls)
                    {
                        if (patch.Id != c.Id) continue;
                        c = c with { Enabled = patch.Enabled && Writable };
                        if (c.Kind == "action") c = c with { Label = patch.Label ?? c.Label, Value = patch.Value };
                        break;
                    }
                }
                controls[i] = c;
            }
        }
        void ApplyEdit(Edit edit) => Apply(edit.Key, edit.Target, edit.Power, edit.Action);
        foreach (var edit in confirmed.Values) ApplyEdit(edit);
        foreach (var work in active.Values) ApplyEdit(work.Edit);
        if (preview is { } sample) Apply(sample.Key, sample.Target);
        if (template != null) template = template with { Controls = controls! };
        return observed with { Quick = quick, Panel = template };
    }

    internal bool Curtain(string action) => Writable && action is "open" or "close" or "pause"
        && Display.Quick is { Kind: "curtain", Enabled: true } q && q.Action == action
        && Enqueue(new("$curtain", Wire.Value(action), new { kind = "curtain", action }, Action: true));
    internal bool Switch(bool on) => Writable && Enqueue(Edit.Switch(Display, on));
    internal bool Set(string key, JsonElement target, bool previewOnly = false)
    {
        if (!Writable || Display.Panel is not { } panel || panel.Find(key) is not { } field) return false;
        if (previewOnly)
        {
            if (field.Kind != "slider" || !field.Accepts(target)) return false;
            if (preview is { } old && old.Key == key && old.Target.Same(target)) return true;
            bool onlySlider = (preview == null || preview.Value.Key == key) && !panel.AffectsOthers(key);
            preview = new(key, target);
            Changed(onlySlider ? key : null);
            return true;
        }
        if (Edit.For(panel, field, target) is not { } edit) return false;
        if (preview?.Key == key) preview = null;
        return Enqueue(edit);
    }
    internal void CancelPreview()
    {
        if (preview == null) return;
        preview = null;
        Changed();
    }

    private bool Enqueue(Edit? edit)
    {
        if (edit == null || life.IsCancellationRequested) return false;
        if (active.TryGetValue(edit.Key, out var old))
        {
            if (old.Edit.Action || old.Edit.Target.Same(edit.Target)) { Changed(); return false; }
            // A queued "on" can still be required by a brightness change in
            // between two power gestures. Keep that prerequisite in sequence.
            if (!unsent.Any(w => w.Power == old))
            {
                unsent.Remove(old);
                old.Done.Cancel();
            }
            active.Remove(edit.Key);
            if (old.Edit.Power) CompleteChildren(old);
        }
        var prerequisite = edit.Power ? null : active.Values.LastOrDefault(w => w.Edit.Power);
        var work = new Work(edit, prerequisite);
        active.Add(edit.Key, work);
        unsent.Add(work);
        Changed();
        _ = Expire(work);
        if (!pumping) _ = Pump();
        return true;
    }

    private bool Current(Work work) => !life.IsCancellationRequested && !work.Done.IsCancellationRequested
        && active.GetValueOrDefault(work.Edit.Key) == work;

    private async Task Pump()
    {
        pumping = true;
        try
        {
            while (unsent.Count > 0 && !life.IsCancellationRequested)
            {
                var w = unsent[0];
                unsent.RemoveAt(0);
                if (w.Done.IsCancellationRequested) continue;
                try
                {
                    await transport(w.Edit, w.Id, false, life.Token);
                    if (Current(w)) _ = Confirm(w);
                    else w.Done.Cancel();
                }
                catch (Exception) { RollBack(w); }
            }
        }
        finally { pumping = false; }
    }

    private async Task Confirm(Work w)
    {
        try
        {
            for (int i = 0; Current(w); i++)
            {
                await wait(i == 0 ? 240 : i < 4 ? 640 : 1600, w.Done.Token);
                if (!Current(w)) return;
                var result = await transport(w.Edit, w.Id, true, w.Done.Token);
                if (!Current(w)) return;
                if (!result.Verified) continue;
                w.Verified = true;
                // A fast level read can arrive before its power prerequisite.
                // Keep it reversible until both confirmation reads succeed.
                if (w.Power == null || !Current(w.Power))
                {
                    Accept(w);
                    if (w.Edit.Power) CompleteChildren(w);
                    Changed();
                }
                return;
            }
        }
        catch (Exception) { if (Current(w)) RollBack(w); }
    }
    private void CompleteChildren(Work power)
    {
        foreach (var child in active.Values.Where(x => x.Power == power && x.Verified).ToArray())
            Accept(child);
    }
    private void Accept(Work w)
    {
        if (!w.Edit.Action) confirmed[w.Edit.Key] = w.Edit;
        active.Remove(w.Edit.Key);
        w.Done.Cancel();
    }
    private async Task Expire(Work w)
    {
        try
        {
            await wait(30_000, w.Done.Token);
            if (!w.Done.IsCancellationRequested) RollBack(w);
        }
        catch (OperationCanceledException) { }
    }

    private void RollBack(Work w)
    {
        if (life.IsCancellationRequested) return;
        bool dirty = false;
        foreach (var child in active.Values.Where(x => x.Power == w || x == w).ToArray())
        {
            active.Remove(child.Edit.Key);
            unsent.Remove(child);
            child.Done.Cancel();
            dirty = true;
        }
        w.Done.Cancel();
        if (w.Edit.Power && dirty) preview = null;
        if (dirty) Changed();
    }

    public void Dispose()
    {
        if (life.IsCancellationRequested) return;
        life.Cancel();
        foreach (var w in active.Values.Concat(unsent).ToArray()) w.Done.Cancel();
        unsent.Clear(); active.Clear(); confirmed.Clear(); preview = null;
        view = null;
    }
}
