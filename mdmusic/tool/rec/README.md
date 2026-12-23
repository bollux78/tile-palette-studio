# rec.wasm

Código-fonte do gravador de chips do MDMusic (`rec.wasm`), que toca um VGM no navegador e devolve o som.

Source code of the chip recorder of MDMusic (`rec.wasm`).

## Compilar / Build

```
pip install ziglang==0.17.1
git clone https://github.com/ValleyBell/libvgm
git -C libvgm checkout faa326bbf6818a435eddf328ca1f9e5cc34d1a42
LIBVGM=$PWD/libvgm bash build.sh
```

Resultado conferido: idêntico byte a byte ao arquivo do site
(SHA-256 `094bd0f953276fd09cd52643be7d6bdb92fae6aedb84a7b70be828c0be6ff156`).

## Conteúdo / Contents

- `rec.cpp`, `stub.c`, `stub/zlib.h`, `ymf278b_ymfm.cpp`: MDMusic, GPL-3.0-or-later.
- `ymfm/`: [ymfm](https://github.com/aaronsgiles/ymfm) de Aaron Giles, BSD-3-Clause (`ymfm/LICENSE`),
  revisão `7c14828549bcfc0fde5347aa32518eb25386d68b`. Uma mudança: `ymfm_opl.cpp`, linha 2050, sem o
  corte em 16 bits, que passou para `ymf278b_ymfm.cpp`.
- [libvgm](https://github.com/ValleyBell/libvgm): usada sem mudanças. Cada núcleo de som mantém a
  licença do seu autor, indicada no cabeçalho do arquivo. O `build.sh` lista os núcleos usados.

O `rec.wasm` completo é distribuído sob a GNU GPL 3 ou posterior. A ROM de samples YRW801 não está incluída.
