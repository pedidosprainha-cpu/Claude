"""Trilha e desenho de som do vídeo 12 (História #2). Tudo sintetizado, sem samples de terceiros.

Música: "The Entertainer" (Scott Joplin, 1902; domínio público), tocada a partir da transcrição em domínio
público do Mutopia Project (assets/musica/entertainer.mid), num piano de armário sintetizado aqui, com
"tratamento de fonógrafo" (banda estreita, saturação, chiado e estalos), como uma gravação da época.
A música entorta quando Hicks alucina e perde rotação no cochilo de Carvajal.
Efeitos: buzina de pera, motor de carro de 1904, multidão, aplausos, disco arranhado, gota d'água,
dados, mordida de maçã, flash de magnésio das fotos, prensa de jornal e um "ba-dum-tss" no fim.

Saídas: build/musica.wav, build/sfx.wav e build/ir_voz.wav (48 kHz, estéreo)
"""

import json, math
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "build"
SR = 48000
TL = json.loads((B / "timeline.json").read_text())
T = TL["total"]
N = int(T * SR)
L = TL["lines"]
M = TL["marks"]
REW = TL["rew"]
rng = np.random.default_rng(23)


def Wt(line, i, k="t0"):
    return L[line]["words"][i][k]


def lp(x, fc, o=2): return sosfilt(butter(o, fc, "low", fs=SR, output="sos"), x, axis=0)
def hp(x, fc, o=2): return sosfilt(butter(o, fc, "high", fs=SR, output="sos"), x, axis=0)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x, axis=0)


def env_points(points, n=N):
    t = np.arange(n) / SR
    ts, vs = zip(*sorted(points))
    return np.interp(t, ts, vs).astype(np.float32)


def add(buf, x, t0, gain=1.0, pan=0.0):
    s = int(t0 * SR)
    if s >= len(buf) or s + len(x) <= 0:
        return
    if s < 0:
        x, s = x[-s:], 0
    x = x[: len(buf) - s]
    if x.ndim == 1:
        l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
        buf[s:s + len(x), 0] += x * gain * l * 1.414
        buf[s:s + len(x), 1] += x * gain * r * 1.414
    else:
        buf[s:s + len(x)] += x * gain


def adsr(n, a, r, sus=1.0):
    e = np.ones(n, np.float32) * sus
    na, nr = int(a * SR), int(r * SR)
    if na: e[:na] = np.linspace(0, sus, na)
    if nr: e[-nr:] *= np.linspace(1, 0, nr)
    return e


def saw(f, n, phase=0.0):
    t = np.arange(n) / SR
    return 2 * ((f * t + phase) % 1.0) - 1


# ---------------------------------------------------------------- reverb de convolução
def make_ir(dur=4.0, predelay=0.02, damp=(9000, 1800), seed=1):
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR
    out = np.zeros((n + int(predelay * SR), 2), np.float32)
    for ch in range(2):
        noise = r.normal(0, 1, n)
        # amortecimento: agudos morrem antes (mistura de duas versões filtradas)
        bright, dark = lp(noise, damp[0]), lp(noise, damp[1])
        mix = bright * np.exp(-t / (dur * 0.12)) + dark * (1 - np.exp(-t / (dur * 0.12)))
        e = np.exp(-6.9 * t / dur)  # -60 dB no fim
        out[int(predelay * SR):, ch] = mix * e
    # reflexões iniciais
    for k in range(12):
        d = int((0.008 + r.random() * 0.06) * SR); out[d, k % 2] += (0.6 - k * 0.04)
    return out / np.sqrt((out ** 2).sum() / 2)


def reverb(x, ir, wet=0.35):
    y = np.zeros_like(x)
    for ch in range(2):
        y[:, ch] = fftconvolve(x[:, ch], ir[:, ch])[: len(x)]
    return x * (1 - wet * 0.5) + y * wet * 0.5


