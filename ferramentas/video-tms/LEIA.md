# Vídeo explicativo do novo TMS (voz no PC)

As cenas (`cenas/0.mp4` a `9.mp4`) são gravações da tela real do Gestor com dados inventados, sem som.
`roteiro.json` tem a fala de cada cena. `narrar.py` gera a voz (edge-tts, pt-BR) e `montar.py` junta tudo.

Saída: `saida/video-novo-tms.mp4` e `saida/legenda.srt`.
Para trocar a voz: `python narrar.py pt-BR-FranciscaNeural`.
Para gravar a própria voz: grave uma fala por cena, salve como `saida/audios/0.mp3` ... `9.mp3` e rode só `python -c "import montar;montar.main('cenas','saida/audios','mp3','saida/video-novo-tms.mp4','saida/legenda.srt')"`.
