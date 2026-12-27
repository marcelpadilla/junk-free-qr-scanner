# Makes a new version of the web app: writes version and checksums into web/ and copies it to the website folder.
# Usage:  powershell -ExecutionPolicy Bypass -File release.ps1
# The version is the date; a second one on the same day ends in .2, and so on.
# Afterwards commit and push the website. Every installed app then updates itself when it is closed.
$ErrorActionPreference = 'Stop'
$web = Join-Path $PSScriptRoot 'web'
$site = Join-Path $PSScriptRoot '..\marcelpadilla.github.io'
if (-not (Test-Path "$site\CNAME")) { throw "The website folder was not found: $site" }

function Edit-Text($name, $pattern, $new, $count) {
    $path = Join-Path $web $name
    $text = [IO.File]::ReadAllText($path)
    if ([regex]::Matches($text, $pattern).Count -ne $count) { throw "Not found in ${name}: $pattern" }
    [IO.File]::WriteAllText($path, [regex]::Replace($text, $pattern, $new)) # UTF-8 without a byte order mark
}

# git publishes text with plain line feeds, and the checksums must fit that
foreach ($file in Get-ChildItem $web -Recurse -Include *.html, *.js, *.css, *.svg, *.webmanifest) {
    $text = [IO.File]::ReadAllText($file.FullName)
    if ($text.Contains("`r")) { [IO.File]::WriteAllText($file.FullName, $text.Replace("`r`n", "`n")) }
}

$today = Get-Date -Format 'yyyy.M.d'
$last = [regex]::Match([IO.File]::ReadAllText("$web\sw.js"), "(?<=const VERSION = ')[\d.]+").Value
$version = if ($last -eq $today) { "$today.2" } elseif ($last.StartsWith("$today.")) { "$today.$([int]$last.Split('.')[3] + 1)" } else { $today }
Edit-Text 'index.html' '(?<=app\.(css|js)\?v=)[\d.]+' $version 2
Edit-Text 'sw.js' "(?<=const VERSION = ')[\d.]+" $version 1

$list = foreach ($file in Get-ChildItem $web -Recurse -File | Where-Object Name -ne 'sw.js') {
    $sum = if ($file.Extension -in '.js', '.css', '.svg', '.png') { 'sha256-' + [Convert]::ToBase64String([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($file.FullName))) }
    "  '$($file.FullName.Substring($web.Length + 1).Replace('\', '/') -replace '^index\.html$', './')': '$sum'"
}
Edit-Text 'sw.js' '(?s)(?<=const FILES = \{[^\n]*\n).*?(?=\n\};)' ($list -join ",`n") 1

# the app keeps a reader it already has: a changed one needs a new name
foreach ($reader in Get-ChildItem "$web\app\qr-reader-*.js") {
    $old = "$site\junk-free-qr-scanner\app\$($reader.Name)"
    if ((Test-Path $old) -and (Get-FileHash $old).Hash -ne (Get-FileHash $reader).Hash) { throw "$($reader.Name) changed: give it a new number" }
}

# thumbnails belongs to the card on the home page and exists only in the website folder: never touched
robocopy $web "$site\junk-free-qr-scanner" /MIR /XD thumbnails /NJH /NJS /NDL /NP
if ($LASTEXITCODE -ge 8) { throw 'Copying failed' }
"Version $version is in the website folder. Commit and push it to publish."
exit 0
