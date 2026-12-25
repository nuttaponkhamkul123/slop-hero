$ErrorActionPreference = 'Stop'
$skillTools = "$env:USERPROFILE\.agents\skills\nb3-pixel-character-craft\tools"

foreach ($cls in @('warrior', 'mage', 'rogue')) {
  $rawDir = "pixel_chars\$cls\raw"
  $stripDir = "pixel_chars\$cls\strips"
  $outDir = "pixel_chars\$cls\out"
  New-Item -ItemType Directory -Force $stripDir, $outDir | Out-Null

  $dirs = @('S', 'SE', 'E', 'NE', 'N')
  $allPresent = $true
  foreach ($d in $dirs) {
    $rawFile = Join-Path $rawDir "${cls}_walk_${d}_2x4.jpg"
    $stripFile = Join-Path $stripDir "${cls}_${d}.png"
    if (!(Test-Path $rawFile)) {
      $rawPng = Join-Path $rawDir "${cls}_walk_${d}_2x4.png"
      if (Test-Path $rawPng) { $rawFile = $rawPng }
    }
    if (Test-Path $rawFile) {
      Write-Host "Extracting $cls $d from $rawFile..."
      uv run --with pillow --with numpy python "$skillTools\extract_nb3_strip.py" --input $rawFile --archetype studio_64 --output $stripFile
    } else {
      Write-Warning "Missing raw sheet: $rawFile"
      $allPresent = $false
    }
  }

  if ($allPresent) {
    Write-Host "Assembling $cls 8-dir walk sheet..."
    uv run --with pillow --with numpy python "$skillTools\assemble_sheet.py" `
      --perspective iso8 `
      --archetype studio_64 `
      --input-dir $stripDir `
      --prefix $cls `
      --output (Join-Path $outDir "${cls}_walk_iso8.png") `
      --emit-meta
  } else {
    Write-Warning "Skipping assembly for $cls (incomplete directions)."
  }
}
