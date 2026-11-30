"""Controle de qualidade do arquivo final. Cada item tem um critério objetivo de aprovação.

Vídeo:  resolução, quadros por segundo, nº de quadros, duração, tamanho do arquivo, codecs, faststart,
        quadros pretos (blackdetect) e imagem congelada (freezedetect).
Áudio:  loudness integrado, pico verdadeiro, saturação, diferença de duração áudio × vídeo,
        voz começando logo no início, voz × fundo na faixa da fala (janelas de 0,2 s com voz).
Sincronia: o Whisper marca as palavras no áudio FINAL (com trilha e efeitos) e cada palavra é comparada
        com o instante em que a legenda a destaca.
Também junta os resultados da narração (qc_voz.json) e do layout (qc_layout.json) e escreve QC.md.

Uso: <python com faster-whisper> src/qc.py   (termina com código 1 se algo reprovar)
"""
import json, re, subprocess, sys, unicodedata, difflib
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "build"
VIDEO = ROOT / "output" / "video-12-a-maratona-mais-absurda.mp4"
R = []


def item(grupo, nome, ok, valor, criterio):
    R.append({"grupo": grupo, "item": nome, "ok": bool(ok), "valor": valor, "criterio": criterio})
    print(f"{'OK ' if ok else 'XX '} [{grupo}] {nome}: {valor}  (critério: {criterio})")


def ffprobe(*args):
    return subprocess.run(["ffprobe", "-v", "error", *args, str(VIDEO)], capture_output=True, text=True).stdout


