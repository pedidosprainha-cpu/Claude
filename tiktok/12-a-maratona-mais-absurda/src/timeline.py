"""Linha do tempo do vídeo 12: falas, legendas palavra por palavra, rebobinar e marcos de imagem e som.

Saídas: build/timeline.json e build/voz.wav
"""
import json, math, re
from pathlib import Path
import numpy as np
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "build"
FPS, SR = 30, 48000

GAP = {"hook": 0.3, "hook2": 1.0, "contexto": 0.4, "agua": 0.4, "lorz": 0.35, "lorz2": 0.45, "hicks": 0.3, "hicks2": 0.5,
       "carvajal": 0.45, "resto": 0.5, "fecho": 0.9, "cta": 1.0}
FITA = None

# "/" separa as páginas de legenda; "{n}" junta n palavras faladas num só token; "_" vira espaço.
LEGENDA = {
    "hook": "Na maratona / mais absurda / da história, / o primeiro / a chegar / tinha ido / de carro... / e o campeão / correu com / veneno de rato / no corpo.",
    "hook2": "E isso nem / foi o mais / estranho.",
    "contexto": "Olimpíadas / de 1904, / em Saint Louis, / nos Estados / Unidos. / Mais de / trinta graus, / estrada / de terra, / e carros / jogando poeira / na cara / dos corredores.",
    "agua": "E o organizador / queria estudar / a desidratação: / em quarenta / quilômetros, / um só ponto / oficial de água.",
    "lorz": "Perto do / quilômetro 15, / o americano / Fred Lorz / teve cãibra / e pegou carona / num carro. / Desceu / bem depois, / voltou a correr... / e cruzou / a linha / em primeiro.",
    "lorz2": "Foi aplaudido / como campeão, / até descobrirem / a carona.",
    "hicks": "O ouro / ficou com / Thomas Hicks, / que no caminho / recebeu / clara de ovo, / conhaque / e estricnina: / veneno de rato, / usado em / dose pequena / como estimulante.",
    "hicks2": "Ele chegou / alucinando, / praticamente / carregado.",
    "carvajal": "O cubano / Félix Carvajal, / dizem, / perdeu o dinheiro / num jogo / de dados, / chegou de carona / e correu / de calça / e sapato. / No caminho, / comeu / maçãs podres, / passou mal, / tirou um cochilo... / e ainda / terminou / em quarto.",
    "resto": "Um sul-africano / saiu mais / de um quilômetro / da rota, / fugindo / de cachorro. / E metade / nem terminou.",
    "fecho": "Ah, e o / Fred Lorz / foi banido, / pediu desculpas... / e no ano / seguinte / venceu a / Maratona / de Boston. / Correndo, / dessa vez.",
    "cta": "Segue pra mais / curiosidades / aleatórias.",
}


def fita(x, words, k, v_end):
    """desacelera a fala a partir da palavra k (velocidade 1 → v_end), como fita perdendo rotação"""
    a = int(words[k]["t0"] * SR)
    rest = len(x) - a
    n_out = int(rest / ((1 + v_end) / 2)) + SR // 10
    s = 1 - (1 - v_end) * np.minimum(1, np.arange(n_out) / (rest / ((1 + v_end) / 2)))
    pos = a + np.concatenate([[0], np.cumsum(s)[:-1]])
    pos = pos[pos < len(x) - 1]
    y = np.concatenate([x[:a], np.interp(pos, np.arange(len(x)), x)]).astype(np.float32)
    remap = lambda ti: ti if ti * SR < a else (a + np.searchsorted(pos, ti * SR)) / SR
    new = [dict(w, t0=remap(w["t0"]), t1=remap(w["t1"])) for w in words]
    return y, new


