# Vídeo de lançamento do novo TMS (voz no PC)

- `cenas/0.mp4` a `11.mp4`: gravações mudas da tela real do Gestor (demonstração, dados inventados).
- `roteiro.json`: texto de cada cena (`texto` para ler, `fala` com as siglas escritas como se fala). `roteiro-para-ler.md`: o mesmo para ler.
- `amostra.py`: gera 3 vozes de amostra (pasta `amostra\`). `narrar.py [voz]`: gera a narração com a voz escolhida e monta `saida\video-novo-tms.mp4`.
- `montar.py cenas <pasta ou arquivo de áudio> saida.mp4`: monta com narração de fora (mp3, m4a, ogg, wav). Pasta = um áudio por cena (0, 1, 2...). Arquivo único = todas as cenas seguidas, com ~2 s de pausa entre elas.
- `musica.mp3`: música própria (sintetizada), entra baixinha. Apague o arquivo para ficar sem música.
