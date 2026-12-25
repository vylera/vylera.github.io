// The desktop's addresses (the app's Services/DeskApi.cs), answered in the browser from the same simulated machine.
using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace VeyraLabs.Demo;

internal sealed record DeskRan(string Output, string Error, int Code);
internal sealed record DeskSaved(string? Error);

[JsonSerializable(typeof(DeskMachine))]
[JsonSerializable(typeof(DeskFile[]))]
[JsonSerializable(typeof(DeskText))]
[JsonSerializable(typeof(DeskRan))]
[JsonSerializable(typeof(DeskSaved))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
internal sealed partial class DeskJson : JsonSerializerContext;

public static partial class Demo
{
    private static SimCommands Commands => new(_lab!.Machine) { Interactive = false };
    private static string Who(bool admin) => admin ? "root" : SimMachine.Learner;

    [JSExport]
    public static string DeskState() => JsonSerializer.Serialize(Commands.Desk(), DeskJson.Default.DeskMachine);

    [JSExport]
    public static string DeskFiles(bool admin) => JsonSerializer.Serialize(Commands.DeskFiles(Who(admin)), DeskJson.Default.DeskFileArray);

    [JSExport]
    public static string DeskRead(string path, bool admin) => JsonSerializer.Serialize(Commands.DeskRead(path, Who(admin)), DeskJson.Default.DeskText);

    [JSExport]
    public static string DeskWrite(string path, string text, bool admin)
    {
        var commands = Commands;
        return JsonSerializer.Serialize(new DeskSaved(commands.Write(commands.Full(path), text, Who(admin))), DeskJson.Default.DeskSaved);
    }

    [JSExport]
    public static string DeskRun(string command)
    {
        var result = Commands.Run(command);
        return JsonSerializer.Serialize(new DeskRan(result.Output, result.Error, result.Code), DeskJson.Default.DeskRan);
    }
}
