# Reads and sets the Windows recording level (in dB) of the default input, which is what BUTT streams from.
# COM methods are declared void, so .NET turns a failed HRESULT into an exception. Used by the helper for auto level. Line protocol on stdin/stdout: "get" or "set <dB>" -> one JSON line back.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  void RegisterControlChangeNotify(IntPtr p); void UnregisterControlChangeNotify(IntPtr p);
  void GetChannelCount(out uint c);
  void SetMasterVolumeLevel(float db, ref Guid ctx); void SetMasterVolumeLevelScalar(float v, ref Guid ctx);
  void GetMasterVolumeLevel(out float db); void GetMasterVolumeLevelScalar(out float v);
  void SetChannelVolumeLevel(uint ch, float db, ref Guid ctx); void SetChannelVolumeLevelScalar(uint ch, float v, ref Guid ctx);
  void GetChannelVolumeLevel(uint ch, out float db); void GetChannelVolumeLevelScalar(uint ch, out float v);
  void SetMute(bool m, ref Guid ctx); void GetMute(out bool m);
  void GetVolumeStepInfo(out uint step, out uint count); void VolumeStepUp(ref Guid ctx); void VolumeStepDown(ref Guid ctx);
  void QueryHardwareSupport(out uint mask); void GetVolumeRange(out float min, out float max, out float inc);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  void Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  void EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
  void GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMDeviceEnumeratorCom {}
public static class MicVolume {
  static IAudioEndpointVolume Vol() {
    var en = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
    IMMDevice dev; en.GetDefaultAudioEndpoint(1, 0, out dev); // capture, console
    Guid iid = typeof(IAudioEndpointVolume).GUID; object o;
    dev.Activate(ref iid, 23, IntPtr.Zero, out o); // CLSCTX_ALL
    return (IAudioEndpointVolume)o;
  }
  public static string Get() {
    var v = Vol(); float db, min, max, inc;
    v.GetMasterVolumeLevel(out db); v.GetVolumeRange(out min, out max, out inc);
    return String.Format(System.Globalization.CultureInfo.InvariantCulture, "{{\"ok\":true,\"db\":{0},\"min\":{1},\"max\":{2}}}", db, min, max);
  }
  public static string Set(float want) {
    var v = Vol(); float min, max, inc; Guid ctx = Guid.Empty;
    v.GetVolumeRange(out min, out max, out inc);
    v.SetMasterVolumeLevel(Math.Max(min, Math.Min(max, want)), ref ctx);
    return Get();
  }
}
"@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $p = $line.Trim().Split(' ')
    if ($p[0] -eq 'get') { [Console]::Out.WriteLine([MicVolume]::Get()) }
    elseif ($p[0] -eq 'set') { [Console]::Out.WriteLine([MicVolume]::Set([float]::Parse($p[1], [System.Globalization.CultureInfo]::InvariantCulture))) }
    else { [Console]::Out.WriteLine('{"ok":false,"error":"bad command"}') }
  } catch { [Console]::Out.WriteLine((@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress)) }
  [Console]::Out.Flush()
}
