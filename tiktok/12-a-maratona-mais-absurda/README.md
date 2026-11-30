# História #2 — "A maratona mais absurda da história"

A maratona olímpica de 1904, em St. Louis, nos Estados Unidos:

- **O calor e a poeira:** mais de 30 °C, estradas de terra e carros levantando poeira.
- **A água:** o organizador, James E. Sullivan, queria estudar a "desidratação proposital", e havia um só ponto oficial de água em 40 km.
- **Fred Lorz:** teve cãibra perto da milha 9 e pegou carona num carro. Voltou a correr, cruzou a linha em primeiro e foi aplaudido como campeão, até descobrirem a carona.
- **Thomas Hicks:** ficou com o ouro depois de receber clara de ovo, conhaque e estricnina (veneno de rato, usado em dose pequena como estimulante). Chegou alucinando e praticamente carregado.
- **Félix Carvajal:** o cubano perdeu o dinheiro num jogo de dados, segundo os relatos. Chegou de carona, correu de calça e sapato, comeu maçãs podres, tirou um cochilo e ainda terminou em 4º.
- **Len Tau:** saiu da rota fugindo de um cachorro.
- **Quem terminou:** metade dos corredores nem chegou ao fim.
- **Depois:** Lorz foi banido, pediu desculpas e, em 1905, venceu a Maratona de Boston.

| Item | Valor |
|---|---|
| Arquivo final | `output/video-12-a-maratona-mais-absurda.mp4` |
| Capa | `output/capa.png` |
| Duração | ~81 s · 1080×1920 · 30 fps · −14 LUFS |
| Controle de qualidade | `QC.md` (gerado por `src/qc.py`) |

## Voz

A voz voltou a ser a original da série, pt-BR-AntonioNeural (Edge TTS), com direção de velocidade e tom por fala. Nomes estrangeiros têm um texto falado próprio no `roteiro.json` quando ajuda, como "Tômas Ríks" e "Bóston". "Saint Louis" e "Fred Lorz" ficaram com a grafia normal, porque os testes mostraram que soam melhor assim.

## Controle de qualidade

Cada etapa tem critério objetivo e reprova sozinha:

1. **Fatos.** Cada afirmação foi checada em pelo menos duas fontes, sempre que possível em fonte primária de 1904 e 1905 (tabela abaixo). Quando as fontes divergem, a narração usa a formulação que vale para todas.
2. **Narração** (`src/qc_voz.py`):
   - O Whisper transcreve cada fala gravada e a compara palavra por palavra com o roteiro.
   - Ele exige todos os nomes próprios reconhecidos. Para nomes estrangeiros, vale também o Whisper em inglês, porque o modelo em português troca "Lorz" por "Lourdes".
   - Nenhuma pausa interna pode passar de 0,9 s.
   - Essa etapa pegou três problemas, todos corrigidos:
     - "Fred Lorz?" com entonação de pergunta virava "Lourdes";
     - "Sêint Lúis" sem preposição virava "100 mil luz";
     - havia uma pausa de 1,0 s depois de uma frase.

   As pausas internas acima de 0,65 s agora são encurtadas para 0,55 s, com os tempos das palavras ajustados.
3. **Layout** (`node src/render.js --qc`):
   - O render mede a caixa de cada texto, etiqueta e legenda, já com rotação e escala, em 1 de cada 3 quadros.
   - Ele reprova o que cair atrás da interface do TikTok: abas do topo, nome e descrição embaixo, botões da direita.
   - As legendas da série subiram de y = 1545 para y = 1400 por causa disso.
   - A primeira rodada achou 5 textos invadindo os botões ou as bordas; a versão final tem 0.
4. **Imagem.** A revisão visual (um quadro a cada 2 s do arquivo final, mais quadros-chave em tamanho real) encontrou e corrigiu:
   - Fotos pequenas (o carro tem 450 px de largura) ficavam borradas em tela cheia. Elas agora aparecem como cópias impressas sobre a mesa do arquivo, sem ampliar demais.
   - Os círculos de destaque não apareciam: o `@napi-rs/canvas` não desenha elipse com ângulo inicial negativo, e o início do traço passou para a rotação. Nenhuma checagem automática pegaria isso.
   - As etiquetas de museu ficavam ilegíveis sobre o jornal claro e ganharam uma placa escura translúcida.
   - A data ficava ilegível sobre o céu claro da foto da Exposição e ganhou um fundo escuro suave.
   - O retrato de Hicks tinha uma faixa branca da página no topo, e o recorte foi refeito.
   - O placar "32 largaram, 14 terminaram" ficava pouco tempo na tela e agora fica mais.
5. **Arquivo final** (`src/qc.py`):
   - Vídeo: resolução, quadros por segundo, número de quadros, duração, codecs, faststart, tamanho, quadros pretos e imagem congelada.
   - Som: loudness, pico verdadeiro, saturação, sincronia entre áudio e vídeo, e voz × fundo na faixa da fala.
   - Sincronia das legendas: o Whisper marca as palavras no áudio final, com trilha e efeitos, e cada uma é comparada com o instante em que a legenda a destaca.

## Para publicar

**Legenda sugerida**

> A maratona mais absurda da história: o primeiro a chegar foi de carro 🚗 e o campeão correu com veneno de rato 🐀🏃 (Olimpíadas de 1904). Qual parte foi a mais absurda? 👇
>
> #historia #olimpiadas #maratona #curiosidades #vocesabia #corrida #esporte #fatoshistoricos #aprendanotiktok

