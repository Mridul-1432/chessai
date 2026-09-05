from flask import Blueprint, request, jsonify
from database.db_config import get_db_connection

game_history_routes = Blueprint('game_history_routes', __name__, url_prefix='/chess')


def _get_tokens():
    from routes.auth_routes import ACTIVE_TOKENS
    return ACTIVE_TOKENS


def _auth_user(req):
    header = req.headers.get('Authorization', '')
    token = header.replace('Bearer ', '').strip() if header else req.args.get('token', '')
    tokens = _get_tokens()
    return tokens.get(token), token


@game_history_routes.post('/save-game')
def save_game():
    """
    Save a completed game to the games table.
    Required body field: result ('win'|'loss'|'draw')
    Optional: opponent, game_mode, difficulty, player_color, result_reason,
              moves_pgn, total_moves, duration_seconds, rating_before,
              rating_after, rating_change, accuracy_white, accuracy_black
    """
    user_id, _ = _auth_user(request)
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json(silent=True) or {}
    result = data.get('result', '')
    if result not in ('win', 'loss', 'draw'):
        return jsonify({'error': "result must be 'win', 'loss', or 'draw'"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        sql = (
            'INSERT INTO games ('
            '   user_id, opponent, game_mode, difficulty, player_color,'
            '   result, result_reason, moves_pgn, total_moves,'
            '   duration_seconds, rating_before, rating_after, rating_change,'
            '   accuracy_white, accuracy_black'
            ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        )
        params = (
            user_id,
            data.get('opponent', 'Stockfish AI'),
            data.get('game_mode', 'ai'),
            data.get('difficulty', 'medium'),
            data.get('player_color', 'white'),
            result,
            data.get('result_reason', ''),
            data.get('moves_pgn', ''),
            int(data.get('total_moves', 0)),
            int(data.get('duration_seconds', 0)),
            int(data.get('rating_before', 1200)),
            int(data.get('rating_after', 1200)),
            int(data.get('rating_change', 0)),
            float(data.get('accuracy_white', 0.0)),
            float(data.get('accuracy_black', 0.0)),
        )
        cursor.execute(sql, params)
        conn.commit()
        game_id = cursor.lastrowid
        return jsonify({'status': 'ok', 'game_id': game_id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()


@game_history_routes.get('/history')
def get_history():
    """Return the authenticated user's game history (paginated)."""
    user_id, _ = _auth_user(request)
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401

    limit  = min(int(request.args.get('limit', 20)), 100)
    offset = int(request.args.get('offset', 0))

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            'SELECT id, opponent, game_mode, difficulty, player_color,'
            '       result, result_reason, total_moves, duration_seconds,'
            '       rating_before, rating_after, rating_change,'
            '       accuracy_white, accuracy_black, played_at'
            ' FROM games WHERE user_id = ?'
            ' ORDER BY played_at DESC LIMIT ? OFFSET ?',
            (user_id, limit, offset)
        )
        rows = cursor.fetchall()

        cursor.execute(
            'SELECT COUNT(*) as total,'
            "       SUM(CASE WHEN result='win'  THEN 1 ELSE 0 END) as wins,"
            "       SUM(CASE WHEN result='loss' THEN 1 ELSE 0 END) as losses,"
            "       SUM(CASE WHEN result='draw' THEN 1 ELSE 0 END) as draws,"
            '       AVG(accuracy_white) as avg_acc_white,'
            '       AVG(accuracy_black) as avg_acc_black'
            ' FROM games WHERE user_id = ?',
            (user_id,)
        )
        summary = dict(cursor.fetchone())

        return jsonify({
            'status': 'ok',
            'summary': summary,
            'games': [dict(r) for r in rows],
            'limit': limit,
            'offset': offset,
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()


@game_history_routes.get('/history/<int:game_id>')
def get_game_detail(game_id):
    """Return full detail of a single game including the PGN move string."""
    user_id, _ = _auth_user(request)
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            'SELECT * FROM games WHERE id = ? AND user_id = ?',
            (game_id, user_id)
        )
        row = cursor.fetchone()
        if not row:
            return jsonify({'error': 'Game not found'}), 404
        return jsonify({'status': 'ok', 'game': dict(row)})
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()
