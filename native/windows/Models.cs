using System.Text.Json;
namespace Mijia.Native;

internal sealed record HomeInfo(string Id, string Name, Room[] Rooms);
internal sealed record Room(string Id, string Name);
internal sealed record Scene(string Id, string Name, string[] RoomIds, bool Common);
internal sealed record Layout(string[] SceneIds, string[] HiddenSceneIds);
internal sealed record Hello(string Session, bool Demo, bool LoggedIn, string Region, string Mcp, Board? Active);
internal sealed record Login(string AttemptId, string QrDataUrl, long ExpiresAt);
internal sealed record Poll(string Status);
internal sealed record Board(string HomeId, string Context, Device[] Devices, Dictionary<string, string[]> RoomOrders, Dictionary<string, Layout> Shortcuts);
internal sealed record Device(string Did, string Name, string Kind, string RoomId, string RoomName, bool Online, bool ReadOnly, bool HomeHidden = false);
internal sealed record Relay(string Id, bool? Selected);
internal sealed record SwitchGroup(string Id, Relay[] Members);
internal sealed record Shortcut(string Kind, bool Enabled, bool? Selected, bool? ModeAllowed = null, SwitchGroup? Group = null, string? Action = null);
internal sealed record Option(string Label, JsonElement Value);
internal sealed record Limits(double Min, double Max, double Step, string Unit)
{
    public bool Valid => double.IsFinite(Min) && double.IsFinite(Max) && double.IsFinite(Step)
        && Step > 0 && Max > Min && (Max - Min) / Step <= 1_000_000;
    public double Snap(double n) => Min + Math.Clamp(Math.Round((n - Min) / Step, MidpointRounding.AwayFromZero), 0, Math.Floor((Max - Min) / Step + 1e-8)) * Step;
    public bool Accepts(double n) => Valid && double.IsFinite(n) && n >= Min && n <= Max
        && Math.Abs(Snap(n) - n) <= Step * 1e-6;
}
internal sealed record Patch(string Id, bool Enabled, JsonElement Value = default, string? Label = null);
internal sealed record Projection(string ControlId, JsonElement Value, Patch[] Controls);
internal sealed record Field(string Id, string Kind, string Label, JsonElement Value, bool Enabled,
    bool ReadBlocked = false, Limits? Range = null, Option[]? Options = null,
    string? Appearance = null, string? State = null, string? CurtainOpening = null)
{
    public bool Accepts(JsonElement target) => Enabled && !ReadBlocked && Kind switch
    {
        "toggle" => Value.Bool() != null && target.Bool() != null,
        "slider" or "stepper" => Value.Number() != null && target.Number() is double n && Range?.Accepts(n) == true,
        "choices" => Options?.Any(x => x.Value.Same(target)) == true,
        "action" => target.ValueKind == JsonValueKind.String && target.Same(Value),
        _ => false
    };
    public Option[]? Presets()
    {
        if (Kind != "slider" || Label != "色温" || Range is not { Valid: true, Unit: "K", Min: >= 1000, Max: <= 20000 } r) return null;
        var steps = Math.Floor((r.Max - r.Min) / r.Step);
        if (steps < 2 || r.Min % 1 != 0 || r.Max % 1 != 0 || r.Step % 1 != 0) return null;
        return [new("暖光", Wire.Value((int)r.Min)), new("自然", Wire.Value((int)(r.Min + Math.Ceiling(steps / 2)*r.Step))),
            new("冷白", Wire.Value((int)(r.Min + steps*r.Step)))];
    }
}
internal sealed record Template(string TemplateId, string? HeaderControl, Field[] Controls, Projection[]? Projections = null, long ObservedAt = 0, ulong Revision = 0)
{
    internal Field? Find(string id)
    {
        foreach (var field in Controls)
            if (field.Id == id) return field;
        return null;
    }

    internal Projection? Match(string id, JsonElement value)
    {
        if (Projections != null)
            foreach (var change in Projections)
                if (change.ControlId == id && change.Value.Same(value)) return change;
        return null;
    }

    internal bool AffectsOthers(string id)
    {
        if (Projections != null)
            foreach (var change in Projections)
                if (change.ControlId == id) return true;
        return false;
    }
}
internal sealed record Card(string Did, Shortcut? Quick = null, Template? Panel = null, string? Caption = null, double? Temperature = null, double? Humidity = null, double? CurrentOpening = null);
internal sealed record Receipt(bool Verified);

internal static class Wire
{
    internal static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web) { MaxDepth = 48 };
    internal static JsonElement Value<T>(T value) => JsonSerializer.SerializeToElement(value, Options);
    internal static double? Number(this JsonElement v) => v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var n) && double.IsFinite(n) ? n : null;
    internal static bool? Bool(this JsonElement v) => v.ValueKind switch { JsonValueKind.True => true, JsonValueKind.False => false, _ => null };
    internal static bool Same(this JsonElement a, JsonElement b) =>
        a.ValueKind != JsonValueKind.Undefined && b.ValueKind != JsonValueKind.Undefined && JsonElement.DeepEquals(a, b);
}

internal sealed record Edit(string Key, JsonElement Target, object Command, bool Power = false, bool Action = false)
{
    internal static bool CanSwitch(Card card)
    {
        if (card.Quick is { ModeAllowed: false }) return false;
        if (card.Quick is { Group: { } group } q)
            return q.Enabled && group.Members.Length > 0 && group.Members.All(m => m.Selected.HasValue);
        if (card.Panel is { HeaderControl: not null } p && p.Controls.FirstOrDefault(c => c.Id == p.HeaderControl && c.Kind == "toggle") is { } header)
            return header.Enabled && !header.ReadBlocked && header.Value.Bool().HasValue;
        return card.Quick is { Kind: "power", Enabled: true, Selected: not null };
    }
    internal static Edit? Switch(Card card, bool on)
    {
        if (!CanSwitch(card)) return null;
        if (card.Quick is { Group: { } g })
        {
            return new("$group", Wire.Value(on), new { kind = "group", groupId = g.Id, on }, true);
        }
        if (card.Panel is { } t && t.HeaderControl != null && t.Controls.FirstOrDefault(c => c.Id == t.HeaderControl && c.Kind == "toggle") is { } header)
            return For(t, header, Wire.Value(on));
        return new("$power", Wire.Value(on), new { kind = "power", on }, true);
    }
    internal static Edit? For(Template template, Field field, JsonElement value)
    {
        if (!field.Accepts(value)) return null;
        return new(field.Id, value, new { kind = "template", templateId = template.TemplateId, controlId = field.Id, value },
            template.HeaderControl == field.Id && field.Kind == "toggle", field.Kind == "action");
    }
}