- **Comentário fixado:** "Qual dos três foi o mais absurdo: Lorz, Hicks ou Carvajal? 👇"
- **Créditos na descrição** (já estão na tela): *Imagens: Spalding's Official Athletic Almanac 1905 (Internet Archive), Library of Congress (Chronicling America e estereografias) e Art Institute of Chicago, todos em domínio público ou CC0. Música: "The Entertainer", de Scott Joplin (1902, domínio público).*
- Ative o rótulo de conteúdo gerado por IA (narração sintética).

## Fontes e números

| Dado | Usado | Fontes |
|---|---|---|
| Data e lugar | 30/08/1904, St. Louis; largada às 15h03, dada por David R. Francis | Smithsonian (Karen Abbott, 2012/2024); foto "President Francis starting the Marathon Race", Spalding's Almanac 1905 |
| Calor e poeira | "mais de 30 °C" (~32 °C, 90 °F), estradas de terra, carros de juízes e médicos levantando poeira | Smithsonian; Wikipedia (Athletics at the 1904 Summer Olympics – Men's marathon) |
| Água | um só ponto **oficial** de água, na milha 12 (~km 19). Carvajal bebeu numa caixa-d'água na milha 6, de forma não oficial; por isso a narração diz "oficial" | Smithsonian; Wikipedia |
| Desidratação | Sullivan queria estudar a "desidratação proposital" | Smithsonian; Wikipedia |
| Distância | 24 milhas e 1.500 jardas (~40 km) | Wikipedia; Smithsonian (24,85 milhas) |
| Lorz | cãibra na milha 9 (~km 15), carona de cerca de 10 a 11 milhas (por isso "mais de 15 km"), cruzou em 1º, aplaudido; disse que era brincadeira | Smithsonian; Wikipedia (Frederick Lorz); St. Louis Republic 31/08/1904 ("New York man disqualified"); The Sun (NY) 31/08/1904 |
| Número de Lorz | nº 31. A legenda impressa do almanaque diz "31, Fred **Sorg**, Mohawk A.C.", um erro de impressão: Lorz era do Mohawk A.C. e não havia nenhum "Sorg" na prova | Spalding's Almanac 1905, p. 77 do escaneado; Olympic Museum (Google Arts & Culture): "Fred Lorz wore bib number 31" |
| Banimento e Boston | banido pela AAU, pediu desculpas, punição suspensa; venceu Boston em 19/04/1905, em 2h38min25s | Wikipedia (Frederick Lorz); New-York Tribune 20/04/1905 ("Lorz wins race") |
| Hicks | estricnina com clara de ovo; depois mais estricnina, clara e conhaque; alucinou e cruzou a linha praticamente carregado; vencedor em 3h28min53s | Smithsonian; ChemistryViews; Spalding's Almanac 1905 (resultado) |
| Estricnina | veneno de rato (pesticida); em dose pequena era usada como estimulante e era permitida na época | Comitê Olímpico Internacional (olympics.com); PopSci |
| Carvajal | "dizem" que perdeu o dinheiro num jogo de dados em Nova Orleans (*reportedly*); chegou de carona; correu de calça comprida e sapato; maçãs podres de um pomar, cólica, cochilo; 4º lugar | Smithsonian; Britannica; Spalding's Almanac 1905 (resultado oficial) |
| Len Tau | perseguido por um cachorro cerca de 1 milha (~1,6 km) para fora da rota; terminou em 9º | Smithsonian; Wikipedia |
| Quem terminou | 14 de 32 pelo resultado oficial. O jornal da época fala em 16 de 31; a narração diz "metade nem terminou", verdade nas duas contas | Olympedia; Wikipedia; St. Louis Republic 31/08/1904 |

## Imagens e licenças

| Arquivo | O que é | Fonte | Licença |
|---|---|---|---|
| `largada_1904`, `carro_1904`, `primeira_volta_1904`, `primeiros_1904`, `estrangeiros_1904`, `hicks_1904`, `sullivan_1904`, `resultado_maratona_1904` | fotos e o resultado impresso no *Spalding's Official Athletic Almanac for 1905* (ed. James E. Sullivan) | Internet Archive, `spoaa-1905` | Public Domain Mark |
| `st_louis_republic_1904`, `st_louis_republic_cabecalho` | *The St. Louis Republic*, 31/08/1904, primeira página | Library of Congress, Chronicling America (sn84020274) | domínio público |
| `tribune_1905_lorz` | *New-York Tribune*, 20/04/1905, "Lorz wins race" | Library of Congress, Chronicling America (sn83030214) | domínio público |
| `exposicao_1904` | estereografia "The main lagoon, central cascade, and Festival Hall", Louisiana Purchase Exposition, 1904 (H. C. White Co.) | Library of Congress, 2013649899 | sem restrições conhecidas |
| `cezanne_macas` | *The Basket of Apples*, Paul Cézanne, c. 1893 (ilustrativo) | Art Institute of Chicago, 111436 | CC0 |
| `jogo_de_dados` | *Men Playing a Game of Dice*, Mestre PVL, c. 1520 (ilustrativo) | Art Institute of Chicago, 267692 | CC0 |
| `musica/entertainer.mid` | "The Entertainer", Scott Joplin, 1902 (transcrição do Mutopia Project) | mutopiaproject.org | domínio público |
| rótulo de estricnina | desenho próprio, marcado como "rótulo ilustrativo" | — | — |

## Como regenerar

```bash
./build.sh                              # tudo (reaproveita a narração)
REGERAR_VOZ=1 ./build.sh                # refaz a narração após editar roteiro.json
VOZ_QC=../.venv-voz/bin/python ./build.sh   # com a checagem da narração e do arquivo final (faster-whisper)
node src/render.js --preview 3,40       # quadros de prévia em build/preview/
node src/render.js --qc                 # só a checagem de layout
```
