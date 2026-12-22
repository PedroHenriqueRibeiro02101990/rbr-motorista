"""Gera uma amostra de ~10 s da narração com 3 vozes do Edge, para você escolher. Cria a pasta amostra\\ e abre ela."""
import asyncio, json, os
import edge_tts

aqui = os.path.dirname(os.path.abspath(__file__))
texto = json.load(open(os.path.join(aqui, 'roteiro.json'), encoding='utf-8'))[0]['fala']
vozes = {'1-antonio': 'pt-BR-AntonioNeural', '2-francisca': 'pt-BR-FranciscaNeural', '3-thalita': 'pt-BR-ThalitaMultilingualNeural'}
pasta = os.path.join(aqui, 'amostra'); os.makedirs(pasta, exist_ok=True)

async def main():
    for nome, v in vozes.items():
        await edge_tts.Communicate(texto, v, rate='+6%', pitch='+2Hz').save(os.path.join(pasta, f'{nome}.mp3'))
        print('ok', nome)
asyncio.run(main())
os.startfile(pasta) if hasattr(os, 'startfile') else None
