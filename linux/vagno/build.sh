#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p build/vagno artifacts
curl --fail --location --retry 3 https://raw.githubusercontent.com/VagnoSilva/SGDK_Bayer_Dithering_Converter/deb7e7ecb1b82a5bdb706e30d07aaf3e064c1372/conversor_imagens_md.py -o build/vagno/conversor_imagens_md.py
printf '%s  %s\n' 6d671ffae4d6f2ed5ec765f8dc759727c97953b7c230b04332fbcf5a9fdb7757 build/vagno/conversor_imagens_md.py | sha256sum --check
python -m PyInstaller --noconfirm --clean --onedir --name sgdk-image-converter \
 --add-data "$PWD/build/vagno/conversor_imagens_md.py:." \
 --distpath build/vagno/dist --workpath build/vagno/work --specpath build/vagno \
 "$PWD/linux/vagno/launcher.py"
APPDIR="$PWD/build/vagno/SGDKImageConverter.AppDir"
mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/lib" "$APPDIR/usr/share/doc/sgdk-image-converter"
cp -a build/vagno/dist/sgdk-image-converter "$APPDIR/usr/bin/"
cp linux/vagno/AppRun linux/vagno/sgdk-image-converter.desktop "$APPDIR/"
chmod +x "$APPDIR/AppRun"
cp linux/vagno/README.md "$APPDIR/usr/share/doc/sgdk-image-converter/README.md"
cp build/vagno/conversor_imagens_md.py "$APPDIR/usr/share/doc/sgdk-image-converter/"
# Qt xcb needs these on otherwise minimal desktops. Do not bundle glibc or GPU drivers.
for stem in libxcb libxkbcommon libX11 libXau libXdmcp libXext libXrender libXfixes libXi libXrandr libXcursor libXinerama libICE libSM; do
 for file in /usr/lib/x86_64-linux-gnu/"$stem"*.so.*; do
  [ -e "$file" ] && cp -L "$file" "$APPDIR/usr/lib/"
 done
done
python - <<'PY'
from PIL import Image,ImageDraw
from pathlib import Path
p=Path('build/vagno/SGDKImageConverter.AppDir')
im=Image.new('RGB',(256,256),'#182134');d=ImageDraw.Draw(im)
colors=['#ff595e','#ffca3a','#8ac926','#1982c4','#6a4c93','#eeeeee']
for i,c in enumerate(colors):
 x=24+(i%3)*76;y=32+(i//3)*96;d.rectangle((x,y,x+56,y+72),fill=c)
im.save(p/'sgdk-image-converter.png')
PY
curl --fail --location --retry 3 https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage -o build/vagno/appimagetool.AppImage
printf '%s  %s\n' e8c1169c4af66c3184d7ee110713d4be04befe671fa358e2c1591ee840553b03 build/vagno/appimagetool.AppImage | sha256sum --check
chmod +x build/vagno/appimagetool.AppImage
ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 build/vagno/appimagetool.AppImage "$APPDIR" artifacts/SGDKImageConverter-Vagno-Linux-x86_64.AppImage
cp linux/vagno/README.md artifacts/LEIA-ME.md
(cd artifacts && sha256sum SGDKImageConverter-Vagno-Linux-x86_64.AppImage > SHA256SUMS)