# ---------------------------------------------------------------- efeitos
def braam(f=55.0, dur=3.2):
    n = int(dur * SR); tt = np.arange(n) / SR
    v = sum(saw(f * r * (1 + 0.003 * k), n, rng.random()) for k, r in enumerate((1, 1, 2, 3, 1.5)))
    k = np.exp(-tt / 0.35)  # o filtro abre no ataque e fecha devagar
    y = lp(v, 2600, 2) * k + lp(v, 220, 2) * (1 - k)
    return (np.tanh(1.8 * y) * adsr(n, 0.01, 1.5) * np.exp(-tt / 1.6)).astype(np.float32)


def impact(size=1.0):
    n = int(3.5 * SR); tt = np.arange(n) / SR
    f = 28 + 55 * np.exp(-tt / 0.09)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / (1.1 * size))
    crack = lp(rng.normal(0, 1, n), 4000) * np.exp(-tt / (0.25 * size)) * 0.4
    return np.tanh(1.6 * (boom + crack)).astype(np.float32)


def sub_whump():
    n = int(2.5 * SR); tt = np.arange(n) / SR
    f = 24 + 30 * np.exp(-tt / 0.15)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.8) * adsr(n, 0.02, 0.3)).astype(np.float32)


def riser(dur, lo=150, hi=1800):
    n = int(dur * SR); tt = np.arange(n) / SR; p = tt / dur
    noise = rng.normal(0, 1, n)
    nz = hp(noise, 400) * (1 - p) * 0.5 + hp(noise, 3500) * p
    f = lo * np.power(hi / lo, p)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR)
    return ((0.5 * nz + 0.5 * tone) * np.power(p, 2.0)).astype(np.float32)


def whoosh(dur=0.6, lo=300, hi=5000):
    n = int(dur * SR); tt = np.arange(n) / SR; p = tt / dur
    noise = rng.normal(0, 1, n)
    v = (bp(noise, lo, lo * 2.5) * (1 - p) + bp(noise, hi / 2.5, hi) * p) * np.sin(np.pi * p) ** 1.5
    return v.astype(np.float32)


def rewind(dur):
    n = int(dur * SR); tt = np.arange(n) / SR
    f = 900 + 600 * np.sin(2 * np.pi * 13 * tt) + 400 * np.sin(2 * np.pi * 3.1 * tt)
    v = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.4 + rng.normal(0, 0.4, n)
    return (bp(v, 600, 5000) * (0.6 + 0.4 * np.sin(2 * np.pi * 21 * tt)) * adsr(n, 0.05, 0.12)).astype(np.float32)


def blip(f, d=0.12):
    n = int(d * SR); tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.035) * adsr(n, 0.002, 0.02)).astype(np.float32)


def tick(f=2600):
    n = int(0.05 * SR); tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.008) + 0.6 * np.sin(2 * np.pi * f * 0.62 * tt) * np.exp(-tt / 0.013)
    return (body + hp(rng.normal(0, 1, n), 3000) * np.exp(-tt / 0.002) * 0.6).astype(np.float32)


