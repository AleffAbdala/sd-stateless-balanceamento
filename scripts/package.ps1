$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$delivery = Join-Path $projectRoot 'output\entrega-sd.zip'
$archiveItems = @(
    'src', 'public', 'tests', 'scripts', 'docs', 'results',
    '.github', 'README.md', 'package.json', 'package-lock.json',
    '.gitignore', '.gitattributes', 'output\pdf', 'output\figures'
)
$excludedFiles = @(
    'output/figures/arquitetura.svg', 'output/figures/latencia.svg',
    'output/figures/throughput.svg', 'results/check.txt', 'results/demo.txt'
)
$absoluteItems = $archiveItems | ForEach-Object { Join-Path $projectRoot $_ }
foreach ($item in $absoluteItems) {
    if (-not (Test-Path -LiteralPath $item)) { throw "Arquivo necessário ausente: $item" }
}
# Preserva caminhos relativos (inclusive output/pdf) e inclui arquivos de configuração.
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveStream = [System.IO.File]::Open($delivery, [System.IO.FileMode]::Create)
$archive = [System.IO.Compression.ZipArchive]::new($archiveStream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($item in $absoluteItems) {
        $files = if (Test-Path -LiteralPath $item -PathType Container) {
            Get-ChildItem -LiteralPath $item -File -Recurse -Force
        } else { Get-Item -LiteralPath $item -Force }
        foreach ($file in $files) {
            $relative = $file.FullName.Substring($projectRoot.Length + 1).Replace('\', '/')
            if ($relative -in $excludedFiles) { continue }
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $relative, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    }
} finally { $archive.Dispose(); $archiveStream.Dispose() }
Get-Item -LiteralPath $delivery | Select-Object FullName, Length
Get-FileHash -LiteralPath $delivery -Algorithm SHA256
