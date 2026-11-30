# Conversor de Imagens para Mega Drive — Linux x86-64

Autor do conversor: VagnoSilva.
Fonte: https://github.com/VagnoSilva/SGDK_Bayer_Dithering_Converter
Release de referência: SGDKImageConverter, commit deb7e7ecb1b82a5bdb706e30d07aaf3e064c1372.

Este é um empacotamento independente para Linux; o código do conversor permanece intacto. O AppImage inclui Python, NumPy, Pillow e PySide6. Não requer instalação desses pacotes no sistema. Compilado em Ubuntu 22.04 x86-64, para glibc 2.35 ou superior (incluindo CachyOS/Arch atuais).

Após baixar, dê permissão de execução nas propriedades do arquivo ou execute:

```sh
chmod +x SGDKImageConverter-Vagno-Linux-x86_64.AppImage
./SGDKImageConverter-Vagno-Linux-x86_64.AppImage
```

Em desktops Wayland com XWayland, usa o backend xcb do Qt por padrão. Configurações e arquivos convertidos ficam nas pastas escolhidas pelo usuário; o original é preservado.

Se o sistema não oferecer FUSE, execute sem montá-lo:

```sh
./SGDKImageConverter-Vagno-Linux-x86_64.AppImage --appimage-extract-and-run
```

A interface abre sem argumentos. Os argumentos originais de linha de comando continuam disponíveis (`--help`). O argumento adicional `--linux-self-test` executa um teste de interface e conversão, com uma imagem sintética, para diagnóstico.

Dependências do pacote: Python (PSF), NumPy (BSD), Pillow (HPND), Qt/PySide6 (LGPL/GPL/comercial conforme componentes), PyInstaller (GPL com exceção de distribuição). Os arquivos e avisos presentes nas dependências acompanham o pacote; o código original do conversor também fica em usr/share/doc/sgdk-image-converter após a extração.