def bell(f, dur=2.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    mod = 2.0 * np.exp(-tt / 0.25) * np.sin(2 * np.pi * f * 3.5 * tt)
    return (np.sin(2 * np.pi * f * tt + mod) * np.exp(-tt / (dur * 0.4)) * adsr(n, 0.002, 0.05)).astype(np.float32)



# ---------------------------------------------------------------- piano de armário (síntese aditiva)
def nota_piano(midi, vel, dur):
    f = 440.0 * 2 ** ((midi - 69) / 12)
    n = int((dur + 1.2) * SR); tt = np.arange(n) / SR
    B_ = 0.0004 * (f / 261.6) ** 0.5                    # inarmonicidade das cordas
    t60 = np.clip(2.6 * (261.6 / f) ** 0.6, 0.35, 4.0)  # graves soam mais
    v = np.zeros(n)
    for k, a in ((1, 1.0), (2, 0.55), (3, 0.32), (4, 0.2), (5, 0.12), (6, 0.07), (7, 0.04)):
        fk = f * k * np.sqrt(1 + B_ * k * k)
        if fk > 9000: break
        dec = np.exp(-tt * 6.9 / (t60 / (1 + 0.35 * (k - 1))))
        for det in (-0.0024, 0.0024):                   # duas cordas levemente desafinadas (honky-tonk)
            v += a * dec * np.sin(2 * np.pi * fk * (1 + det) * tt + k)
    v += lp(rng.normal(0, 1, n), 2500) * np.exp(-tt / 0.006) * 0.25      # martelo
    sol = np.clip(1 - np.maximum(0, tt - dur) / 0.12, 0, 1)                # abafador ao soltar a tecla
    return (v * sol * adsr(n, 0.002, 0.05) * (vel / 127) ** 1.4 * 0.11).astype(np.float32)


def entertainer(bpm=96, inicio_comp=0, dur=None):
    import mido
    mf = mido.MidiFile(ROOT / "assets" / "musica" / "entertainer.mid")
    tpb = mf.ticks_per_beat; notas = []
    for tr in mf.tracks[1:]:
        t, on = 0, {}
        for msg in tr:
            t += msg.time
            if msg.type == "note_on" and msg.velocity > 0: on[msg.note] = (t, msg.velocity)
            elif msg.type in ("note_off", "note_on") and msg.note in on:
                t0, vel = on.pop(msg.note); notas.append((t0 / tpb, (t - t0) / tpb, msg.note, vel))
    beat = 60 / bpm; b0 = inicio_comp * 2            # 2/4: dois tempos por compasso
    total = dur or T
    out = np.zeros((int((total + 3) * SR), 2), np.float32)
    for b, d, m, vel in notas:
        ts = (b - b0) * beat
        if ts < 0 or ts > total: continue
        add(out, nota_piano(m, vel, d * beat), ts, 1.0, pan=np.clip((m - 64) / 40, -0.5, 0.5))
    return out


def fonografo(x):
    """banda estreita de gravação acústica, leve saturação, chiado e estalos"""
    y = bp(x, 170, 5200, 2)
    y = np.tanh(y * 2.2) / 2.2
    n = len(y)
    chiado = hp(rng.normal(0, 1, (n, 2)), 3000) * 0.004
    est = np.zeros((n, 2), np.float32)
    for _ in range(int(n / SR * 6)):
        i = rng.integers(0, n - 200); est[i:i + 60] += hp(rng.normal(0, 1, (60, 2)), 2000) * rng.uniform(0.02, 0.08) * np.exp(-np.arange(60) / 12)[:, None]
    m = y.mean(1, keepdims=True)
    return (0.75 * m + 0.25 * y + chiado + est).astype(np.float32)


def deformar(x, taxa):
    """reproduz x com velocidade variável taxa(t) (1 = normal): fita entortando ou perdendo rotação"""
    pos = np.cumsum(taxa) - taxa[0]
    pos = np.clip(pos, 0, len(x) - 2)
    return np.stack([np.interp(pos, np.arange(len(x)), x[:, c]) for c in range(2)], 1).astype(np.float32)


# ---------------------------------------------------------------- efeitos novos
def buzina():
    """buzina de pera: duas notas de palheta rouca"""
    out = np.zeros(int(0.9 * SR), np.float32)
    for k, (f, d) in enumerate(((330, 0.22), (300, 0.3))):
        n = int(d * SR); tt = np.arange(n) / SR
        v = np.sign(np.sin(2 * np.pi * f * tt * (1 + 0.02 * np.sin(2 * np.pi * 30 * tt)))) * 0.5 + saw(f * 1.01, n) * 0.5
        v = bp(v, 400, 2600) * adsr(n, 0.01, 0.05)
        i = int(k * 0.32 * SR); out[i:i + n] += v.astype(np.float32)
    return out


def motor(dur, f0=11.0):
    """motor de 1904: pulsos graves irregulares (pot-pot-pot)"""
    n = int(dur * SR); out = np.zeros(n); t = 0.0
    while t < dur:
        i = int(t * SR); m = int(0.05 * SR)
        if i + m < n: out[i:i + m] += lp(rng.normal(0, 1, m), 500) * np.exp(-np.arange(m) / (0.012 * SR))
        t += 1 / (f0 * rng.uniform(0.85, 1.15))
    return (lp(out, 900) * 2.5 * adsr(n, 0.2, 0.4)).astype(np.float32)


def multidao(dur, anima=0.0):
    """burburinho de estádio; anima > 0 vira torcida (vozes 'ah' formantes)"""
    n = int(dur * SR); tt = np.arange(n) / SR
    base = bp(rng.normal(0, 1, (n, 2)), 300, 2500) * 0.35
    if anima:
        f = 180 + 60 * np.sin(2 * np.pi * 0.7 * tt)
        vozes = sum(bp(rng.normal(0, 1, n) * (1 + np.sin(2 * np.pi * (f * k) * tt)), 500 * k, 900 * k) for k in (1, 2))
        base += vozes[:, None] * 0.35 * anima
    return (base * adsr(n, 0.3, 0.6)[:, None]).astype(np.float32)


def aplausos(dur):
    n = int(dur * SR); out = np.zeros((n, 2), np.float32)
    for _ in range(int(dur * 260)):
        i = rng.integers(0, n - 800); m = 500
        out[i:i + m, rng.integers(0, 2)] += bp(rng.normal(0, 1, m), 900, 5000) * np.exp(-np.arange(m) / 70) * rng.uniform(0.2, 1)
    return (out * adsr(n, 0.25, 0.8)[:, None] * 0.5).astype(np.float32)


def vaia(dur=1.4):
    n = int(dur * SR); tt = np.arange(n) / SR
    v = sum(bp(rng.normal(0, 1, n), f * 0.8, f * 1.25) for f in (330, 700)) * (1 + 0.3 * np.sin(2 * np.pi * 5 * tt))
    return (v * adsr(n, 0.15, 0.5) * 0.6).astype(np.float32)


def risco_disco():
    """disco arranhado: varredura de ruído e tom para cima e para baixo"""
    n = int(0.45 * SR); tt = np.arange(n) / SR; p = tt / tt[-1]
    f = 300 + 1800 * np.sin(np.pi * p) ** 0.7
    v = bp(rng.normal(0, 1, n), 600, 4500) * 0.6 + np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4
    return (v * adsr(n, 0.005, 0.08)).astype(np.float32)


def gota():
    n = int(0.35 * SR); tt = np.arange(n) / SR
    f = 900 + 1400 * (1 - np.exp(-tt / 0.03))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.06) * 0.6).astype(np.float32)


