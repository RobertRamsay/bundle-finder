# Bundle Finder for itch.io: downloads itch.io's bundle and sale lists and each
# bundle's own page, and writes data.js for index.html to read.
# Pages are cached in .\cache for $MaxAgeHours so a refresh is quick and
# light on itch.io. Run through "Update bundles.cmd".
param(
    [int]$MaxAgeHours = 20,
    [int]$DelayMs = 400,
    [switch]$NoSales
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$cache = Join-Path $here 'cache'
if (-not (Test-Path $cache)) { New-Item -ItemType Directory $cache | Out-Null }

$lists = [ordered]@{
    'bundles'   = 'https://itch.io/bundles'
    'coop'      = 'https://itch.io/bundles/co-op'
    'with-goal' = 'https://itch.io/bundles/with-goal'
}
if (-not $NoSales) { $lists['sales'] = 'https://itch.io/sales' }

function Get-Page([string]$url) {
    $wc = New-Object Net.WebClient
    $wc.Encoding = [Text.Encoding]::UTF8
    $wc.Headers.Add('User-Agent', 'BundleFinder/1.0 (personal bundle browser)')
    try {
        for ($try = 1; ; $try++) {
            try { return $wc.DownloadString($url) }
            catch {
                # itch.io answers 429 when asked too fast: wait and try again.
                if ($try -lt 5 -and $_.Exception.Message -match '429') { Start-Sleep -Seconds (10 * $try) }
                else { throw }
            }
        }
    } finally { $wc.Dispose() }
}

# Keep the part of a page the browser needs: no head, scripts, svg or style.
function Compress-Page([string]$html, [string]$startMarker) {
    $mm = [regex]::Match($html, $startMarker)
    $s = if ($mm.Success) { $mm.Index } else { -1 }
    if ($s -lt 0) { $s = [Math]::Max(0, $html.IndexOf('<body')) }
    $e = $html.IndexOf('<div class="footer', $s)
    if ($e -lt 0) { $e = $html.Length }
    $body = $html.Substring($s, $e - $s)
    $body = [regex]::Replace($body, '(?s)<script.*?</script>|<svg.*?</svg>|<style.*?</style>', '')
    return $body
}

function Get-Init([string]$html) {
    $m = [regex]::Match($html, "init_(?:Sale|Bundle)\('[^']*', (\{.*?\})\);")
    if ($m.Success) { return $m.Groups[1].Value } else { return 'null' }
}

function Get-Cached([string]$key, [string]$url, [string]$marker) {
    $file = Join-Path $cache ($key + '.html')
    $initFile = Join-Path $cache ($key + '.json')
    if ((Test-Path $file) -and ((Get-Date) - (Get-Item $file).LastWriteTime).TotalHours -lt $MaxAgeHours) {
        return @{ html = [IO.File]::ReadAllText($file); init = [IO.File]::ReadAllText($initFile); cached = $true }
    }
    Start-Sleep -Milliseconds $DelayMs
    $raw = Get-Page $url
    $html = Compress-Page $raw $marker
    $init = Get-Init $raw
    [IO.File]::WriteAllText($file, $html, (New-Object Text.UTF8Encoding $false))
    [IO.File]::WriteAllText($initFile, $init, (New-Object Text.UTF8Encoding $false))
    return @{ html = $html; init = $init; cached = $false }
}

function ConvertTo-JsString([string]$s) {
    $sb = New-Object Text.StringBuilder ($s.Length + 16)
    [void]$sb.Append('"')
    foreach ($c in $s.ToCharArray()) {
        switch ($c) {
            '"' { [void]$sb.Append('\"') }
            '\' { [void]$sb.Append('\\') }
            "`n" { [void]$sb.Append('\n') }
            "`r" { }
            "`t" { [void]$sb.Append(' ') }
            default {
                $n = [int]$c
                if ($n -lt 32 -or $n -eq 0x2028 -or $n -eq 0x2029) { [void]$sb.Append(('\u{0:x4}' -f $n)) }
                else { [void]$sb.Append($c) }
            }
        }
    }
    [void]$sb.Append('"')
    return $sb.ToString()
}

$out = New-Object Text.StringBuilder
[void]$out.Append("window.ITCH_DATA = {`n  fetched: " + (ConvertTo-JsString ((Get-Date).ToUniversalTime().ToString('o'))) + ",`n  lists: {`n")

$detailUrls = [ordered]@{}
foreach ($name in $lists.Keys) {
    Write-Host "List: $($lists[$name])"
    $raw = Get-Page $lists[$name]
    Start-Sleep -Milliseconds $DelayMs
    $html = Compress-Page $raw '<div class="browse_sales_page'
    [void]$out.Append('    ' + (ConvertTo-JsString $name) + ': ' + (ConvertTo-JsString $html) + ",`n")
    foreach ($m in [regex]::Matches($html, 'class="sale_title"><a href="(/[bs]/\d+/[^"]*)"')) {
        $detailUrls[$m.Groups[1].Value] = $true
    }
}
[void]$out.Append("  },`n  extra: [")

# Bundles the user lists in extra-bundles.txt (ones itch's lists leave out).
$extraFile = Join-Path $here 'extra-bundles.txt'
$extras = @()
if (Test-Path $extraFile) {
    foreach ($line in [IO.File]::ReadAllLines($extraFile)) {
        if ($line.TrimStart().StartsWith('#')) { continue }
        $m = [regex]::Match($line, 'itch\.io(/[bs]/\d+/[A-Za-z0-9_-]*)')
        if ($m.Success) {
            $p = $m.Groups[1].Value
            $extras += $p
            $detailUrls[$p] = $true
        }
    }
}
[void]$out.Append((($extras | ForEach-Object { ConvertTo-JsString $_ }) -join ', '))
[void]$out.Append("],`n  details: {`n")

$total = $detailUrls.Count
$i = 0
$fetched = 0
foreach ($path in $detailUrls.Keys) {
    $i++
    $key = ($path -replace '^/([bs])/(\d+)/.*$', '$1$2')
    try {
        $d = Get-Cached $key ('https://itch.io' + $path) '<div class="[a-z_]+_page promotion_page'
        if (-not $d.cached) { $fetched++ }
        Write-Progress -Activity 'Bundle pages' -Status "$i of $total  $path" -PercentComplete ([int](100 * $i / $total))
        [void]$out.Append('    ' + (ConvertTo-JsString $path) + ': { init: ' + $d.init + ', html: ' + (ConvertTo-JsString $d.html) + " },`n")
    } catch {
        Write-Warning "Skipped $path : $($_.Exception.Message)"
    }
}
[void]$out.Append("  }`n};`n")
Write-Progress -Activity 'Bundle pages' -Completed

[IO.File]::WriteAllText((Join-Path $here 'data.js'), $out.ToString(), (New-Object Text.UTF8Encoding $false))
Write-Host "Done: $total bundle pages ($fetched downloaded, $($total - $fetched) from cache)."
