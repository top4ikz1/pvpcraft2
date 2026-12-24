"""
The sound studio: cuts, cleans and layers recordings into the game's sounds. Nothing here makes a sound of its own; every
layer is a recording of a real thing (CREDITS.md names each one). numpy and an ffmpeg to read and write files.
"""
import os
import subprocess
import numpy as np

SR = 48000
FF = os.environ.get('FFMPEG', 'ffmpeg')
SRC = '.'
_cache = {}


def load(name):
    """A recording, mono, 48 kHz. `name` is folder/file without its ending."""
    if name not in _cache:
        d, b = os.path.split(os.path.join(SRC, name))
        hit = sorted(f for f in os.listdir(d) if os.path.splitext(f)[0] == b or f.startswith(b + '.mp3'))
        if not hit:
            raise SystemExit(f'no recording {name}')
        r = subprocess.run([FF, '-v', 'quiet', '-i', os.path.join(d, hit[0]), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
        x = np.frombuffer(r.stdout, np.float32).astype(np.float64)
        _cache[name] = x / max(1e-9, np.abs(x).max())
    return _cache[name].copy()


def env(x, ms=2):
    w = int(SR * ms / 1000)
    n = max(1, len(x) // w)
    return np.sqrt((np.pad(x, (0, max(0, n * w - len(x))))[:n * w].reshape(n, w) ** 2).mean(1) + 1e-14)


def start_of(x, how):
    """Sample where it begins: 'on' the first thing heard, 'hit' just before the loudest blow lands."""
    e = env(x)
    db = 20 * np.log10(e / e.max())
    i = int(np.argmax(db > (-26 if how == 'on' else -7)))
    if how == 'hit':  # back to the foot of that rise
        while i > 0 and db[i - 1] > -22 and db[i - 1] < db[i]:
            i -= 1
    return max(0, i * int(SR * 0.002) - int(SR * 0.001))


def eq(x, hp=0, lp=0, order=2, shelf=0, at=3000, peak=None):
    n = 1 << int(np.ceil(np.log2(len(x) + SR // 10)))
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-6
    g = np.ones_like(f)
    if hp:
        g /= np.sqrt(1 + (hp / f) ** (2 * order))
    if lp:
        g /= np.sqrt(1 + (f / lp) ** (2 * order))
    if shelf:
        k = 10 ** (shelf / 20)
        g *= (1 + k * (f / at) ** 2) / (1 + (f / at) ** 2)
    if peak:
        f0, db, q = peak
        g *= 1 + (10 ** (db / 20) - 1) / (1 + (q * (f / f0 - f0 / f)) ** 2)
    return np.fft.irfft(X * g, n)[:len(x)]


def clean(x, amount=1.0):
    """Takes the hiss and the room out: every band under twice the quietest moments of the recording goes."""
    N, H = 1024, 256
    w = np.hanning(N)
    y = np.pad(x, (N, N * 2))
    k = 1 + (len(y) - N) // H
    F = np.stack([np.fft.rfft(y[i * H:i * H + N] * w) for i in range(k)])
    M = np.abs(F)
    e = M.sum(1)
    live = e > e.max() * 1e-5
    q = M[live][e[live] <= np.percentile(e[live], 15)]
    noise = q.mean(0) if len(q) else M.min(0)
    g = np.clip((M - noise * 2.2 * amount) / (M + 1e-12), 0.02, 1)
    g[1:-1] = (g[:-2] + g[1:-1] * 2 + g[2:]) / 4
    out = np.zeros(len(y))
    norm = np.zeros(len(y)) + 1e-9
    for i in range(k):
        out[i * H:i * H + N] += np.fft.irfft(F[i] * g[i], N) * w
        norm[i * H:i * H + N] += w * w
    return (out / norm)[N:N + len(x)]


def pitch(x, semis):
    r = 2 ** (semis / 12)
    if semis > 0:
        x = eq(x, lp=SR / 2 / r * 0.9, order=6)
    return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)


def fade(x, inn=0.4, out=30):
    a, b = max(1, int(SR * inn / 1000)), min(len(x), max(1, int(SR * out / 1000)))
    x = x.copy()
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def layer(name, gain=0, at=0, cut=None, semis=0, hp=0, lp=0, shelf=0, peak=None, how='hit', skip=0, dirty=False, out=None, decay=0, rev=False):
    """One recording: from its attack (`skip` ms later), `cut` ms long, `at` ms into the sound."""
    x = load(name)
    if not dirty:
        x = clean(x)
    if semis:
        x = pitch(x, semis)
    s = start_of(x, how) + int(SR * skip / 1000)
    x = x[s:s + int(SR * (cut or 3000) / 1000)]
    if hp or lp or shelf or peak:
        x = eq(x, hp, lp, shelf=shelf, peak=peak)
    if decay:  # dies away faster: `decay` ms to a tenth
        x = x * 10 ** (-np.arange(len(x)) / (SR * decay / 1000))
    if rev:
        x = x[::-1]
    x = fade(x, out=out if out is not None else min(60, len(x) / SR * 1000 * 0.45))
    x = x / max(1e-9, np.abs(x).max()) * 10 ** (gain / 20)
    return np.concatenate([np.zeros(int(SR * at / 1000)), x])


def loud(x):
    """How loud it seems, in dB: the loudest 60 ms, weighted as the ear does."""
    y = eq(x, hp=120, order=1, shelf=4, at=1800)
    w = min(len(y), int(SR * 0.06))
    c = np.cumsum(np.concatenate([[0], y ** 2]))
    return 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12)


def mix(level, *layers, drive=0, hp=35, lp=0, shelf=0, tail=None):
    """Layers together, brought to a loudness; `drive` rounds off the peaks, which makes a blow feel closer."""
    n = max(len(a) for a in layers)
    x = np.zeros(n)
    for a in layers:
        x[:len(a)] += a
    x = eq(x, hp=hp, lp=lp, shelf=shelf)
    if drive:
        x = x / np.abs(x).max()
        k = 10 ** (drive / 20)
        x = np.tanh(x * k) / np.tanh(k)
    if tail:
        x = fade(x[:int(SR * tail / 1000)], out=tail * 0.4)
    x = x * 10 ** ((level - loud(x)) / 20)
    p = np.abs(x).max()
    if p > 0.8:  # the loudest peak stays under -1 dB, softly
        t = 0.6
        a = np.abs(x)
        x = np.sign(x) * np.where(a > t, t + (0.89 - t) * np.tanh((a - t) / (0.89 - t)), a)
    # silence at the end goes
    e = env(x)
    last = len(e) - int(np.argmax(e[::-1] > 10 ** (-62 / 20))) + 2
    return fade(x[:last * int(SR * 0.002)], out=8)


def note(name, have, want, **o):
    """An instrument's recording, moved from the note it has to the one wanted (MIDI numbers)."""
    return layer(name, semis=want - have, dirty=True, **o)
