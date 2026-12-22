"""Junta as cenas mudas (cenas/0.mp4 ...) com a narração (um arquivo de áudio por cena) em um MP4 só.
Uso: python montar.py <pasta_das_cenas> <pasta_dos_audios> <extensão_do_áudio> <saida.mp4> [legenda.srt]
Se a fala de uma cena for mais longa que a cena, o último quadro fica parado até a fala acabar."""
import json, os, re, shutil, subprocess, sys

def ffmpeg_exe():
    exe = shutil.which('ffmpeg')
    if exe: return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

FF = ffmpeg_exe()

def duracao(arq):
    r = subprocess.run([FF, '-i', arq], capture_output=True, text=True)
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])

def srt_t(s):
    h, s = divmod(s, 3600); m, s = divmod(s, 60)
    return f'{int(h):02d}:{int(m):02d}:{s:06.3f}'.replace('.', ',')

def main(cenas, audios, ext, saida, srt=None):
    aqui = os.path.dirname(os.path.abspath(__file__))
    textos = json.load(open(os.path.join(aqui, 'roteiro.json'), encoding='utf-8'))
    tmp = os.path.join(os.path.dirname(os.path.abspath(saida)), '_tmp_montar'); os.makedirs(tmp, exist_ok=True)
    lista, legendas, t = [], [], 0.0
    for i, texto in enumerate(textos):
        v, a = os.path.join(cenas, f'{i}.mp4'), os.path.join(audios, f'{i}.{ext}')
        dv, da = duracao(v), duracao(a)
        alvo = max(dv, da + 0.9)
        seg = os.path.join(tmp, f'seg{i}.mp4')
        subprocess.run([FF, '-y', '-v', 'error', '-i', v, '-i', a,
                        '-vf', f'tpad=stop_mode=clone:stop_duration={max(0, alvo - dv):.2f},fps=25,format=yuv420p',
                        '-af', 'apad,aresample=44100', '-t', f'{alvo:.2f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
                        '-c:a', 'aac', '-ar', '44100', '-ac', '1', seg], check=True)
        lista.append(f"file '{seg.replace(os.sep, '/')}'")
        legendas.append((t + 0.3, t + 0.3 + da, texto)); t += alvo
    open(os.path.join(tmp, 'lista.txt'), 'w', encoding='utf-8').write('\n'.join(lista))
    subprocess.run([FF, '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', os.path.join(tmp, 'lista.txt'), '-c', 'copy', saida], check=True)
    if srt:
        with open(srt, 'w', encoding='utf-8') as f:
            for k, (a, b, x) in enumerate(legendas, 1):
                f.write(f'{k}\n{srt_t(a)} --> {srt_t(b)}\n{x}\n\n')
    shutil.rmtree(tmp, ignore_errors=True)
    print('Pronto:', saida, f'({t:.0f} s)')

if __name__ == '__main__':
    main(*sys.argv[1:6])
