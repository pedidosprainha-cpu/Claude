#!/usr/bin/env bash
# Gera o vídeo do zero: narração -> linha do tempo -> trilha/efeitos -> animação -> mixagem -> capa -> controle de qualidade.
# Requisitos: python3 (edge-tts, numpy, scipy, pillow, mido), node 18+ (npm install), ffmpeg.
# A checagem da narração e do arquivo final usa faster-whisper (aponte VOZ_QC para o python desse ambiente).
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
[ -f build/tts/falas.json ] && [ "${REGERAR_VOZ:-0}" != "1" ] || python3 src/tts.py
[ -n "${VOZ_QC:-}" ] && "$VOZ_QC" src/qc_voz.py
python3 src/timeline.py
python3 src/audio.py
node src/render.js --qc
node src/render.js
python3 src/mix.py
node src/render.js --capa
[ -n "${VOZ_QC:-}" ] && "$VOZ_QC" src/qc.py