def main():
    tl = json.loads((B / "timeline.json").read_text())
    # ---------------- vídeo
    info = json.loads(ffprobe("-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels:format=duration,size", "-of", "json"))
    v = next(s for s in info["streams"] if s["codec_type"] == "video"); a = next(s for s in info["streams"] if s["codec_type"] == "audio")
    dur = float(info["format"]["duration"]); size = int(info["format"]["size"]) / 1e6
    item("vídeo", "resolução", (v["width"], v["height"]) == (1080, 1920), f"{v['width']}×{v['height']}", "1080×1920")
    item("vídeo", "quadros por segundo", v["r_frame_rate"] == "30/1", v["r_frame_rate"], "30/1")
    item("vídeo", "nº de quadros", int(v["nb_frames"]) == tl["frames"], v["nb_frames"], f"= {tl['frames']} da linha do tempo")
    item("vídeo", "duração", abs(dur - tl["total"]) < 0.1, f"{dur:.2f} s", f"≈ {tl['total']:.2f} s")
    item("vídeo", "codecs", v["codec_name"] == "h264" and v["pix_fmt"] == "yuv420p" and a["codec_name"] == "aac", f"{v['codec_name']}/{v['pix_fmt']} + {a['codec_name']}", "h264 yuv420p + aac")
    item("vídeo", "tamanho do arquivo", size < 60, f"{size:.1f} MB", "< 60 MB (GitHub aceita até 100)")
    head = VIDEO.read_bytes()[:4096]
    item("vídeo", "faststart (moov no início)", head.find(b"moov") != -1 and (head.find(b"mdat") == -1 or head.find(b"moov") < head.find(b"mdat")), "sim" if b"moov" in head else "não", "moov antes de mdat")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(VIDEO), "-vf", "blackdetect=d=0.15:pix_th=0.06,freezedetect=n=0.002:d=2.0", "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    pretos = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", r)
    item("vídeo", "quadros pretos", not pretos, f"{len(pretos)} trechos {pretos[:3]}", "nenhum trecho preto ≥ 0,15 s")
    congel = re.findall(r"freeze_start: ([\d.]+)", r)
    item("vídeo", "imagem congelada", not congel, f"{len(congel)} trechos {congel[:3]}", "nenhum trecho parado ≥ 2 s")
    # ---------------- áudio
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(VIDEO), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1]); TP = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
    item("áudio", "loudness integrado", abs(I + 14) <= 0.5, f"{I:.1f} LUFS", "−14 ± 0,5 LUFS")
    item("áudio", "pico verdadeiro", TP <= -1.0, f"{TP:.1f} dBTP", "≤ −1,0 dBTP")
    wav = B / "qc_final.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(VIDEO), "-ac", "2", "-ar", "48000", str(wav)], check=True)
    sr, x = wavfile.read(wav); x = x.astype(np.float64) / 32768
    clip = int((np.abs(x) > 0.999).sum())
    item("áudio", "saturação (amostras no limite)", clip == 0, clip, "0")
    adur = len(x) / sr
    item("áudio", "duração áudio × vídeo", abs(adur - dur) < 0.05, f"{(adur - dur) * 1000:+.0f} ms", "|Δ| < 50 ms")
    item("áudio", "voz começa", tl["lines"]["hook"]["start"] < 0.3, f"{tl['lines']['hook']['start']:.2f} s", "< 0,3 s (gancho imediato)")
    # voz × fundo na faixa da fala (mesmo grafo da mixagem, separando os ramos)
    sys.path.insert(0, str(ROOT / "src")); import mix
    g = mix.GRAPH.replace("[v][vrev][m][s]amix=inputs=4:normalize=0:duration=first[mix]",
                          "[v][vrev]amix=inputs=2:normalize=0:duration=first[vo];[m][s]amix=inputs=2:normalize=0:duration=first[bg]")
    ins = ["-i", str(B / "voz.wav"), "-i", str(B / "musica.wav"), "-i", str(B / "sfx.wav"), "-i", str(B / "ir_voz.wav")]
    subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", g, "-map", "[vo]", str(B / "qc_vo.wav"), "-map", "[bg]", str(B / "qc_bg.wav")], check=True)
    sos = butter(4, [300, 4000], btype="band", fs=48000, output="sos")
    vo = sosfiltfilt(sos, wavfile.read(B / "qc_vo.wav")[1].astype(np.float64).mean(1)); bg = sosfiltfilt(sos, wavfile.read(B / "qc_bg.wav")[1].astype(np.float64).mean(1))
    n = int(0.2 * 48000); k = min(len(vo), len(bg)) // n
    db = lambda s: 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9)
    V = np.array([db(vo[i * n:(i + 1) * n]) for i in range(k)]); G = np.array([db(bg[i * n:(i + 1) * n]) for i in range(k)])
    fala = V > V.max() - 15; d = (V - G)[fala]
    item("áudio", "voz × fundo (mediana)", np.median(d) >= 12, f"{np.median(d):.1f} dB", "≥ 12 dB na faixa 300–4000 Hz")
    item("áudio", "voz × fundo (5% piores janelas)", np.percentile(d, 5) >= 3, f"{np.percentile(d, 5):.1f} dB", "≥ 3 dB")
    piores = [(round(i * 0.2, 1), round(float((V - G)[i]), 1)) for i in np.argsort(np.where(fala, V - G, 99))[:5]]
    # ---------------- sincronia das legendas (Whisper no áudio final)
    from faster_whisper import WhisperModel
    import librosa
    wm = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8")
    y16, _ = librosa.load(wav, sr=16000, mono=True)
    segs, _ = wm.transcribe(y16, language="pt", beam_size=5, word_timestamps=True)
    rec = [(w.word, w.start) for s in segs for w in s.words]
    norm = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode())
    leg = [(tok["txt"], tok["t0"]) for p in tl["pages"] for tok in p["toks"] for _ in [0]]
    sm = difflib.SequenceMatcher(a=[norm(t) for t, _ in leg], b=[norm(w) for w, _ in rec], autojunk=False)
    dif = [rec[blk.b + i][1] - leg[blk.a + i][1] for blk in sm.get_matching_blocks() for i in range(blk.size)]
    dif = np.array(dif)
    item("sincronia", "palavras conferidas", len(dif) >= 0.85 * len(leg), f"{len(dif)} de {len(leg)}", "≥ 85% das palavras casadas")
    item("sincronia", "atraso mediano legenda × fala", abs(np.median(dif)) <= 0.08, f"{np.median(dif) * 1000:+.0f} ms", "|mediana| ≤ 80 ms")
    item("sincronia", "95% das palavras", np.percentile(np.abs(dif), 95) <= 0.25, f"≤ {np.percentile(np.abs(dif), 95) * 1000:.0f} ms", "≤ 250 ms")
    # ---------------- narração e layout (etapas anteriores)
    qv = json.loads((B / "qc_voz.json").read_text())
    item("narração", "falas sem erro de palavra/nome", all(f["ok"] for f in qv), f"{sum(f['ok'] for f in qv)} de {len(qv)}", "todas")
    ql = json.loads((B / "qc_layout.json").read_text())
    item("layout", "textos fora das zonas seguras", not ql["fora"], f"{len(ql['fora'])} ocorrências em {len(ql['textos'])} textos", "0")
    ok = all(x["ok"] for x in R)
    linhas = ["# Controle de qualidade — vídeo 12", "", f"Resultado: **{'APROVADO' if ok else 'REPROVADO'}** ({sum(x['ok'] for x in R)} de {len(R)} itens)", "",
              "| Grupo | Item | Valor | Critério | |", "|---|---|---|---|---|"]
    linhas += [f"| {x['grupo']} | {x['item']} | {x['valor']} | {x['criterio']} | {'✅' if x['ok'] else '❌'} |" for x in R]
    linhas += ["", f"Janelas de fala com menos folga sobre o fundo (s, dB): {piores}", "",
               "Narração: cada fala foi transcrita pelo Whisper e comparada palavra por palavra com o roteiro (`build/qc_voz.json`).",
               "Layout: todos os textos de 1 a cada 3 quadros foram medidos contra as zonas da interface do TikTok (`node src/render.js --qc`)."]
    (ROOT / "QC.md").write_text("\n".join(linhas) + "\n")
    (B / "qc_final.json").write_text(json.dumps(R, ensure_ascii=False, indent=1))
    print("RESULTADO:", "APROVADO" if ok else "REPROVADO")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
