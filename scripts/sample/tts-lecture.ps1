# Generates a Korean lecture WAV and exact per-sentence timings from src/data/sample/weekNN.lecture.json
# using the Windows "Microsoft Heami" voice (System.Speech). Each sentence is synthesized separately and
# concatenated with fixed pauses, so the timings are measured from the audio itself.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/sample/tts-lecture.ps1 -Week 1
param([Parameter(Mandatory = $true)][int]$Week)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ww = '{0:D2}' -f $Week
$lecture = Get-Content -Raw -Encoding UTF8 (Join-Path $root "src\data\sample\week$ww.lecture.json") | ConvertFrom-Json
$wavPath = Join-Path $env:TEMP "afk-week$ww.wav"
$timingsPath = Join-Path $root "src\data\sample\week$ww.timings.json"

$rate = 22050
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = $synth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'ko-KR' } | Select-Object -First 1
if (-not $voice) { throw 'No ko-KR voice installed.' }
$synth.SelectVoice($voice.VoiceInfo.Name)
$synth.Rate = 2
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo($rate, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

function Get-Silence([int]$ms) { New-Object byte[] ([int]($rate * $ms / 1000) * 2) }

$pcm = New-Object System.IO.MemoryStream
$sentences = @()
foreach ($part in $lecture.script) {
  $i = 0
  foreach ($s in $part.sentences) {
    $ms = New-Object System.IO.MemoryStream
    $synth.SetOutputToAudioStream($ms, $fmt)
    $synth.Speak($s)
    $synth.SetOutputToNull()
    $bytes = $ms.ToArray()
    $start = $pcm.Length / ($rate * 2)
    $pcm.Write($bytes, 0, $bytes.Length)
    $end = $pcm.Length / ($rate * 2)
    $sentences += [ordered]@{ id = "s$($part.slide)-$i"; slide = [int]$part.slide; start = [math]::Round($start, 3); end = [math]::Round($end, 3); text = $s }
    $gap = Get-Silence 250
    $pcm.Write($gap, 0, $gap.Length)
    $i++
  }
  $gap = Get-Silence 400
  $pcm.Write($gap, 0, $gap.Length)
}

# Write a 16-bit mono PCM WAV.
$data = $pcm.ToArray()
$fs = [System.IO.File]::Create($wavPath)
$bw = New-Object System.IO.BinaryWriter($fs)
$bw.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $bw.Write([int](36 + $data.Length)); $bw.Write([Text.Encoding]::ASCII.GetBytes('WAVE'))
$bw.Write([Text.Encoding]::ASCII.GetBytes('fmt ')); $bw.Write([int]16); $bw.Write([int16]1); $bw.Write([int16]1)
$bw.Write([int]$rate); $bw.Write([int]($rate * 2)); $bw.Write([int16]2); $bw.Write([int16]16)
$bw.Write([Text.Encoding]::ASCII.GetBytes('data')); $bw.Write([int]$data.Length); $bw.Write($data)
$bw.Close()

$duration = [math]::Round($data.Length / ($rate * 2), 3)
$out = [ordered]@{ week = $Week; voice = $voice.VoiceInfo.Name; duration = $duration; sentences = $sentences }
[IO.File]::WriteAllText($timingsPath, ($out | ConvertTo-Json -Depth 5) + "`n", (New-Object Text.UTF8Encoding($false)))
Write-Host "wav: $wavPath ($duration s)"
Write-Host "timings: $timingsPath"
