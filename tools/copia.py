#!/usr/bin/env python3
"""Gera a cópia do site para a Vercel a partir do banco do site do Claude.

O site do Claude é o principal: o painel grava na coleção `league` do banco dele. A Vercel não
consegue ler esse banco, então uma tarefa automática roda este script e publica o resultado.

Uso: python3 -I tools/copia.py BANCO [PASTA_DE_IMAGENS [COPIA_CLAUDE]]
  BANCO             arquivo salvo por db_list (coleção league, as_file): um documento JSON por linha
  PASTA_DE_IMAGENS  originais das imagens novas (nome do arquivo em assets/sb/, ou o id de /_blob/<id>)
  COPIA_CLAUDE      onde gravar o copia.json do site do Claude, para quem abre sem entrar na conta. Ele usa as
                    imagens originais que já estão lá, porque o site do Claude aceita só 512 arquivos; só as
                    imagens /_blob/ viram assets/sb/b-*.webp, e essas precisam ser publicadas junto

Grava copia.json e as imagens que faltarem em assets/sb/*.webp. Se faltar o original de alguma imagem,
não grava o copia.json: lista o que falta em "faltam" e sai com código 2. Baixe e rode de novo.
"""
import json, os, re, sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_KEYS = ['results', 'fantasy', 'track', 'news', 'newsAuto', 'teams', 'links', 'sponsors', 'media', 'dates']
IMG = re.compile(r'^(?:assets/sb/([\w.-]+)\.(png|jpe?g|webp|gif)|/_blob/([\w-]+))$')


def to_webp(orig, dst):
    im = Image.open(orig)
    im = im.convert('RGBA' if 'A' in im.mode or 'transparency' in im.info else 'RGB')
    dst = os.path.join(ROOT, dst)
    im.save(dst + '.tmp', 'WEBP', quality=86)
    os.replace(dst + '.tmp', dst)


def main():
    src = sys.argv[1]
    imgs = sys.argv[2] if len(sys.argv) > 2 else ''
    league, at = {}, 0
    with open(src, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line.startswith('{'):
                continue
            doc = json.loads(line)
            data = doc.get('data')
            if doc.get('id') in SITE_KEYS and isinstance(data, dict) and 'data' in data:
                league[doc['id']] = data['data']
                at = max(at, int(data.get('at') or 0))
    if not league.get('teams') or not league.get('results'):
        sys.exit('ERRO: o banco veio sem equipes ou sem resultados. Nada foi gravado.')

    new, missing = {}, {}

    def fix(v, claude=False):
        if isinstance(v, list):
            return [fix(x, claude) for x in v]
        if isinstance(v, dict):
            return {k: fix(x, claude) for k, x in v.items()}
        m = IMG.match(v) if isinstance(v, str) else None
        if not m or (claude and m.group(1)):
            return v
        name = m.group(1) or 'b-' + m.group(3)
        dst = f'assets/sb/{name}.webp'
        if dst not in new and not os.path.exists(os.path.join(ROOT, dst)):
            orig = os.path.join(imgs, f'{m.group(1)}.{m.group(2)}' if m.group(1) else m.group(3))
            if imgs and os.path.exists(orig):
                new[dst] = orig
            else:
                missing[v] = True
        return dst

    orig = {k: fix(league[k], True) for k in SITE_KEYS if k in league}
    league = {k: fix(league[k]) for k in SITE_KEYS if k in league}
    if missing:
        print(json.dumps({'faltam': sorted(missing)}, indent=1))
        sys.exit(2)
    os.makedirs(os.path.join(ROOT, 'assets/sb'), exist_ok=True)
    with ThreadPoolExecutor() as ex:
        list(ex.map(to_webp, new.values(), new))
    saidas = [(os.path.join(ROOT, 'copia.json'), league)]
    if len(sys.argv) > 3:
        saidas.append((sys.argv[3], orig))
    for path, dados in saidas:
        with open(path, 'w', encoding='utf-8') as f:
            json.dump({'v': 1, 'at': at, 'league': dados}, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
    print(json.dumps({'blocos': list(league), 'imagens_novas': sorted(new), 'at': at}, ensure_ascii=False))


main()
