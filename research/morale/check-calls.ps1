# Silent comparison with the local Windows observer. Only the pure label
# list, recognizer and timing method are included. All input is synthetic.
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$path = Join-Path $root 'Sound\Brothers\CompanyWatch.cs'
$sourceFile = Get-Item -LiteralPath $path
if ($sourceFile.Length -gt 100000 -or ($sourceFile.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Unexpected observer source.'
}
$bytes = [IO.File]::ReadAllBytes($path)
$sha = [Security.Cryptography.SHA256]::Create()
try { $hash = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '') }
finally { $sha.Dispose() }
if ($hash -ne '6B86358004A76FD419E0DD8551078F0630370E2B407EEA0363E4E90F6A96606B') {
    throw 'Review the changed observer source before comparing timing.'
}
$source = [Text.Encoding]::UTF8.GetString($bytes)
$labels = [regex]::Match($source, 'static readonly string\[\] Labels=[^;]+;').Value
$start = $source.IndexOf('static int Detect(')
$stop = $source.IndexOf('static async Task<int> Read(')
if (-not $labels -or $start -lt 0 -or $stop -le $start) { throw 'Source layout changed.' }
$methods = $labels + [Environment]::NewLine + $source.Substring($start, $stop - $start)
if (-not $methods.Contains('class Gate') -or $methods -match 'extern|DllImport|user32|SoundPlayer|CopyFromScreen|File\.|Process\.|Cursor\.|System\.Net|Main\(|Bitmap|async') {
    throw 'Unexpected method in timing test.'
}
$fixture = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'CallStudy.cs')).Replace('/* PURE METHODS */', $methods)
$window = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'CallWindow.cs'))
$guard = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'LabelGuard.cs'))
$compiler = New-Object Microsoft.CSharp.CSharpCodeProvider
$options = New-Object System.CodeDom.Compiler.CompilerParameters
$options.GenerateInMemory = $true
$options.CompilerOptions = '/platform:x64'
[void]$options.ReferencedAssemblies.Add('System.dll')
[void]$options.ReferencedAssemblies.Add('System.Core.dll')
try { $build = $compiler.CompileAssemblyFromSource($options, [string[]]@($fixture, $window, $guard)) }
finally { $compiler.Dispose() }
if ($build.Errors.HasErrors) { throw (($build.Errors | ForEach-Object { $_.ToString() }) -join [Environment]::NewLine) }
$type = $build.CompiledAssembly.GetType('CallStudy', $true)
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
$data = [Console]::In.ReadToEnd()
[Console]::Out.Write($type::Run($data))
