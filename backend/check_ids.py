import re

with open('frontend/index.html', encoding='utf-8') as f:
    html = f.read()

with open('frontend/script.js', encoding='utf-8') as f:
    js = f.read()

ids_in_js = set(re.findall(r"getElementById\(['\"](.*?)['\"]\)", js))
ids_in_html = set(re.findall(r"id=['\"](.*?)['\"]", html))

missing = ids_in_js - ids_in_html
print('Missing IDs in HTML:', missing)