def dados(n_batidas=7):
    out = np.zeros(int(0.9 * SR), np.float32); t = 0.0
    for k in range(n_batidas):
        i = int(t * SR); m = int(0.03 * SR); tt = np.arange(m) / SR
        out[i:i + m] += (np.sin(2 * np.pi * rng.uniform(2200, 3400) * tt) * np.exp(-tt / 0.004) + hp(rng.normal(0, 1, m), 3000) * np.exp(-tt / 0.002)) * (1 - k / n_batidas)
        t += 0.06 + 0.07 * k / n_batidas
    return out


def mordida():
    n = int(0.3 * SR); tt = np.arange(n) / SR
    v = bp(rng.normal(0, 1, n), 1200, 6000) * (np.exp(-tt / 0.03) + 0.4 * np.exp(-((tt - 0.09) / 0.02) ** 2))
    return v.astype(np.float32)


def flash():
    """flash de magnésio: estalo seco + 'fuump'"""
    n = int(0.5 * SR); tt = np.arange(n) / SR
    return (hp(rng.normal(0, 1, n), 1500) * np.exp(-tt / 0.01) * 0.7 + bp(rng.normal(0, 1, n), 200, 900) * np.exp(-tt / 0.12) * 0.5).astype(np.float32)


def prensa():
    """prensa de jornal: batida mecânica com ressonância metálica"""
    n = int(0.6 * SR); tt = np.arange(n) / SR
    v = lp(rng.normal(0, 1, n), 1500) * np.exp(-tt / 0.02) + 0.4 * np.sin(2 * np.pi * 180 * tt) * np.exp(-tt / 0.12) + 0.15 * np.sin(2 * np.pi * 1230 * tt) * np.exp(-tt / 0.2)
    return v.astype(np.float32)


