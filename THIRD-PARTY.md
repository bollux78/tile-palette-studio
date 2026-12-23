# Componentes de terceiros

O projeto é distribuído sob a GNU GPL 3 ou posterior ([LICENSE](LICENSE)). Os componentes abaixo
mantêm a licença e os avisos dos seus autores.

| Componente | Onde | Licença |
|---|---|---|
| tiledpalettequant, de rilden | método e matrizes de dithering do quantizador | MIT, texto abaixo |
| SGDK e XGM2Tool, de Stephane Dallongeville | `mdmusic/sgdk.js`, drivers no núcleo do player | MIT, em `mdmusic/credits.txt` |
| TeaVM | runtime em `mdmusic/sgdk.js` | Apache 2.0 |
| MegaPCM, de vladikcomper | núcleo do player, tabelas em `mdmusic/wav.js` | MIT, em `mdmusic/credits.txt` |
| Bancos FM DMXOPN2, Wohlstand XG e GS Papiezak | `mdmidi/`, `mdmusic/` | MIT, em `mdmidi/credits.txt` |
| FluidR3 GM, de Frank Wen | `mdmidi/fluid/` | MIT, em `mdmidi/credits.txt` |

As tabelas de dithering de Ostromoukhov e de Zhou-Fang vêm dos programas de exemplo dos autores;
as fontes estão em `docs/DITHER-ALGORITHMS.md`.

Versões publicadas até o commit 63eb864 saíram sob a licença MIT e continuam disponíveis nela.

## tiledpalettequant

```
MIT License

Copyright (c) 2022 rilden

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
