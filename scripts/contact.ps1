param([string]$Run = 'looks')
Add-Type -AssemblyName System.Drawing
$names = 'deep-interstellar galactic-frontier stellar-nursery cold-void supernova-remnant galactic-core cinematic-expanse alien-sector'.Split(' ')
$sheet = [Drawing.Bitmap]::new(1200, 8*156)
$g = [Drawing.Graphics]::FromImage($sheet)
$g.Clear([Drawing.Color]::FromArgb(17,20,26))
$font = [Drawing.Font]::new('Segoe UI',9)
$row=0
foreach ($name in $names) {
  $y=$row*156
  $g.DrawString($name,$font,[Drawing.Brushes]::White,0,$y)
  $x=0
  foreach($suffix in '-256-0','','-v1','-v2','') {
    $path="samples/$Run/$name$suffix.png"
    $width=if($x -eq 0){320}else{220}
    if(Test-Path $path) {
      $image=[Drawing.Image]::FromFile((Resolve-Path $path))
      $source=[Drawing.Rectangle]::new(0,0,$image.Width,$image.Height)
      $dest=[Drawing.Rectangle]::new($x,($y+20),$width,134)
      if($x -gt 0){
        $crop=[int]($image.Width*134/$width)
        $source=[Drawing.Rectangle]::new(0,([int](($image.Height-$crop)/2)),$image.Width,$crop)
      }
      $g.DrawImage($image,$dest,$source,[Drawing.GraphicsUnit]::Pixel)
      $image.Dispose()
    }
    if($x -eq 320){
      $points= @(0,-20,7,3,25,12,24,16,5,12,3,16,-3,16,-5,12,-24,16,-25,12,-7,3)
      $polygon=for($i=0;$i -lt $points.Length;$i+=2){[Drawing.Point]::new((430+$points[$i]),($y+94+$points[$i+1]))}
      $g.FillPolygon([Drawing.Brushes]::Black,[Drawing.Point[]]$polygon)
    }
    $x+=$width
  }
  $row++
}
$g.Dispose()
for($y=0;$y -lt $sheet.Height;$y++){
  for($x=980;$x -lt 1200;$x++){
    $c=$sheet.GetPixel($x,$y)
    $v=[int](.2126*$c.R+.7152*$c.G+.0722*$c.B)
    $sheet.SetPixel($x,$y,[Drawing.Color]::FromArgb($v,$v,$v))
  }
}
$sheet.Save((Join-Path (Get-Location) "samples/$Run/contact.png"),[Drawing.Imaging.ImageFormat]::Png)
$sheet.Dispose()
$font.Dispose()
