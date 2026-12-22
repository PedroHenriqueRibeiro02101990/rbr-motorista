"""Gera a narração no seu PC com voz neural em português do Brasil e monta o vídeo.
Voz: edge-tts (as vozes de leitura do Microsoft Edge). Não pede conta nem chave.
ATENÇÃO: o TEXTO do roteiro (e só ele) é enviado ao serviço de voz da Microsoft pela internet para virar áudio.
O roteiro não tem dado de cliente, motorista, preço nem senha.
Uso: python narrar.py [voz]    (padrão pt-BR-AntonioNeural; outras: pt-BR-FranciscaNeural, pt-BR-ThalitaMultilingualNeural)"""
import asyncio, json, os, sys
import edge_tts
import montar

aqui = os.path.dirname(os.path.abspath(__file__))
voz = sys.argv[1] if len(sys.argv) > 1 else 'pt-BR-AntonioNeural'
textos = json.load(open(os.path.join(aqui, 'roteiro.json'), encoding='utf-8'))
audios = os.path.join(aqui, 'saida', 'audios'); os.makedirs(audios, exist_ok=True)

async def gerar():
    for i, t in enumerate(textos):
        await edge_tts.Communicate(t, voz, rate='-4%').save(os.path.join(audios, f'{i}.mp3'))
        print('fala', i + 1, 'de', len(textos))

asyncio.run(gerar())
montar.main(os.path.join(aqui, 'cenas'), audios, 'mp3', os.path.join(aqui, 'saida', 'video-novo-tms.mp4'), os.path.join(aqui, 'saida', 'legenda.srt'))
