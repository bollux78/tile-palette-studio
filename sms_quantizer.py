"""Tile Palette Studio — native per-tile Master System palette optimizer.

Clean-room NumPy implementation inspired by tiledpalettequant's *task*, not a
Python translation of its algorithm. The original project is MIT licensed.
"""
from __future__ import annotations

import csv
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageDraw
from advanced_dither import MODES as ADVANCED_MODES, render as render_advanced


@dataclass
class Settings:
    palettes: int = 2
    colors: int = 16
    tile_size: int = 8
    iterations: int = 10
    dither: str = "diagonal2"  # Rilden patterns, Floyd or perceptual DBS
    conversion: str = "original"
    pair_strength: float = 1.0
    pair_distance: int = 3
    pair_order: str = "stripe"
    dither_strength: float = 0.35
    transparent: bool = False
    alpha_threshold: int = 128
    background: str = "#000000"
    base_tile: int = 0
    seed: int = 42
    vram_budget_tiles: int = 448  # User-configurable estimate; actual VRAM usage is game-specific
    allow_lossy_tiles: bool = False
    priority_colors: list[str] = field(default_factory=list)
    no_dither_colors: list[str] = field(default_factory=list)
    palette_locks: dict[str,str] = field(default_factory=dict)
    rom_border: str | None = None  # Reserve sprite-palette slot 15 when requested.


@dataclass
class Result:
    preview: Image.Image
    palettes_rgb: np.ndarray       # (P,C,3) RGB in 0,85,170,255
    tile_palettes: np.ndarray      # (tile_rows,tile_cols)
    indices: np.ndarray            # padded H,W of palette-local 4bpp indices
    settings: Settings
    source_size: tuple[int, int]
    padded_size: tuple[int, int]
    history: list[float]
    mean_squared_error: float
    transparent_pixels: int


_RGB_CODES = np.arange(64, dtype=np.uint16)
_RGB3 = np.stack(((_RGB_CODES >> 4) & 3, (_RGB_CODES >> 2) & 3, _RGB_CODES & 3), axis=-1).astype(np.float32)
_WEIGHT = np.array([1.0, 1.28, 0.72], dtype=np.float32)
_BAYER2 = np.array([[0, 2], [3, 1]], dtype=np.float32)
_BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32)
_BAYER8 = np.kron(_BAYER4, np.ones((2, 2), np.float32)) * 4 + np.tile(_BAYER2, (4, 4))
# Exact 2x2 ordering matrices from rilden/tiledpalettequant worker.js (MIT).
_RILDEN_PATTERNS = {
    'bayer2': _BAYER2.astype(np.uint8),
    'bayer4': _BAYER4.astype(np.uint8),
    'diagonal4': np.array([[0, 2], [3, 1]], dtype=np.uint8),
    'horizontal4': np.array([[0, 3], [1, 2]], dtype=np.uint8),
    'vertical4': np.array([[0, 1], [3, 2]], dtype=np.uint8),
    'diagonal2': np.array([[0, 1], [1, 0]], dtype=np.uint8),
    'horizontal2': np.array([[0, 1], [0, 1]], dtype=np.uint8),
    'vertical2': np.array([[0, 0], [1, 1]], dtype=np.uint8),
}
# Matrices above are indexed [x,y], as in rilden/tiledpalettequant worker.js (MIT).



def _rgb_from_hex(color: str) -> np.ndarray:
    color = color.lstrip('#')
    if len(color) != 6:
        raise ValueError('A cor deve estar em hexadecimal #RRGGBB')
    return np.array([int(color[k:k+2], 16) for k in (0, 2, 4)], dtype=np.uint8)


def _distance(codes: np.ndarray, colors: np.ndarray) -> np.ndarray:
    """CIE-inspired weighted RGB distances in 2-bit channel space."""
    a = codes.astype(np.float32)
    b = colors.astype(np.float32)
    import js_pixels
    if js_pixels.available():
        out=np.empty((len(a),len(b)),np.float32)
        js_pixels.call('distance',(np.ascontiguousarray(a),np.ascontiguousarray(b),out),len(a),len(b))
        return out
    return np.sum((a[:, None, :] - b[None, :, :]) ** 2 * _WEIGHT, axis=2)