def badumtss():
    out = np.zeros(int(1.6 * SR), np.float32)
    def tambor(f, d=0.25):
        n = int(d * SR); tt = np.arange(n) / SR
        return (np.sin(2 * np.pi * f * (1 + 0.5 * np.exp(-tt / 0.02)) * tt) * np.exp(-tt / 0.08) + bp(rng.normal(0, 1, n), 1500, 6000) * np.exp(-tt / 0.04) * 0.5).astype(np.float32)
    for t0, f in ((0.0, 220), (0.16, 160)):
        x = tambor(f); i = int(t0 * SR); out[i:i + len(x)] += x
    n = int(1.2 * SR); tt = np.arange(n) / SR
    prato = hp(rng.normal(0, 1, n), 5000) * np.exp(-tt / 0.35) * 0.45
    i = int(0.34 * SR); out[i:i + n] += prato[: len(out) - i].astype(np.float32)
    return out


def tiro():
    n = int(1.2 * SR); tt = np.arange(n) / SR
    return (np.tanh(3 * (hp(rng.normal(0, 1, n), 800) * np.exp(-tt / 0.015) + lp(rng.normal(0, 1, n), 300) * np.exp(-tt / 0.15))) * 0.8).astype(np.float32)


def veneno():
    """acorde dissonante sombrio (trítono) com sino grave"""
    out = np.zeros((int(2.6 * SR), 2), np.float32)
    for f, g in ((110.0, 0.5), (155.56, 0.4), (233.08, 0.25)):
        n = int(2.4 * SR); tt = np.arange(n) / SR
        v = lp(saw(f, n), 1200) * np.exp(-tt / 0.9) * adsr(n, 0.02, 0.4)
        add(out, v.astype(np.float32), 0, g)
    return out


