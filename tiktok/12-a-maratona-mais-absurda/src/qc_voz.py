"""Controle de qualidade da narração: o Whisper transcreve cada fala gravada e a transcrição é comparada,
palavra por palavra, com o texto do roteiro. Também confere nomes próprios, ritmo e pausas internas.

Requer faster-whisper (ambiente da voz; ver README). Saída: build/qc_voz.json e um relatório no terminal.
Termina com código 1 se alguma fala reprovar.
"""
import json, re, sys, unicodedata, difflib
from pathlib import Path
import numpy as np
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "build"
# grafias equivalentes (o Whisper escreve o que ouve; o roteiro usa a grafia certa)
EQUIV = {"st": "saint", "louis": "louis", "luis": "louis", "lois": "louis", "hicks": "hicks", "ricks": "hicks", "hiks": "hicks",
         "lorz": "lorz", "lorts": "lorz", "lortz": "lorz", "lords": "lorz", "loz": "lorz", "fred": "fred", "fredi": "fred",
         "thomas": "thomas", "tomas": "thomas", "1904": "1904", "mil": "mil", "pra": "pra", "para": "pra",
         "caimbra": "caibra", "15": "quinze", "30": "trinta", "40": "quarenta", "lohr": "lorz", "lohrs": "lorz"}
# nomes estrangeiros também são conferidos com o Whisper em inglês (o modelo em português troca nomes raros
# por palavras conhecidas, ex.: "Lorz" → "Lourdes"); o nome passa se uma das duas transcrições o reconhecer
NOMES = ["saint louis", "fred lorz", "thomas hicks", "felix carvajal", "estricnina", "boston", "1904"]
LIMITE_WER = 0.06       # no máximo ~1 palavra a cada 16
MAX_PAUSA = 0.9         # pausa interna máxima (s)


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    s = s.replace("mil novecentos e quatro", "1904").replace("dezenove zero quatro", "1904")
    w = re.sub(r"[^a-z0-9 ]", " ", s).split()
    return [EQUIV.get(x, x) for x in w]


def main():
    from faster_whisper import WhisperModel
    import librosa
    r = json.loads((ROOT / "roteiro.json").read_text())
    falas = {f["id"]: f for f in json.loads((B / "tts" / "falas.json").read_text())}
    wm = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8")
    rel, ok_geral = [], True
    for f in r["falas"]:
        y, _ = librosa.load(B / "tts" / f"{f['id']}.wav", sr=16000)
        segs, _ = wm.transcribe(y, language="pt", beam_size=5, word_timestamps=True)
        segs = list(segs)
        hyp = " ".join(s.text for s in segs).strip()
        ws = [w for s in segs for w in s.words]
        a, b = norm(f["texto"]), norm(hyp)
        sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
        erros = [(op, " ".join(a[i1:i2]), " ".join(b[j1:j2])) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal"]
        wer = sum(max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal") / len(a)
        nomes = [n for n in NOMES if " ".join(norm(n)) in " ".join(a)]
        nomes_ok = {n: " ".join(norm(n)) in " ".join(b) for n in nomes}
        if not all(nomes_ok.values()):
            segs_en, _ = wm.transcribe(y, language="en", beam_size=5)
            b_en = " ".join(norm(" ".join(s.text for s in segs_en)))
            nomes_ok = {n: v or " ".join(norm(n)) in b_en for n, v in nomes_ok.items()}
            erros = [e for e in erros if not any(e[1] and e[1] in " ".join(norm(n)) for n in nomes if nomes_ok[n])]
            wer_nomes = sum(len(e[1].split()) for e in [x for x in [(op, " ".join(a[i1:i2]), " ".join(b[j1:j2])) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal"]] if any(e[1] and e[1] in " ".join(norm(n)) for n in nomes if nomes_ok[n]))
            wer = max(0.0, wer - wer_nomes / len(a))
        pausas = [round(float(q.start - p.end), 2) for p, q in zip(ws, ws[1:])]
        fala_s = falas[f["id"]]["words"][-1]["t1"] - falas[f["id"]]["words"][0]["t0"]
        ppm = len(a) / fala_s * 60
        lp = float(np.mean([s.avg_logprob for s in segs]))
        ok = bool(wer <= LIMITE_WER and all(nomes_ok.values()) and (max(pausas) if pausas else 0) <= MAX_PAUSA)
        ok_geral &= ok
        rel.append({"id": f["id"], "ok": ok, "wer": round(wer, 3), "erros": erros, "nomes": nomes_ok, "maior_pausa": max(pausas) if pausas else 0,
                    "palavras_por_minuto": round(ppm), "confianca": round(lp, 3), "transcricao": hyp})
        print(f"{'OK ' if ok else 'XX '} {f['id']:9s} WER {wer:4.2f}  conf {lp:5.2f}  {ppm:4.0f} ppm  pausa máx {rel[-1]['maior_pausa']:.2f}s  nomes {nomes_ok}")
        if erros:
            print("      diferenças:", erros)
    (B / "qc_voz.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1))
    print("NARRAÇÃO:", "APROVADA" if ok_geral else "REPROVADA")
    sys.exit(0 if ok_geral else 1)


if __name__ == "__main__":
    main()