def _seed_groups(features: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    count = len(features)
    if count == 1 or k == 1:
        return np.zeros(count, dtype=np.int16)
    k = min(k, count)
    centers = np.empty((k, features.shape[1]), dtype=np.float32)
    centers[0] = features[int(rng.integers(count))]
    dist = np.sum((features - centers[0]) ** 2, axis=1)
    for j in range(1, k):
        if float(dist.sum()) <= 0:
            centers[j] = features[int(rng.integers(count))]
        else:
            centers[j] = features[int(rng.choice(count, p=dist / dist.sum()))]
        dist = np.minimum(dist, np.sum((features - centers[j]) ** 2, axis=1))
    labels = np.zeros(count, dtype=np.int16)
    for _ in range(22):
        distances = np.sum((features[:, None, :] - centers[None, :, :]) ** 2, axis=2)
        labels_new = np.argmin(distances, axis=1).astype(np.int16)
        if np.array_equal(labels, labels_new) and _ > 0:
            break
        labels = labels_new
        for p in range(k):
            subset = features[labels == p]
            if len(subset):
                centers[p] = subset.mean(axis=0)
            else:
                centers[p] = features[int(np.argmax(np.min(distances, axis=1)))]
    return labels


def _fit_palette(hist: np.ndarray, num_colors: int, zero: np.ndarray,
                 rng: np.random.Generator, zero_reserved: bool, priorities=(), locked_entries=None) -> np.ndarray:
    codes = np.flatnonzero(hist)
    out = np.zeros((num_colors, 3), dtype=np.float32)
    out[0] = zero
    entries = sorted((int(i), np.rint(_rgb_from_hex(c).astype(np.float32) / 85).clip(0, 3)) for i, c in (locked_entries or {}).items())
    for i, color in entries:
        out[i] = color
    if not len(codes):
        return out.astype(np.uint8)
    weights = hist[codes].astype(np.float64)
    colors = _RGB3[codes]
    slots = num_colors - 1 if zero_reserved else num_colors
    if slots <= 0:
        return out.astype(np.uint8)
    # Preserve palette entry 0 as common background/transparent, and fit all
    # remaining slots to actual colors. Weighted k-means++ + Lloyd refinement.
    centers = np.empty((slots, 3), np.float32)
    fixed = [color for _, color in entries]
    for color in priorities:
        c = np.rint(_rgb_from_hex(color).astype(np.float32) / 85).clip(0, 3)
        if not any(np.array_equal(c, prev) for prev in fixed) and hist[_distance(_RGB3, c[None, :])[:, 0] <= 2].sum() >= 4:
            fixed.append(c)
    fixed = fixed[:slots]
    locked = len(fixed)
    if locked:
        centers[:locked] = fixed
    else:
        centers[0] = colors[int(rng.choice(len(codes), p=weights / weights.sum()))]
    initial = max(1, locked)
    best_dist = _distance(colors, centers[:initial]).min(axis=1).astype(np.float64)
    for j in range(initial, slots):
        prob = weights * np.maximum(best_dist, 0)
        if float(prob.sum()) < 1e-12:
            centers[j] = colors[int(rng.choice(len(codes), p=weights / weights.sum()))]
        else:
            centers[j] = colors[int(rng.choice(len(codes), p=prob/prob.sum()))]
        best_dist = np.minimum(best_dist, _distance(colors, centers[j:j+1])[:, 0])
    from js_pixels import refine as refine_js
    if not refine_js(colors,weights,centers,locked):
        for _ in range(15):
            dist = _distance(colors, centers)
            labels = np.argmin(dist, axis=1)
            changed = False
            for j in range(locked, slots):
                m = labels == j
                if np.any(m):
                    center = np.average(colors[m], axis=0, weights=weights[m])
                    if np.max(np.abs(center - centers[j])) > 0.04:
                        changed = True
                    centers[j] = center
                else:
                    err = weights * np.min(dist, axis=1)
                    centers[j] = colors[int(np.argmax(err))]
                    changed = True
            if not changed:
                break
    picks = np.rint(centers).clip(0, 3).astype(np.uint8)
    # Repair quantization duplicates with the colors carrying the most error.
    used: set[tuple[int, int, int]] = {tuple(map(int, zero))} if zero_reserved else set()
    for j in range(slots):
        if j < locked:
            used.add(tuple(map(int, picks[j])))
            continue
        key = tuple(map(int, picks[j]))
        if key in used:
            occupied = np.asarray(list(used), dtype=np.float32) if used else np.zeros((1, 3), np.float32)
            residual = _distance(colors, occupied).min(axis=1) * weights
            for c in np.argsort(-residual):
                key = tuple(map(int, colors[int(c)]))
                if key not in used:
                    picks[j] = colors[int(c)].astype(np.uint8)
                    break
        used.add(tuple(map(int, picks[j])))
    reserved = {i for i, _ in entries}
    for j, (i, _) in enumerate(entries):
        out[i] = picks[j]
    free = [i for i in range(1 if zero_reserved else 0, num_colors) if i not in reserved]
    for i, color in zip(free, picks[len(entries):]):
        out[i] = color
    return out.astype(np.uint8)


def vram_usage(width, height, base_tile=0, budget_tiles=448):
    count=((width+7)//8)*((height+7)//8)
    return {'tiles':count,'tile_bytes':count*32,'vram_bytes':16384,
            'budget_tiles':budget_tiles,'base_tile':base_tile,
            'fits_vdp':base_tile+count<=448,'over_budget':count>budget_tiles}


def _floyd_steinberg(rgb: np.ndarray, valid: np.ndarray, pix_palette: np.ndarray,
                     palettes: np.ndarray, transparent: bool, strength: float,
                     indices: np.ndarray, preview_arr: np.ndarray) -> None:
    """Serpentine Floyd–Steinberg in RGB, constrained to each tile's palette.

    Error only crosses into an opaque pixel using the same palette. Keeps
    tile/transparent boundaries from contaminating unrelated colors.
    """
    from js_pixels import render as render_js
    if render_js('floyd',rgb,valid,pix_palette,palettes.astype(np.float32)*85,
                 indices,preview_arr,palettes.shape[1],int(transparent),strength):
        return
    h, w = valid.shape
    pal = (palettes.astype(np.float32) * 85.0).tolist()
    start = 1 if transparent else 0
    curr = np.zeros((w+2, 3), dtype=np.float32)
    nxt = np.zeros_like(curr)
    for y in range(h):
        forward = y % 2 == 0
        xiter = range(w) if forward else range(w-1, -1, -1)
        for x in xiter:
            if not valid[y, x]:
                continue
            pid = int(pix_palette[y, x]); colors = pal[pid]
            old = rgb[y, x]
            rr = min(255.0, max(0.0, float(old[0]) + float(curr[x+1, 0])))
            gg = min(255.0, max(0.0, float(old[1]) + float(curr[x+1, 1])))
            bb = min(255.0, max(0.0, float(old[2]) + float(curr[x+1, 2])))
            best = start; mind = float('inf')
            for j in range(start, len(colors)):
                c = colors[j]
                dr, dg, db = rr-c[0], gg-c[1], bb-c[2]
                d = dr*dr + 1.28*dg*dg + .72*db*db
                if d < mind:
                    mind = d; best = j
            indices[y, x] = best
            col = colors[best]
            preview_arr[y, x, :3] = col
            if strength <= 0:
                continue
            er = (rr-col[0])*strength
            eg = (gg-col[1])*strength
            eb = (bb-col[2])*strength
            direction = 1 if forward else -1
            nx = x + direction
            if 0 <= nx < w and valid[y, nx] and pix_palette[y, nx] == pid:
                curr[nx+1, 0] += er*7/16
                curr[nx+1, 1] += eg*7/16
                curr[nx+1, 2] += eb*7/16
            if y+1 < h:
                for dx, weight in ((-direction, 3/16), (0, 5/16), (direction, 1/16)):
                    xx = x + dx
                    if 0 <= xx < w and valid[y+1, xx] and pix_palette[y+1, xx] == pid:
                        nxt[xx+1, 0] += er*weight
                        nxt[xx+1, 1] += eg*weight
                        nxt[xx+1, 2] += eb*weight
        curr, nxt = nxt, curr
        nxt.fill(0)


_DBS_KERNEL = np.array([[1,2,1],[2,4,2],[1,2,1]], dtype=np.float32) / 16

def _dbs(rgb, valid, pix_palette, palettes, strength, indices, preview_arr, passes=3, first_index=0):
    """Direct search of palette-index toggles minimizing Gaussian-filtered error.

    Nine nonoverlapping pixel phases permit exact parallel coordinate descent.
    Candidates always belong to the current tile's palette; alpha is untouched.
    """
    if strength <= 0 or not valid.any():
        return []
    import js_pixels
    if js_pixels.available():
        return js_pixels.call('dbs',(np.ascontiguousarray(rgb,dtype=np.float32),
            np.ascontiguousarray(valid,dtype=np.uint8),np.ascontiguousarray(pix_palette,dtype=np.int32),
            np.ascontiguousarray(palettes,dtype=np.float32),indices,preview_arr),
            *valid.shape,len(palettes),palettes.shape[1],first_index,strength,85,passes)
    h, w = valid.shape
    colors = (palettes.astype(np.float32) * (85.0 / 255.0)) ** 2
    current = (preview_arr[..., :3].astype(np.float32) / 255.0) ** 2
    source = (rgb.astype(np.float32) / 255.0) ** 2
    target = current + strength * (source-current)
    error = (current-target) * valid[..., None]
    filtered = np.zeros((h+2,w+2,3), np.float32)
    for dy in range(3):
        for dx in range(3):
            filtered[dy:dy+h,dx:dx+w] += _DBS_KERNEL[dy,dx]*error
    norm = float(np.sum(_DBS_KERNEL**2))
    energies = [float(np.sum(filtered**2 * _WEIGHT))]
    for step in range(passes):
        changed = 0
        for phase in (range(9) if step % 2 == 0 else reversed(range(9))):
            oy, ox = divmod(phase, 3)
            yy, xx = np.nonzero(valid[oy::3,ox::3])
            yy, xx = yy*3+oy, xx*3+ox
            for p in range(len(palettes)):
                mask = pix_palette[yy,xx] == p
                ys, xs = yy[mask], xx[mask]
                for start in range(0,len(ys),4096):
                    y, x = ys[start:start+4096], xs[start:start+4096]
                    grad = np.zeros((len(y),3),np.float32)
                    for dy in range(3):
                        for dx in range(3):
                            grad += _DBS_KERNEL[dy,dx] * filtered[y+dy,x+dx]
                    delta = colors[p,None,first_index:,:] - current[y,x,None,:]
                    cost = 2*np.sum(delta*grad[:,None,:]*_WEIGHT,axis=2) + norm*np.sum(delta**2*_WEIGHT,axis=2)
                    choice = np.argmin(cost,axis=1)
                    accept = cost[np.arange(len(y)),choice] < -1e-10
                    y,x,choice = y[accept],x[accept],choice[accept]
                    if not len(y):
                        continue
                    change = colors[p,choice+first_index] - current[y,x]
                    indices[y,x] = choice+first_index
                    current[y,x] = colors[p,choice+first_index]
                    preview_arr[y,x,:3] = palettes[p,choice+first_index]*85
                    for dy in range(3):
                        for dx in range(3):
                            filtered[y+dy,x+dx] += _DBS_KERNEL[dy,dx]*change
                    changed += len(y)
        energies.append(float(np.sum(filtered**2 * _WEIGHT)))
        if not changed:
            break
    return energies


def quantize(image: Image.Image, config: Settings,
             on_progress: Callable[[int, str], None] | None = None) -> Result:
    if not 0 <= config.base_tile <= 447:
        raise ValueError('Índice inicial VDP deve estar entre 0 e 447')
    if not 1 <= config.vram_budget_tiles <= 448:
        raise ValueError('Orçamento VRAM deve ser de 1 a 448 tiles')
    if not 1 <= config.palettes <= 2:
        raise ValueError('Master System oferece até 2 paletas simultâneas')
    if not 2 <= config.colors <= 16:
        raise ValueError('Até 16 cores por paleta no Master System')
    if config.tile_size != 8:
        raise ValueError('Os tiles do Master System têm 8x8 pixels')
    if not 1 <= config.iterations <= 40:
        raise ValueError('Iterações: 1 a 40')
    if config.conversion not in ('original','pairs') or not 0<=config.pair_strength<=1 or not 0<=config.pair_distance<=3 or config.pair_order not in ('stripe','detail'):raise ValueError('Conversão de cores inválida')
    if not 0 <= config.dither_strength <= 1:
        raise ValueError('Dithering: intensidade de 0 a 1')
    if config.dither not in ('bayer2','bayer4','off', 'diagonal4', 'horizontal4', 'vertical4', 'diagonal2', 'horizontal2', 'vertical2', 'floyd', 'dbs', 'blue-noise', 'ostromoukhov', 'zhou-fang', 'yliluoma'):
        raise ValueError('Padrão de dithering inválido')

    def update(percent: int, msg: str):
        if on_progress:
            on_progress(percent, msg)

    if len(config.priority_colors) > config.colors - int(config.transparent):
        raise ValueError('Cores prioritárias excedem as vagas opacas por paleta')
    for color in config.no_dither_colors:
        _rgb_from_hex(color)
    for color in config.priority_colors:
        _rgb_from_hex(color)
    if not isinstance(config.palette_locks, dict):
        raise ValueError('Cadeados de paleta inválidos')
    per_palette_locks = [{} for _ in range(config.palettes)]
    for key, color in config.palette_locks.items():
        try:
            p, i = map(int, key.split(':'))
            if key != f'{p}:{i}' or not 0 <= p < config.palettes or not int(config.transparent) <= i < config.colors:
                raise ValueError()
            _rgb_from_hex(color)
        except (ValueError, TypeError, AttributeError):
            raise ValueError('Posição travada fora das paletas/cores selecionadas. Destrave a posição ou aumente Paletas e Cores/paleta.') from None
        if p == 1 and i == 15 and config.colors == 16 and config.rom_border is not None:
            raise ValueError('Paleta 1, índice 15 está reservado à borda da ROM')
        per_palette_locks[p][i] = color

    original = image.convert('RGBA')
    width, height = original.size
    if width <= 0 or height <= 0:
        raise ValueError('Imagem inválida')
    if width * height > 16_000_000:
        raise ValueError('Limite de 16 megapixels nesta versão')
    pw = (width + 7) & ~7
    ph = (height + 7) & ~7
    raw = np.asarray(original, dtype=np.uint8)
    rgb = np.zeros((ph, pw, 3), np.uint8)
    alpha = np.zeros((ph, pw), np.uint8)
    rgb[:height, :width] = raw[..., :3]
    alpha[:height, :width] = raw[..., 3]
    valid = np.zeros((ph, pw), np.bool_)
    valid[:height, :width] = True
    if config.transparent:
        valid[:height, :width] &= alpha[:height, :width] >= config.alpha_threshold
    zero_rgb = _rgb_from_hex(config.background)
    zero = np.clip(np.rint(zero_rgb.astype(np.float32) / 85), 0, 3).astype(np.uint8)

    update(5, 'Preparando histograma por tile…')
    q3 = np.clip(np.rint(rgb.astype(np.float32) / 85), 0, 3).astype(np.uint16)
    codes = (q3[:, :, 0] << 4) | (q3[:, :, 1] << 2) | q3[:, :, 2]
    tw, th = pw // 8, ph // 8
    tile_ids = np.repeat(np.arange(th) * tw, 8)[:, None] + np.repeat(np.arange(tw), 8)[None, :]
    tile_ids = np.broadcast_to(tile_ids, (ph, pw))
    hist = np.zeros((tw * th, 64), np.float32)
    np.add.at(hist, (tile_ids[valid], codes[valid]), 1)
    active = hist.sum(axis=1)
    # Compact 4x4x4 RGB bins (histogram shape of each tile) initializes tile grouping.
    coarse = np.zeros((tw * th, 64), np.float32)
    coarse_id = _RGB_CODES.astype(np.intp)
    for c in range(64):
        coarse[:, coarse_id[c]] += hist[:, c]
    coarse /= np.maximum(active[:, None], 1)
    coarse = np.sqrt(coarse, out=coarse)
    seed = np.random.default_rng(config.seed)
    assignments = _seed_groups(coarse, config.palettes, seed)
    zero_reserved = config.transparent  # Background color 0 is opaque in SMS Mode 4.
    border = (np.clip(np.rint(_rgb_from_hex(config.rom_border).astype(np.float32)/85),0,3).astype(np.uint8)
              if config.rom_border is not None else None)
    def fit_current(histogram, palette_id):
        # R7 chooses a color from the SECOND palette for the external border.
        # Reserve slot 15 while fitting, so fixing the border never recolors an
        # existing image entry behind the quantizer's back. Alpha slot 0 stays intact.
        if palette_id==1 and config.colors==16 and border is not None:
            fitted=_fit_palette(histogram,15,zero,seed,zero_reserved,config.priority_colors,per_palette_locks[palette_id])
            return np.concatenate([fitted,border[None,:]])
        return _fit_palette(histogram,config.colors,zero,seed,zero_reserved,config.priority_colors,per_palette_locks[palette_id])
    history: list[float] = []
    palettes = np.zeros((config.palettes, config.colors, 3), dtype=np.uint8)
    update(14, 'Otimizando paletas compartilhadas entre tiles…')
    all_colors = _RGB3
    for iteration in range(config.iterations):
        for p in range(config.palettes):
            h = hist[assignments == p].sum(axis=0)
            if not h.any():
                h = hist.sum(axis=0)
            palettes[p] = fit_current(h,p)
        costs = np.empty((64, config.palettes), np.float32)
        for p in range(config.palettes):
            costs[:, p] = _distance(all_colors, palettes[p, 1 if zero_reserved else 0:]).min(axis=1)
        tile_err = hist @ costs
        # Avoid arbitrary thrash of identical tiles by stable argmin.
        new_assignments = np.argmin(tile_err, axis=1).astype(np.int16)
        total_error = float(np.sum(np.min(tile_err, axis=1)) / max(1, active.sum()))
        history.append(total_error)
        update(15 + int(65 * (iteration+1) / config.iterations),
               f'Iteração {iteration+1}/{config.iterations} · erro {total_error:.3f}')
        if np.array_equal(new_assignments, assignments):
            break
        assignments = new_assignments
    # Refit once after last assignment, otherwise palette colors may correspond
    # to the penultimate assignment rather than the final one.
    for p in range(config.palettes):
        h = hist[assignments == p].sum(axis=0)
        if not h.any():
            h = hist.sum(axis=0)
        palettes[p] = fit_current(h,p)
    update(85, 'Aplicando cores finais e dithering…')
    pix_palette = assignments[tile_ids]
    rgbfloat = rgb.astype(np.float32)
    # Protect source colours within one console RGB step (RMS distance).
    # Do not classify the already dithered output: that would erase unrelated texture.
    protected = np.zeros(valid.shape, dtype=bool)
    for color in config.no_dither_colors:
        target = np.rint(np.asarray(_rgb_from_hex(color), np.float32) / 85).clip(0, 3) * 85
        protected |= np.mean((rgbfloat-target)**2, axis=2) <= 85**2
    protected &= valid
    dither_valid = valid & ~protected
    pattern = _RILDEN_PATTERNS.get(config.dither)
    indices = np.zeros((ph, pw), np.uint8)
    preview_arr = np.zeros((ph, pw, 4), np.uint8)
    preview_arr[..., 3] = 255
    if config.transparent:
        preview_arr[~valid, 3] = 0
    from js_pixels import render as render_js, available as js_available
    if config.dither in ADVANCED_MODES and config.dither_strength > 0:
        render_advanced(config.dither,rgbfloat,dither_valid,pix_palette,palettes.astype(np.uint8)*85,config.dither_strength,indices,preview_arr,first_index=int(config.transparent),seed=config.seed)
    elif config.dither == 'floyd' and config.conversion!='pairs':
        _floyd_steinberg(rgbfloat, dither_valid, pix_palette, palettes,
                         config.transparent, config.dither_strength,
                         indices, preview_arr)
    elif js_available():
        render_js('ordered',rgbfloat,valid,pix_palette,palettes.astype(np.float32)*85,indices,preview_arr,
                  len(palettes),palettes.shape[1],int(config.transparent),config.dither,config.dither_strength)
    else:
        for p in range(config.palettes):
            mask = valid & (pix_palette == p)
            coords = np.flatnonzero(mask)
            if not len(coords):
                continue
            colors = np.rint(palettes[p].astype(np.float32) * 85).astype(np.uint8)
            src_flat = rgbfloat.reshape(-1, 3)
            ind_flat = indices.reshape(-1)
            dst_flat = preview_arr.reshape(-1, 4)
            for ch in np.array_split(coords, max(1, (len(coords)+4095)//4096)):
                original = src_flat[ch]
                if pattern is None or config.dither_strength <= 0:
                    dif = original[:, None, :] - colors[None, :, :].astype(np.float32)
                    dist = np.sum(dif*dif*np.array([2,4,1],np.float32),axis=2)
                    if zero_reserved: dist[:,0] = np.inf
                    chosen = np.argmin(dist,axis=1).astype(np.uint8)
                else:
                    # Rilden's iterative candidate generation in linear (squared RGB)
                    # space; sorted by brightness and selected via pattern[x][y].
                    n = int(pattern.max())+1
                    linear = original*original
                    error = np.zeros_like(linear)
                    choices = []
                    brightnesses = []
                    bright_weights = np.array([.299,.587,.114],np.float32)
                    palette_linear = colors.astype(np.float32)**2
                    for k in range(n):
                        sample = np.sqrt(np.clip(linear+error*config.dither_strength,0,65025))
                        diff = sample[:,None,:]-colors[None,:,:].astype(np.float32)
                        distance = np.sum(diff*diff*np.array([2,4,1],np.float32),axis=2)
                        if zero_reserved: distance[:,0] = np.inf
                        candidate = np.argmin(distance,axis=1).astype(np.uint8)
                        choices.append(candidate)
                        brightnesses.append(np.sum(palette_linear[candidate]*bright_weights,axis=1))
                        error += linear-palette_linear[candidate]
                    order = np.argsort(np.stack(brightnesses,axis=1),axis=1,kind='stable')
                    ordered = np.take_along_axis(np.stack(choices,axis=1),order,axis=1)
                    x = ch % pw
                    y = ch // pw
                    rank = pattern[x%pattern.shape[0],y%pattern.shape[1]]
                    chosen = ordered[np.arange(len(ch)),rank]
                ind_flat[ch] = chosen
                dst_flat[ch,:3] = colors[chosen]
    # Closest single palette colour, with no diffusion into or out of protected pixels.
    if js_available():
        render_js('ordered',rgbfloat,protected,pix_palette,palettes.astype(np.float32)*85,indices,preview_arr,
                  len(palettes),palettes.shape[1],int(config.transparent),'off',0)
    else:
        for p in range(config.palettes):
            coords = np.flatnonzero(protected & (pix_palette == p))
            colors = palettes[p].astype(np.float32) * 85
            for ch in np.array_split(coords, max(1, (len(coords)+4095)//4096)):
                distance = np.sum((rgbfloat.reshape(-1,3)[ch,None,:]-colors[None,:,:])**2 * np.array([2,4,1],np.float32), axis=2)
                distance[:, :int(config.transparent)] = np.inf
                chosen = np.argmin(distance, axis=1).astype(np.uint8)
                indices.reshape(-1)[ch] = chosen
                preview_arr.reshape(-1,4)[ch,:3] = colors[chosen].astype(np.uint8)
    if config.conversion=='pairs':
        from mdread_pairs import render as render_pairs
        render_pairs(rgbfloat,dither_valid,pix_palette,palettes.astype(np.float32)*85,indices,preview_arr,
            config.pair_strength,config.pair_distance,config.pair_order,config.dither,config.dither_strength,
            step=85,first_index=int(config.transparent),dbs_callback=lambda *args:_dbs(*args,first_index=1))
    if config.dither == 'dbs' and config.conversion!='pairs':
        update(92, 'Busca perceptual DBS…')
        _dbs(rgbfloat,dither_valid,pix_palette,palettes,config.dither_strength,indices,preview_arr,first_index=int(config.transparent))
    # Outside the source rectangle, map to color zero for clean tile padding.
    preview = Image.fromarray(preview_arr[:height, :width], 'RGBA')
    # RGB error on visible, opaque pixels (reconstruction compared with original)
    vis = valid[:height, :width]
    if np.any(vis):
        delta = preview_arr[:height, :width, :3][vis].astype(np.float32) - rgb[:height, :width][vis].astype(np.float32)
        mse = float(np.mean(delta**2))
    else:
        mse = 0.0
    update(100, 'Concluído')
    return Result(preview, palettes.astype(np.uint8)*85,
                  assignments.reshape(th, tw), indices, config, (width, height),
                  (pw, ph), history, mse, int(np.count_nonzero(~vis)))



def cram_data(result):
    cram=np.zeros((2,16),np.uint8)
    for p in range(result.settings.palettes):
        colors=np.rint(result.palettes_rgb[p].astype(float)/85).clip(0,3).astype(np.uint8)
        cram[p,:result.settings.colors]=colors[:,0]|(colors[:,1]<<2)|(colors[:,2]<<4)
    if result.settings.rom_border is not None:
        r,g,b=np.rint(_rgb_from_hex(result.settings.rom_border).astype(float)/85).clip(0,3).astype(int)
        cram[1,15]=int(r|(g<<2)|(b<<4))
    return cram.tobytes()


def hardware_data(result):
    """Encode Mode 4 bitplanes, 9-bit pattern indexes and 6-bit CRAM."""
    from tile_optimizer import optimize
    cfg=result.settings
    available=min(cfg.vram_budget_tiles,448-cfg.base_tile)
    opt=optimize(result.indices,result.tile_palettes,budget=available,
                 allow_lossy=cfg.allow_lossy_tiles,palettes_rgb=result.palettes_rgb,reserve_zero=cfg.transparent)
    if not opt['fits_budget']:
        raise ValueError(f"{opt['unique_count']} tiles únicos excedem o orçamento de {available}. Ative a substituição de tiles similares, reduza a imagem ou aumente o orçamento.")
    tiles=opt['tiles']
    planes=np.zeros((len(tiles),8,4),np.uint8)
    for bit in range(4):
        planes[:,:,bit]=np.packbits((tiles>>bit)&1,axis=2)[:,:,0]
    attrs=(opt['mapping'].astype(np.uint16)+cfg.base_tile
           | ((opt['flips']&0x0800)>>2) | ((opt['flips']&0x1000)>>2)
           | (result.tile_palettes.ravel().astype(np.uint16)<<11)).astype('<u2')
    return planes.tobytes(),attrs.tobytes(),cram_data(result),opt


def export(result,destination,prefix='art'):
    """Export native SMS data and C arrays ready for devkitSMS/SMSlib."""
    tiles,tilemap,cram,opt=hardware_data(result)
    prefix=''.join(c for c in prefix if c.isascii() and (c.isalnum() or c=='_')) or 'art'
    if prefix[0].isdigit():prefix='art_'+prefix
    output=Path(destination);output.mkdir(parents=True,exist_ok=True)
    files=[]
    def write(name,data):
        p=output/name;p.write_bytes(data);files.append(p)
    write(prefix+'.tiles.sms.bin',tiles)
    write(prefix+'.map.le.bin',tilemap)
    write(prefix+'.palettes.sms.bin',cram)
    preview=output/(prefix+'.png');result.preview.save(preview);files.append(preview)
    palette=Image.new('RGB',(16*24,2*24))
    draw=ImageDraw.Draw(palette)
    for p in range(result.settings.palettes):
        for c in range(result.settings.colors):
            draw.rectangle((c*24,p*24,c*24+23,p*24+23),fill=tuple(map(int,result.palettes_rgb[p,c])))
    p=output/(prefix+'_palettes.png');palette.save(p);files.append(p)
    tx,ty=result.tile_palettes.shape[1],result.tile_palettes.shape[0]
    manifest={'conversion':result.settings.conversion,'pair_strength':result.settings.pair_strength,'pair_distance':result.settings.pair_distance,'pair_order':result.settings.pair_order,'dither':result.settings.dither,'dither_strength':result.settings.dither_strength,'no_dither_colors':result.settings.no_dither_colors,'format':'Sega Master System Mode 4','source_size':result.source_size,
              'padded_size':result.padded_size,'tiles_x':tx,'tiles_y':ty,
              'unique_tiles':opt['unique_count'],'base_tile':result.settings.base_tile,
              'lossy_merges':opt['lossy_merges'],'palette_count':result.settings.palettes,
              'colors_per_palette':result.settings.colors,'vram_bytes':16384,
              'tile_limit':448,'name_table_address':'0x3800 (192-line mode)',
              'tiles':'8x8, 32 bytes, rows of 4 bitplanes, LSB plane first, left pixel bit 7',
              'map':'little-endian 16-bit: index 0-8, H flip 9, V flip 10, palette 11, priority 12=0',
              'cram':'32 bytes, 00BBGGRR, 2 palettes of 16 colors',
              'border_color':result.settings.rom_border,'border_palette_index':31 if result.settings.rom_border is not None else 16,
              'alpha':'Background color 0 is opaque; optional source alpha maps to configured color 0.',
              'note':'Two palettes for backgrounds use the sprite palette too. Larger maps require game-side streaming. Extended screen modes require SMS II VDP and a different VRAM layout.'}
    write(prefix+'.json',(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n').encode())
    arrays={'tiles':tiles,'map':tilemap,'palettes':cram}
    header=['/* Native SMS Mode 4 assets. Include once. */','#include <SMSlib.h>']
    for name,data in arrays.items():
        header.append(f'static const unsigned char {prefix}_{name}[] = {{')
        header.extend('  '+','.join(f'0x{v:02x}' for v in data[i:i+16])+',' for i in range(0,len(data),16))
        header.append('};')
    header.extend([f'#define {prefix}_WIDTH_TILES {tx}',f'#define {prefix}_HEIGHT_TILES {ty}',f'#define {prefix}_BASE_TILE {result.settings.base_tile}'])
    write(prefix+'.h',('\n'.join(header)+'\n').encode())
    example=f'''/* Include {prefix}.h in your game. Use while the display is off. */
#include "{prefix}.h"
void load_{prefix}(void) {{
    SMS_loadTiles({prefix}_tiles, {prefix}_BASE_TILE, sizeof({prefix}_tiles));
    SMS_loadBGPalette({prefix}_palettes);
    SMS_loadSpritePalette({prefix}_palettes + 16);
'''
    if tx<=32 and ty<=24:
        example+=f'    SMS_loadTileMapArea(0, 0, {prefix}_map, {tx}, {ty});\n'
    else:example+='    /* Map larger than 256x192: stream visible rows/columns in your engine. */\n'
    example+='}\n'
    write(prefix+'_example.c',example.encode())
    guide='''TILE PALETTE STUDIO — MASTER SYSTEM
Tiles: formato planar Mode 4, 32 bytes/tile. Mapa: palavras little-endian.
Paletas: 32 bytes CRAM (00BBGGRR), incluindo paleta de sprites.
O header .h contém arrays C; o exemplo usa SMSlib/devkitSMS.
O limite padrão de 448 tiles reserva VRAM a partir de 0x3800 para o tilemap.
O orçamento e o tile inicial devem respeitar os recursos já usados pelo seu jogo.
Imagens maiores são assets para seu motor, não cabem de uma só vez na tela.
Transparência do PNG não é transparência do plano de fundo no hardware.
A ROM estática usa 256x192. A ROM com direcional mostra imagens maiores em uma área
de 248x192 (faixa de 8 pixels à esquerda), até 4096 posições e 1024 px por eixo.
Cada região deve caber no orçamento de tiles; os demais padrões ficam na ROM.
'''
    write(prefix+'_COMO_USAR.txt',guide.encode())
    return files
