"""Junta as cenas mudas (cenas/0.mp4 ...) com a narração em um MP4 só.
Narração pode vir de duas formas:
  1) uma PASTA com um áudio por cena, nomeados 0, 1, 2 ... (mp3, m4a, ogg ou wav);
  2) UM ÚNICO arquivo (gravado no celular, m4a/ogg/mp3/wav) com todas as cenas, com uma pausa de ~2 s entre elas.
Cada cena dura o que o vídeo dela dura ou o que a fala dura, o que for maior (o último quadro fica parado).
Se existir musica.mp3 ao lado deste arquivo, entra baixinha por baixo da voz.
Uso: python montar.py <pasta_das_cenas> <pasta_ou_arquivo_de_audio> <saida.mp4> [legenda.srt]"""
import glob, json, os, re, shutil, subprocess, sys

def ffmpeg_exe():
    exe = shutil.which('ffmpeg')
    if exe: return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

FF = ffmpeg_exe()
VEL = float(os.environ.get('VELOCIDADE', '1.0'))  # 1.08 = voz 8% mais rápida, mesmo tom
PAUSA = float(os.environ.get('PAUSA', '0.9'))
AQUI = os.path.dirname(os.path.abspath(__file__))

def run(*a): subprocess.run([FF, '-y', '-v', 'error', *a], check=True)

def duracao(arq):
    r = subprocess.run([FF, '-i', arq], capture_output=True, text=True)
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])

def srt_t(s):
    h, s = divmod(s, 3600); m, s = divmod(s, 60)
    return f'{int(h):02d}:{int(m):02d}:{s:06.3f}'.replace('.', ',')

def fonte():
    for f in ('C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(f): return f.replace(':', r'\:')
    return None

def titulo_filtro(texto, tmp, i, altura=1080):
    f = fonte()
    if not texto or not f: return ''
    vert = altura > 1300  # vídeo em pé (celular): título bem maior
    tam, borda, marg, base = (68, 26, 60, 330) if vert else (34, 16, 60, 96)
    arq = os.path.join(tmp, f't{i}.txt'); open(arq, 'w', encoding='utf-8').write(texto)
    return (f",drawtext=fontfile='{f}':textfile='{arq.replace(os.sep, '/').replace(':', r'\:')}':fontsize={tam}:fontcolor=white:"
            f"box=1:boxcolor=0x2563EB@0.92:boxborderw={borda}:x={marg}:y=h-{base}:enable='between(t,0.6,5.0)'")

def achar(pasta, i):
    for e in ('mp3', 'm4a', 'ogg', 'wav', 'opus', 'aac'):
        p = os.path.join(pasta, f'{i}.{e}')
        if os.path.exists(p): return p
    raise SystemExit(f'Falta o áudio da cena {i} em {pasta}')

def dividir(arq, textos, tmp):
    """Corta um áudio único nos N-1 maiores silêncios; se não achar, divide pelo tamanho do texto."""
    n, total = len(textos), duracao(arq)
    r = subprocess.run([FF, '-i', arq, '-af', 'silencedetect=noise=-33dB:d=0.7', '-f', 'null', '-'], capture_output=True, text=True)
    ini = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', r.stderr)]
    fim = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', r.stderr)]
    gaps = [((a + b) / 2, b - a) for a, b in zip(ini, fim) if 1.0 < (a + b) / 2 < total - 1.0]
    if len(gaps) >= n - 1:
        cortes = sorted(x[0] for x in sorted(gaps, key=lambda g: -g[1])[:n - 1])
    else:
        print('Aviso: não achei pausas suficientes; dividi pelo tamanho do texto.')
        pesos = [len(t) for t in textos]; acc, cortes = 0, []
        for p in pesos[:-1]:
            acc += p; cortes.append(total * acc / sum(pesos))
    pontos = [0] + cortes + [total]
    saidas = []
    for i in range(n):
        s = os.path.join(tmp, f'a{i}.wav')
        run('-ss', f'{pontos[i]:.2f}', '-t', f'{pontos[i+1]-pontos[i]:.2f}', '-i', arq, '-af', 'silenceremove=start_periods=1:start_threshold=-35dB,areverse,silenceremove=start_periods=1:start_threshold=-35dB,areverse', '-ac', '1', '-ar', '44100', s)
        saidas.append(s)
    return saidas

def main(cenas, audio, saida, srt=None):
    roteiro = json.load(open(os.environ.get('ROTEIRO') or os.path.join(AQUI, 'roteiro.json'), encoding='utf-8')); textos = [x['texto'] for x in roteiro]
    tmp = os.path.join(os.path.dirname(os.path.abspath(saida)), '_tmp_montar'); os.makedirs(tmp, exist_ok=True)
    auds = dividir(audio, textos, tmp) if os.path.isfile(audio) else [achar(audio, i) for i in range(len(textos))]
    lista, legendas, t = [], [], 0.0
    for i, texto in enumerate(textos):
        v = os.path.join(cenas, f'{i}.mp4')
        dv, da = duracao(v), duracao(auds[i]) / VEL
        alvo = max(dv, da + PAUSA)
        ALT = int(re.search(r'(\d+)x(\d+)', subprocess.run([FF, '-i', v], capture_output=True, text=True).stderr.split('Video:')[1])[2])
        CORTE = int(os.environ.get('CORTE_RODAPE', '54' if ALT > 1300 else '26'))  # tira a faixa "Prévia, dados inventados" das gravações
        seg = os.path.join(tmp, f'seg{i}.mp4')
        run('-i', v, '-i', auds[i], '-vf', (f'crop=iw:ih-{CORTE}:0:0,pad=iw:ih+{CORTE}:0:0:white,' if CORTE else '') + f'tpad=stop_mode=clone:stop_duration={max(0, alvo - dv):.2f},fps=25' + titulo_filtro(roteiro[i].get('titulo'), tmp, i, ALT) + ',format=yuv420p',
            '-af', (f'atempo={VEL},' if VEL != 1 else '') + 'apad,aresample=44100', '-t', f'{alvo:.2f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
            '-c:a', 'aac', '-ar', '44100', '-ac', '1', seg)
        lista.append(f"file '{seg.replace(os.sep, '/')}'")
        legendas.append((t + 0.3, t + 0.3 + da, texto)); t += alvo
    open(os.path.join(tmp, 'lista.txt'), 'w', encoding='utf-8').write('\n'.join(lista))
    mudo = os.path.join(tmp, 'tudo.mp4')
    run('-f', 'concat', '-safe', '0', '-i', os.path.join(tmp, 'lista.txt'), '-c', 'copy', mudo)
    musica = os.path.join(AQUI, 'musica.mp3')
    if os.path.exists(musica):
        run('-i', mudo, '-stream_loop', '-1', '-i', musica, '-filter_complex',
            f'[1:a]volume=0.14,afade=t=in:d=2,afade=t=out:st={t-3:.1f}:d=3[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]',
            '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-t', f'{t:.2f}', saida)
    else:
        shutil.copy(mudo, saida)
    if srt:
        with open(srt, 'w', encoding='utf-8') as f:
            for k, (a, b, x) in enumerate(legendas, 1):
                f.write(f'{k}\n{srt_t(a)} --> {srt_t(b)}\n{x}\n\n')
    shutil.rmtree(tmp, ignore_errors=True)
    print('Pronto:', saida, f'({t:.0f} s)')

if __name__ == '__main__':
    main(*sys.argv[1:5])