def main():
    end = T
    sc = {k: L[k]["start"] for k in TL["order"]}
    # ---- música: The Entertainer, em fonógrafo, com a fita entortando e perdendo rotação
    mus = entertainer(bpm=98, inicio_comp=0, dur=end + 4)
    taxa = np.ones(len(mus))
    t = np.arange(len(mus)) / SR
    a, b = M["aluc"] - 0.2, L["hicks2"]["end"] + 0.4                    # Hicks alucinando: a música entorta
    w = np.clip((t - a) / 0.4, 0, 1) * np.clip((b - t) / 0.4, 0, 1)
    taxa += w * 0.09 * np.sin(2 * np.pi * 0.9 * (t - a))
    c0, c1 = M["cochilo"] + 0.15, M["quarto"] - 0.1                     # cochilo: perde rotação... e volta
    p = np.clip((t - c0) / (c1 - c0), 0, 1)
    taxa *= np.where((t >= c0) & (t < c1), 1 - 0.75 * np.sin(np.pi * p) ** 0.8, 1.0)
    mus = deformar(mus, taxa)[: int((end + 0.5) * SR)]
    mus = fonografo(mus)
    env = env_points([(0, 0.9), (REW[0], 0.9), (REW[0] + 0.05, 0.08), (REW[1], 0.08), (REW[1] + 0.3, 0.85),
                      (M["vaia"] - 0.05, 0.85), (M["vaia"], 0.0), (L["lorz2"]["end"] + 0.2, 0.0), (L["hicks"]["start"] - 0.1, 0.8),
                      (L["fecho"]["end"], 0.95), (sc["cta"] - 0.1, 0.9), (sc["cta"] + 0.3, 0.7), (end, 0.85)], len(mus))
    music = np.zeros((N, 2), np.float32)
    music[: min(N, len(mus))] = (mus * env[:, None])[:N]
    # sob o "veneno" do Hicks e no disco arranhado a música para; volta em seguida
    music = reverb(music, make_ir(1.6, 0.012), 0.25)

    sfx = np.zeros((N + SR * 6, 2), np.float32)
    add(sfx, multidao(end), 0, 0.03)
    add(sfx, buzina(), M["carro_hook"] + 0.32, 0.12, pan=0.3); add(sfx, motor(1.6), M["carro_hook"] - 0.2, 0.08, pan=-0.2)
    add(sfx, veneno(), M["veneno_hook"] - 0.05, 0.1)
    add(sfx, rewind(REW[1] - REW[0] + 0.15), REW[0] - 0.05, 0.22)
    add(sfx, tiro(), REW[1] + 0.02, 0.09)
    add(sfx, flash(), sc["contexto"] - 0.15, 0.08)
    add(sfx, multidao(4.0, anima=0.5), sc["contexto"], 0.06)
    add(sfx, whoosh(1.2, 200, 3000), M["calor"] - 0.1, 0.05)
    add(sfx, motor(2.6), M["poeira"] - 0.4, 0.1, pan=-0.4); add(sfx, whoosh(1.4, 150, 2000), M["poeira"], 0.06)
    add(sfx, flash(), M["sullivan"] - 0.2, 0.07)
    add(sfx, gota(), M["agua"] + 0.05, 0.1)
    add(sfx, flash(), M["lorz_nome"] - 0.15, 0.07)
    add(sfx, buzina(), M["carona"] + 0.25, 0.11, pan=0.25); add(sfx, motor(3.2), M["carona"], 0.1, pan=0.2)
    add(sfx, multidao(3.0, anima=1.0), M["cruzou"], 0.12)
    add(sfx, aplausos(2.6), M["aplauso"] - 0.4, 0.12)
    add(sfx, risco_disco(), M["vaia"] - 0.05, 0.14); add(sfx, vaia(1.6), M["vaia"] + 0.25, 0.09)
    add(sfx, flash(), M["hicks"] - 0.15, 0.07)
    add(sfx, veneno(), M["estricnina"] - 0.05, 0.1)
    add(sfx, whoosh(1.6, 300, 5000), M["aluc"] - 0.1, 0.06)
    add(sfx, flash(), M["carvajal"] - 0.15, 0.07)
    add(sfx, dados(), M["dados"] + 0.2, 0.12, pan=-0.2)
    add(sfx, mordida(), M["macas"] + 0.25, 0.1)
    add(sfx, bell(1318.5, 1.6), M["quarto"] + 0.05, 0.05); add(sfx, blip(1568, 0.15), M["quarto"] + 0.25, 0.05)
    add(sfx, whoosh(0.8, 300, 4000), M["cachorro"] - 0.1, 0.07)
    for k, f in enumerate((233.08, 220.0, 207.65, 196.0)):            # "que pena": tuba descendente bem leve
        nn = int((0.28 if k < 3 else 0.7) * SR); tt = np.arange(nn) / SR
        add(sfx, (lp(saw(f / 2, nn), 700) * adsr(nn, 0.02, 0.08)).astype(np.float32), M["metade"] + 0.8 + k * 0.3, 0.05)
    add(sfx, prensa(), M["boston"] - 0.1, 0.12); add(sfx, prensa(), M["boston"] + 0.12, 0.08)
    add(sfx, badumtss(), L["fecho"]["end"] + 0.12, 0.13)
    add(sfx, blip(1568, 0.2), Wt("cta", 0) + 0.6, 0.18)
    add(sfx, bell(2093, 1.5), Wt("cta", 0) + 0.63, 0.06)
    add(sfx, whoosh(0.7, 200, 3000), T - 0.7, 0.12)
    sfx = sfx[:N]
    sfx = reverb(sfx, make_ir(1.8, 0.015, seed=3), 0.3)

    wavfile.write(B / "musica.wav", SR, (np.clip(music, -1, 1) * 32767).astype(np.int16))
    wavfile.write(B / "sfx.wav", SR, (np.clip(sfx, -1, 1) * 32767).astype(np.int16))
    irv = make_ir(1.1, 0.012, damp=(7000, 2200), seed=7)
    wavfile.write(B / "ir_voz.wav", SR, (irv / np.abs(irv).max() * 0.9 * 32767).astype(np.int16))
    print("musica.wav, sfx.wav e ir_voz.wav prontos", T, "s")


if __name__ == "__main__":
    main()
