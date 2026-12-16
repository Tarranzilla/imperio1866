param([string]$Dir)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$as = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$v = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$v.Voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -match 'Daniel' } | Select-Object -First 1
$L = [IO.File]::ReadAllText("$Dir/list.json",[Text.Encoding]::UTF8) | ConvertFrom-Json
foreach ($q in $L) {
  $t = [Security.SecurityElement]::Escape($q.t)
  $x = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='pt-BR'><prosody rate='$($q.rate)' pitch='$($q.pitch)' volume='$($q.vol)'>$t</prosody></speak>"
  $k = $as.Invoke($null, @($v.SynthesizeSsmlToStreamAsync($x))); $k.Wait(); $s = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($k.Result)
  $f = [IO.File]::Create("$Dir/raw/$($q.id).wav"); $s.CopyTo($f); $f.Close(); $s.Dispose()
}
"feito $($L.Count)"
