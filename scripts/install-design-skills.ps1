#Requires -Version 5.1
<#
.SYNOPSIS
  Reinstall the VPSKnow design skill pack into .agents/skills/

.DESCRIPTION
  Installs the 10 design skill sources used by this repo (Hallmark, UI/UX Pro Max,
  Taste, Scroll World, Jakub's Skills, Frontend Slides, Diagram Design, Archify,
  AI Website Cloner, Google Stitch Skills).

  Prefer a shallow local clone + `npx skills add <path>` because some repos time
  out under the default skills.sh clone window on slow networks.
#>

$ErrorActionPreference = "Stop"
$env:SKILLS_CLONE_TIMEOUT_MS = "900000"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Cache = Join-Path $env:TEMP "vpsknow-design-skills"
New-Item -ItemType Directory -Force -Path $Cache | Out-Null

$Packages = @(
  @{ Name = "hallmark"; Url = "https://github.com/nutlope/hallmark.git"; Skill = "*" },
  @{ Name = "ui-ux-pro-max-skill"; Url = "https://github.com/nextlevelbuilder/ui-ux-pro-max-skill.git"; Skill = "*" },
  @{ Name = "taste-skill"; Url = "https://github.com/Leonxlnx/taste-skill.git"; Skill = "design-taste-frontend" },
  @{ Name = "scroll-world"; Url = "https://github.com/oso95/scroll-world.git"; Skill = "*" },
  @{ Name = "jakub-skills"; Url = "https://github.com/jakubkrehel/skills.git"; Skill = "*" },
  @{ Name = "frontend-slides"; Url = "https://github.com/zarazhangrui/frontend-slides.git"; Skill = "*" },
  @{ Name = "diagram-design"; Url = "https://github.com/cathrynlavery/diagram-design.git"; Skill = "*" },
  @{ Name = "archify"; Url = "https://github.com/tt-a1i/archify.git"; Skill = "*" },
  @{ Name = "ai-website-cloner-template"; Url = "https://github.com/JCodesMore/ai-website-cloner-template.git"; Skill = "*" },
  @{ Name = "stitch-skills"; Url = "https://github.com/google-labs-code/stitch-skills.git"; Skill = "*" }
)

function Ensure-Clone([string]$Name, [string]$Url) {
  $dest = Join-Path $Cache $Name
  if (Test-Path (Join-Path $dest ".git")) {
    Write-Host "UPDATE $Name"
    Push-Location $dest
    git pull --ff-only 2>$null | Out-Null
    Pop-Location
    return $dest
  }
  if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
  Write-Host "CLONE  $Name"
  git clone --depth 1 $Url $dest
  if ($LASTEXITCODE -ne 0) { throw "Failed to clone $Url" }
  return $dest
}

foreach ($pkg in $Packages) {
  $path = Ensure-Clone -Name $pkg.Name -Url $pkg.Url
  Write-Host "INSTALL $($pkg.Name)"
  npx skills add $path --skill $pkg.Skill -a cursor -y --copy
  if ($LASTEXITCODE -ne 0) { throw "Failed to install $($pkg.Name)" }
}

# Avoid colliding with the global tech-design /design skill.
$designPath = Join-Path $Root ".agents/skills/design"
$toolkitPath = Join-Path $Root ".agents/skills/design-toolkit"
if (Test-Path $designPath) {
  if (Test-Path $toolkitPath) {
    Remove-Item -Recurse -Force $toolkitPath
  }
  Rename-Item $designPath "design-toolkit"
  $skillMd = Join-Path $toolkitPath "SKILL.md"
  if (Test-Path $skillMd) {
    (Get-Content $skillMd -Raw) -replace '(?m)^name:\s*design\s*$', 'name: design-toolkit' |
      Set-Content $skillMd -NoNewline
  }
  Write-Host "RENAME design -> design-toolkit"
}

$count = (Get-ChildItem (Join-Path $Root ".agents/skills") -Directory).Count
Write-Host ""
Write-Host "Done. Installed skill folders: $count"
Write-Host "Router: .cursor/rules/design-skills-router.mdc"
Write-Host "Stitch MCP still needs STITCH_API_KEY in ~/.cursor/mcp.json if you use stitch-* skills."
