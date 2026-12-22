"""Gera a narração no PC com voz neural em português do Brasil (edge-tts) e monta o vídeo.
O TEXTO do roteiro (e só ele) vai ao serviço de voz da Microsoft; sem conta, sem chave. O roteiro não tem dado de cliente, motorista, preço nem senha.
Uso: python narrar.py [voz]    (padrão pt-BR-AntonioNeural)"""
import asyncio, json, os, sys
import edge_tts
import montar

aqui = os.path.dirname(os.path.abspath(__file__))
voz = sys.argv[1] if len(sys.argv) > 1 else 'pt-BR-AntonioNeural'
roteiro = json.load(open(os.path.join(aqui, 'roteiro.json'), encoding='utf-8'))
audios = os.path.join(aqui, 'saida', 'audios'); os.makedirs(audios, exist_ok=True)

async def gerar():
    for i, c in enumerate(roteiro):
        await edge_tts.Communicate(c['fala'], voz, rate='+6%', pitch='+2Hz').save(os.path.join(audios, f'{i}.mp3'))
        print('fala', i + 1, 'de', len(roteiro))

asyncio.run(gerar())
montar.main(os.path.join(aqui, 'cenas'), audios, os.path.join(aqui, 'saida', 'video-novo-tms.mp4'), os.path.join(aqui, 'saida', 'legenda.srt'))
