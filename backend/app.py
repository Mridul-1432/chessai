import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Flask, jsonify, request
from flask_cors import CORS
from routes.chess_routes import chess_routes
from routes.auth_routes import auth_routes
from routes.game_history_routes import game_history_routes
from database.db_config import get_db_connection

app = Flask(__name__)
CORS(app)

# Register blueprints
app.register_blueprint(chess_routes)
app.register_blueprint(auth_routes)
app.register_blueprint(game_history_routes)


@app.get('/health')
def health():
    return jsonify({'status': 'ok', 'engine': 'Stockfish 17+ ready'})


@app.get('/admin/db')
def admin_db():
    """
    Simple browser-based DB viewer.
    Open http://127.0.0.1:5000/admin/db in any browser.
    ?table=games  or  ?table=users  to switch tables.
    """
    table = request.args.get('table', 'users')
    allowed = {'users', 'games'}
    if table not in allowed:
        table = 'users'

    conn = get_db_connection()
    cur = conn.cursor()

    # get column names
    cur.execute(f"PRAGMA table_info({table})")
    cols = [row['name'] for row in cur.fetchall()]

    # get rows
    cur.execute(f"SELECT * FROM {table} ORDER BY id DESC LIMIT 200")
    rows = [dict(r) for r in cur.fetchall()]

    # summary counts
    cur.execute("SELECT COUNT(*) as u FROM users")
    user_count = cur.fetchone()['u']
    cur.execute("SELECT COUNT(*) as g FROM games")
    game_count = cur.fetchone()['g']

    conn.close()

    # hide password_hash from display
    if 'password_hash' in cols:
        ph_idx = cols.index('password_hash')
        cols[ph_idx] = 'password_hash (hidden)'
        for r in rows:
            r['password_hash'] = '••••••••'
            r['password_hash (hidden)'] = '••••••••'

    # Build HTML
    other = 'games' if table == 'users' else 'users'
    rows_html = ''
    for r in rows:
        cells = ''.join(f'<td>{r.get(c, "")}</td>' for c in cols)
        rows_html += f'<tr>{cells}</tr>'

    header_cells = ''.join(f'<th>{c}</th>' for c in cols)

    html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Chess Arena — DB Admin</title>
<style>
  body {{ font-family: monospace; background: #0d1117; color: #e6edf3; margin: 0; padding: 20px; }}
  h1 {{ color: #58a6ff; }} h2 {{ color: #8b949e; margin-top:0; }}
  .tabs {{ margin-bottom: 16px; }}
  .tabs a {{
    display: inline-block; padding: 8px 20px; border-radius: 6px 6px 0 0;
    background: #21262d; color: #8b949e; text-decoration: none; margin-right: 4px;
  }}
  .tabs a.active {{ background: #1f6feb; color: #fff; }}
  table {{ border-collapse: collapse; width: 100%; font-size: 13px; }}
  th {{ background: #161b22; color: #58a6ff; padding: 8px 12px; text-align: left; border-bottom: 2px solid #30363d; }}
  td {{ padding: 7px 12px; border-bottom: 1px solid #21262d; max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  tr:hover td {{ background: #161b22; }}
  .badge {{ display:inline-block; padding:2px 10px; border-radius:12px; font-size:12px; font-weight:bold; }}
  .win  {{ background:#1a4731; color:#3fb950; }}
  .loss {{ background:#4b1c1c; color:#f85149; }}
  .draw {{ background:#2d2e1f; color:#d29922; }}
  .pill {{ background:#21262d; padding: 4px 14px; border-radius: 20px; display:inline-block; margin-right:8px; }}
  .meta {{ margin-bottom: 18px; }}
</style>
</head>
<body>
<h1>♟️ Chess Arena — Database Admin</h1>
<div class="meta">
  <span class="pill">👤 Users: <b>{user_count}</b></span>
  <span class="pill">🎮 Games: <b>{game_count}</b></span>
</div>
<div class="tabs">
  <a href="/admin/db?table=users" class="{'active' if table=='users' else ''}">👤 Users</a>
  <a href="/admin/db?table=games" class="{'active' if table=='games' else ''}">🎮 Games</a>
</div>
<h2>Table: <code>{table}</code> — {len(rows)} rows</h2>
<table>
  <thead><tr>{header_cells}</tr></thead>
  <tbody>{rows_html}</tbody>
</table>
</body>
</html>"""
    return html, 200, {'Content-Type': 'text/html; charset=utf-8'}


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)

