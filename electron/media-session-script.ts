// PowerShell bridge to the Windows media controls, kept as a string so it works from inside the packaged app (asar).
export const MEDIA_SESSION_PS = String.raw`# Bridge to the Windows media controls (SMTC): Spotify, browsers, VertigOS itself. Reads one command per line on
# stdin ("<state|toggle|next|prev|pause> <app id or empty>") and answers one JSON line each. Long-lived, so commands cost no PowerShell start-up.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`+"`"+String.raw`1' } | Select-Object -First 1
function Wait-Op($op, [type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); [void]$t.Wait(5000); $t.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Wait-Op ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastKey = ''; $lastArt = $null

# The asked app, else whatever is playing (Spotify first), else what Windows calls current.
function Get-Session($app) {
  $all = @($mgr.GetSessions())
  $s = $all | Where-Object { $_.SourceAppUserModelId -eq $app } | Select-Object -First 1
  if (-not $s) { $s = $all | Where-Object { "$($_.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing' } | Sort-Object { $_.SourceAppUserModelId -notlike '*Spotify*' } | Select-Object -First 1 }
  if (-not $s) { $s = $mgr.GetCurrentSession() }
  $s
}

function Get-State($app) {
  $sources = @($mgr.GetSessions() | ForEach-Object { @{ app = $_.SourceAppUserModelId; status = "$($_.GetPlaybackInfo().PlaybackStatus)" } })
  $s = Get-Session $app
  if (-not $s) { return @{ running = $false; sources = $sources } }
  $p = Wait-Op ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $info = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
  $key = "$($p.Title)|$($p.Artist)|$($p.AlbumTitle)"
  $art = $null
  if ($key -ne $script:lastKey) {
    $script:lastKey = $key; $script:lastArt = $null
    if ($p.Thumbnail) {
      try {
        $stream = Wait-Op ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        # WinRT objects come back untyped in PowerShell 5.1: reach their interfaces through reflection.
        $ras = [Windows.Storage.Streams.IRandomAccessStream]
        $size = $ras.GetProperty('Size').GetValue($stream)
        if ($size -gt 0 -and $size -lt 1MB) {
          $reader = [Windows.Storage.Streams.DataReader]::new($ras.GetMethod('GetInputStreamAt').Invoke($stream, @([uint64]0)))
          $null = Wait-Op ($reader.LoadAsync([uint32]$size)) ([uint32])
          $bytes = New-Object byte[] ([int]$size); $reader.ReadBytes($bytes)
          $type = [Windows.Storage.Streams.IContentTypeProvider].GetProperty('ContentType').GetValue($stream)
          $script:lastArt = 'data:' + $type + ';base64,' + [Convert]::ToBase64String($bytes)
        }
      } catch { }
    }
    $art = $script:lastArt
  }
  @{
    running = $true; app = $s.SourceAppUserModelId; sources = $sources; key = $key; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; art = $art
    status = "$($info.PlaybackStatus)"
    canNext = $info.Controls.IsNextEnabled; canPrev = $info.Controls.IsPreviousEnabled; canToggle = $info.Controls.IsPlayPauseToggleEnabled
    position = $tl.Position.TotalSeconds; duration = $tl.EndTime.TotalSeconds; at = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
  }
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $cmd, $app = $line.Trim() -split ' ', 2
    if ($cmd -eq 'state') { $out = Get-State $app }
    elseif ($cmd -eq 'resend') { $script:lastKey = ''; $out = Get-State $app }
    elseif ($cmd -in 'toggle', 'next', 'prev', 'pause') {
      $s = Get-Session $app
      if (-not $s) { $out = @{ running = $false } } else {
        $op = switch ($cmd) { 'toggle' { $s.TryTogglePlayPauseAsync() } 'next' { $s.TrySkipNextAsync() } 'prev' { $s.TrySkipPreviousAsync() } 'pause' { $s.TryPauseAsync() } }
        $out = @{ ok = [bool](Wait-Op $op ([bool])) }
      }
    } else { $out = @{ error = 'unknown' } }
  } catch { $out = @{ error = $_.Exception.Message } }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}
`
