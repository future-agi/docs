import pathlib, sys, urllib.request, json
root = pathlib.Path(sys.argv[1]); base = sys.argv[2]; out = sys.argv[3]
rows = []
for f in sorted((root / 'src/pages/docs/api').rglob('*.mdx')):
    rel = f.relative_to(root / 'src/pages').as_posix()[:-4]
    route = '/' + (rel[:-6] if rel.endswith('/index') else rel) + '/'
    src = f.read_text()
    try:
        with urllib.request.urlopen(base + route, timeout=300) as r:
            status, html = r.status, r.read().decode('utf-8', 'replace')
    except Exception as e:
        status, html = getattr(e, 'code', 0), ''
    problems = []
    if status != 200: problems.append(f'status {status}')
    if 'name="X-Api-Key"' in src and html.count('Keys page') < 2: problems.append('Keys page text missing')
    if 'under Settings' in html: problems.append('says under Settings')
    if 'app.futureagi.com/dashboard/keys' not in html and 'name="X-Api-Key"' in src: problems.append('no Keys page link')
    rows.append({'route': route, 'status': status, 'problems': problems})
bad = [r for r in rows if r['problems']]
json.dump({'pages': len(rows), 'bad': len(bad), 'rows': rows}, open(out, 'w'), indent=1)
print(f'{len(rows)} pages, {len(bad)} with problems'); [print(r) for r in bad[:20]]
