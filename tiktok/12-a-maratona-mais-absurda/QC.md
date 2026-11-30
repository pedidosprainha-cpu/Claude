# Controle de qualidade — vídeo 12

Resultado: **APROVADO** (21 de 21 itens)

| Grupo | Item | Valor | Critério | |
|---|---|---|---|---|
| vídeo | resolução | 1080×1920 | 1080×1920 | ✅ |
| vídeo | quadros por segundo | 30/1 | 30/1 | ✅ |
| vídeo | nº de quadros | 2428 | = 2428 da linha do tempo | ✅ |
| vídeo | duração | 80.93 s | ≈ 80.92 s | ✅ |
| vídeo | codecs | h264/yuv420p + aac | h264 yuv420p + aac | ✅ |
| vídeo | tamanho do arquivo | 25.9 MB | < 60 MB (GitHub aceita até 100) | ✅ |
| vídeo | faststart (moov no início) | sim | moov antes de mdat | ✅ |
| vídeo | quadros pretos | 0 trechos [] | nenhum trecho preto ≥ 0,15 s | ✅ |
| vídeo | imagem congelada | 0 trechos [] | nenhum trecho parado ≥ 2 s | ✅ |
| áudio | loudness integrado | -14.0 LUFS | −14 ± 0,5 LUFS | ✅ |
| áudio | pico verdadeiro | -1.7 dBTP | ≤ −1,0 dBTP | ✅ |
| áudio | saturação (amostras no limite) | 0 | 0 | ✅ |
| áudio | duração áudio × vídeo | -37 ms | |Δ| < 50 ms | ✅ |
| áudio | voz começa | 0.10 s | < 0,3 s (gancho imediato) | ✅ |
| áudio | voz × fundo (mediana) | 16.2 dB | ≥ 12 dB na faixa 300–4000 Hz | ✅ |
| áudio | voz × fundo (5% piores janelas) | 4.7 dB | ≥ 3 dB | ✅ |
| sincronia | palavras conferidas | 206 de 214 | ≥ 85% das palavras casadas | ✅ |
| sincronia | atraso mediano legenda × fala | -2 ms | |mediana| ≤ 80 ms | ✅ |
| sincronia | 95% das palavras | ≤ 170 ms | ≤ 250 ms | ✅ |
| narração | falas sem erro de palavra/nome | 12 de 12 | todas | ✅ |
| layout | textos fora das zonas seguras | 0 ocorrências em 179 textos | 0 | ✅ |

Janelas de fala com menos folga sobre o fundo (s, dB): [(np.float64(54.2), -7.3), (np.float64(19.8), -4.1), (np.float64(7.0), -3.9), (np.float64(69.4), -1.5), (np.float64(57.0), -1.3)]

Narração: cada fala foi transcrita pelo Whisper e comparada palavra por palavra com o roteiro (`build/qc_voz.json`).
Layout: todos os textos de 1 a cada 3 quadros foram medidos contra as zonas da interface do TikTok (`node src/render.js --qc`).
