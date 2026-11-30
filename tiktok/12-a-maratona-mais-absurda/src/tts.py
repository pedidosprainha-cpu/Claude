"""Gera a narração (uma faixa por fala) com marcação de tempo por palavra, na voz original da série
(pt-BR-AntonioNeural). Cada fala pode ter direção própria (velocidade e tom) e um texto falado
diferente do texto de legenda ("fala"), para nomes próprios soarem certos."""
import asyncio, json, ssl, subprocess, sys
from pathlib import Path
import edge_tts
from edge_tts import communicate

# O contêiner usa um proxy com CA própria; o edge-tts fixa o certifi, então
# trocamos o contexto SSL pelo bundle do ambiente quando ele existir.
CA = Path("/root/.ccr/ca-bundle.crt")
if CA.exists():
    communicate._SSL_CTX = ssl.create_default_context(cafile=str(CA))

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "build" / "tts"


def encurtar_pausas(wav, words, limite=0.65, nova=0.55, sr=48000):
    """pausas internas acima de `limite` s viram `nova` s (corte no meio do silêncio); ajusta os tempos"""
    from scipy.io import wavfile
    import numpy as np
    _, x = wavfile.read(wav)
    partes, desloc, ini, novas = [], 0.0, 0, []
    for i, w in enumerate(words):
        novas.append(dict(w, t0=round(w["t0"] - desloc, 3), t1=round(w["t1"] - desloc, 3)))
        if i + 1 < len(words):
            gap = words[i + 1]["t0"] - w["t1"]
            if gap > limite:
                corte = gap - nova
                meio = w["t1"] + gap / 2
                a, b = int((meio - corte / 2) * sr), int((meio + corte / 2) * sr)
                f = int(0.01 * sr)
                seg = x[ini:a].astype(np.float32)
                seg[-f:] *= np.linspace(1, 0, f)
                partes.append(seg); ini = b
                desloc += corte
    resto = x[ini:].astype(np.float32)
    if partes:
        f = int(0.01 * sr); resto[:f] *= np.linspace(0, 1, f)
    y = np.concatenate(partes + [resto]) if partes else x.astype(np.float32)
    wavfile.write(wav, sr, np.clip(y, -32768, 32767).astype(np.int16))
    return novas


async def falar(fala, voz, rate, pitch):
    mp3 = OUT / f"{fala['id']}.mp3"
    words = []
    c = edge_tts.Communicate(fala.get("fala", fala["texto"]), voz, rate=rate, pitch=pitch, boundary="WordBoundary")
    with open(mp3, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append({"w": ch["text"], "t0": ch["offset"] / 1e7,
                              "t1": (ch["offset"] + ch["duration"]) / 1e7})
    wav = OUT / f"{fala['id']}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3), "-ar", "48000", "-ac", "1", str(wav)], check=True)
    words = encurtar_pausas(wav, words)
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                         "-of", "csv=p=0", str(wav)]).decode())
    return {"id": fala["id"], "texto": fala["texto"], "dur": dur, "words": words}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    r = json.loads((ROOT / "roteiro.json").read_text())
    res = []
    for fala in r["falas"]:
        res.append(await falar(fala, r["voz"], fala.get("velocidade", r["velocidade"]), fala.get("tom", r["tom"])))
        print(f"{fala['id']:10s} {res[-1]['dur']:.2f}s  {len(res[-1]['words'])} palavras")
    (OUT / "falas.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    print("total fala:", round(sum(x["dur"] for x in res), 2), "s")


asyncio.run(main())