def main():
    falas = json.loads((B / "tts" / "falas.json").read_text())
    clips = {}
    for f in falas:
        _, x = wavfile.read(B / "tts" / f"{f['id']}.wav")
        x = x.astype(np.float32) / 32768
        if FITA and f["id"] == FITA[0]:
            x, f["words"] = fita(x, f["words"], FITA[1], FITA[2])
        clips[f["id"]] = x
    lines, order, t = {}, [], 0.0
    for f in falas:
        lead = f["words"][0]["t0"]
        start = max(0.0, t - lead)
        words = [{"w": w["w"], "t0": round(start + w["t0"], 3), "t1": round(start + w["t1"], 3)} for w in f["words"]]
        lines[f["id"]] = {"clip": start, "start": words[0]["t0"], "end": words[-1]["t1"], "words": words}
        order.append(f["id"])
        t = words[-1]["t1"] + GAP[f["id"]]
    total = round(t, 3)
    L = lines

    pages = []
    for lid in order:
        words, wi = L[lid]["words"], 0
        for chunk in LEGENDA[lid].split("/"):
            toks = []
            for tok in chunk.split():
                m = re.match(r"^(.*)\{(\d+)\}$", tok)
                txt, n = (m.group(1), int(m.group(2))) if m else (tok, 1)
                ws = words[wi:wi + n]
                assert ws, (lid, tok)
                toks.append({"txt": txt.replace("_", " "), "t0": ws[0]["t0"], "t1": ws[-1]["t1"]})
                wi += n
            pages.append({"line": lid, "t0": toks[0]["t0"], "toks": toks})
        assert wi == len(words), (lid, wi, len(words))
    for i, p in enumerate(pages):
        nxt = pages[i + 1]["t0"] if i + 1 < len(pages) else total
        p["t1"] = min(nxt, p["toks"][-1]["t1"] + 0.6)

    rew = [L["hook2"]["end"] + 0.15, L["hook2"]["end"] + 0.9]
    W = lambda lid, i, k="t0": L[lid]["words"][i][k]
    marks = {  # instantes compartilhados por imagem (render.js) e som (audio.py)
        "carro_hook": W("hook", 13), "veneno_hook": W("hook", 19), "estranho": W("hook2", 6),
        "calor": W("contexto", 9), "poeira": W("contexto", 17), "sullivan": W("agua", 2), "agua": W("agua", 10),
        "lorz_nome": W("lorz", 6), "carona": W("lorz", 11), "desceu": W("lorz", 15), "cruzou": W("lorz", 22),
        "aplauso": W("lorz2", 1), "vaia": W("lorz2", 4),
        "hicks": W("hicks", 4), "ovo": W("hicks", 10), "conhaque": W("hicks", 13), "estricnina": W("hicks", 15), "aluc": W("hicks2", 2),
        "carvajal": W("carvajal", 2), "dados": W("carvajal", 8), "calca": W("carvajal", 16), "macas": W("carvajal", 23),
        "cochilo": W("carvajal", 28), "quarto": W("carvajal", 33),
        "cachorro": W("resto", 9), "metade": W("resto", 12),
        "banido": W("fecho", 6), "boston": W("fecho", 13), "correndo": W("fecho", 18),
    }
    n = int(math.ceil(total * FPS))
    tl = {"fps": FPS, "total": total, "frames": n, "order": order, "lines": lines, "pages": pages, "rew": rew, "marks": marks}
    (B / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False))

    voz = np.zeros(int((total + 2) * SR), np.float32)
    for lid in order:
        x = clips[lid]; s = int(round(L[lid]["clip"] * SR))
        voz[s:s + len(x)] += x[: len(voz) - s]
    wavfile.write(B / "voz.wav", SR, (np.clip(voz[: int(total * SR)], -1, 1) * 32767).astype(np.int16))
    print(f"duração: {total:.2f}s  quadros: {n}")
    for lid in order:
        print(f"  {lid:8s} {L[lid]['start']:6.2f} → {L[lid]['end']:6.2f}")


if __name__ == "__main__":
    main()
