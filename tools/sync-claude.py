#!/usr/bin/env python3
"""Prepara a cópia diária: banco da Vercel (Supabase) -> site hospedado no Claude.

O site do Claude não consegue ler o Supabase (a página só carrega arquivos dela mesma),
então quem copia é o Claude, uma vez por dia. Este script:
  1. baixa todos os blocos da tabela `league` do Supabase (só leitura, chave pública);
  2. troca os links de imagens do Supabase Storage por `assets/sb/<arquivo>`;
  3. baixa as imagens para OUT/img/ (para publicar no artefato as que faltarem);
  4. grava OUT/<chave>.json com o conteúdo de cada bloco e OUT/manifest.json
     (claudeSeen[<chave>] = `at` em ms da última edição do Claude já importada na Vercel).

Uso: python3 -I tools/sync-claude.py OUT_DIR
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = open(os.path.join(ROOT, 'config.js'), encoding='utf-8').read()
URL = re.search(r"supabaseUrl:\s*'([^']+)'", cfg).group(1)
KEY = re.search(r"supabaseAnonKey:\s*'([^']+)'", cfg).group(1)
# só os blocos que o site usa (ignora backups)
SITE_KEYS = ['results', 'fantasy', 'track', 'news', 'newsAuto', 'teams', 'links', 'sponsors', 'media', 'dates']
STORAGE = re.compile(re.escape(URL) + r'/storage/v1/object/public/midia/img/([A-Za-z0-9._-]+)')

out = sys.argv[1]
os.makedirs(os.path.join(out, 'img'), exist_ok=True)
req = urllib.request.Request(URL + '/rest/v1/league?select=key,data,at', headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY})
rows = json.load(urllib.request.urlopen(req, timeout=60))
manifest = {'keys': {}, 'images': [], 'claudeSeen': next((r['data'] for r in rows if r['key'] == 'claudeSeen'), {})}
imgs = set()
for r in rows:
    if r['key'] not in SITE_KEYS:
        continue
    raw = json.dumps(r['data'], ensure_ascii=False)
    imgs |= set(STORAGE.findall(raw))
    data = json.loads(STORAGE.sub(r'assets/sb/\1', raw))
    with open(os.path.join(out, r['key'] + '.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)
    manifest['keys'][r['key']] = r['at']
for name in sorted(imgs):
    dst = os.path.join(out, 'img', name)
    if not os.path.exists(dst):
        urllib.request.urlretrieve(URL + '/storage/v1/object/public/midia/img/' + name, dst)
    manifest['images'].append(name)
with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump(manifest, f, ensure_ascii=False, indent=1)
print(json.dumps({'keys': list(manifest['keys']), 'images': len(manifest['images']), 'out': out}))
