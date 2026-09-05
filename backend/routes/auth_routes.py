import secrets
import sqlite3
from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from database.db_config import get_db_connection

auth_routes = Blueprint('auth_routes', __name__, url_prefix='/auth')

# In-memory token store: token -> user_id
ACTIVE_TOKENS = {}


@auth_routes.post('/register')
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    display_name = (data.get('display_name') or username).strip()

    if not username or len(username) < 3:
        return jsonify({'error': 'Username must be at least 3 characters long.'}), 400

    if not email or '@' not in email:
        return jsonify({'error': 'Please enter a valid email address.'}), 400

    if not password or len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters long.'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT id FROM users WHERE username = ? OR email = ?", (username, email))
        existing = cursor.fetchone()
        if existing:
            return jsonify({'error': 'Username or email already registered.'}), 409

        password_hash = generate_password_hash(password)
        cursor.execute("""
            INSERT INTO users (username, email, password_hash, display_name, rating, wins, losses, draws)
            VALUES (?, ?, ?, ?, 1200, 0, 0, 0)
        """, (username, email, password_hash, display_name))
        conn.commit()
        user_id = cursor.lastrowid

        token = secrets.token_hex(24)
        ACTIVE_TOKENS[token] = user_id

        user_data = {
            'id': user_id,
            'username': username,
            'display_name': display_name,
            'email': email,
            'rating': 1200,
            'wins': 0,
            'losses': 0,
            'draws': 0
        }
        return jsonify({'status': 'ok', 'token': token, 'user': user_data})

    except Exception as exc:
        return jsonify({'error': f"Failed to register: {str(exc)}"}), 500
    finally:
        conn.close()


@auth_routes.post('/login')
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get('username_or_email') or '').strip()
    password = data.get('password') or ''

    if not identifier or not password:
        return jsonify({'error': 'Username/email and password are required.'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT id, username, email, password_hash, display_name, rating, wins, losses, draws
            FROM users
            WHERE username = ? OR email = ?
        """, (identifier, identifier.lower()))
        user = cursor.fetchone()

        if not user or not check_password_hash(user['password_hash'], password):
            return jsonify({'error': 'Invalid credentials. Please verify username and password.'}), 401

        token = secrets.token_hex(24)
        ACTIVE_TOKENS[token] = user['id']

        user_data = {
            'id': user['id'],
            'username': user['username'],
            'display_name': user['display_name'] or user['username'],
            'email': user['email'],
            'rating': user['rating'],
            'wins': user['wins'],
            'losses': user['losses'],
            'draws': user['draws']
        }
        return jsonify({'status': 'ok', 'token': token, 'user': user_data})

    except Exception as exc:
        return jsonify({'error': f"Login failed: {str(exc)}"}), 500
    finally:
        conn.close()


@auth_routes.get('/me')
def get_me():
    auth_header = request.headers.get('Authorization', '')
    token = auth_header.replace('Bearer ', '').strip() if auth_header else request.args.get('token')

    if not token or token not in ACTIVE_TOKENS:
        return jsonify({'error': 'Unauthorized'}), 401

    user_id = ACTIVE_TOKENS[token]
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            SELECT id, username, email, display_name, rating, wins, losses, draws
            FROM users WHERE id = ?
        """, (user_id,))
        user = cursor.fetchone()
        if not user:
            return jsonify({'error': 'User not found'}), 404

        return jsonify({
            'status': 'ok',
            'user': {
                'id': user['id'],
                'username': user['username'],
                'display_name': user['display_name'] or user['username'],
                'email': user['email'],
                'rating': user['rating'],
                'wins': user['wins'],
                'losses': user['losses'],
                'draws': user['draws']
            }
        })
    finally:
        conn.close()


@auth_routes.post('/update-stats')
def update_stats():
    auth_header = request.headers.get('Authorization', '')
    token = auth_header.replace('Bearer ', '').strip() if auth_header else request.args.get('token')

    if not token or token not in ACTIVE_TOKENS:
        return jsonify({'error': 'Unauthorized'}), 401

    user_id = ACTIVE_TOKENS[token]
    data = request.get_json(silent=True) or {}
    result = data.get('result')  # 'win', 'loss', 'draw'

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        if result == 'win':
            cursor.execute("UPDATE users SET wins = wins + 1, rating = rating + 15 WHERE id = ?", (user_id,))
        elif result == 'loss':
            cursor.execute("UPDATE users SET losses = losses + 1, rating = MAX(400, rating - 12) WHERE id = ?", (user_id,))
        elif result == 'draw':
            cursor.execute("UPDATE users SET draws = draws + 1 WHERE id = ?", (user_id,))
        elif 'wins' in data or 'losses' in data or 'draws' in data:
            cursor.execute("""
                UPDATE users
                SET wins = COALESCE(?, wins),
                    losses = COALESCE(?, losses),
                    draws = COALESCE(?, draws),
                    rating = COALESCE(?, rating)
                WHERE id = ?
            """, (data.get('wins'), data.get('losses'), data.get('draws'), data.get('rating'), user_id))
        conn.commit()

        cursor.execute("SELECT id, username, email, display_name, rating, wins, losses, draws FROM users WHERE id = ?", (user_id,))
        updated = cursor.fetchone()
        user_data = {
            'id': updated['id'],
            'username': updated['username'],
            'display_name': updated['display_name'] or updated['username'],
            'email': updated['email'],
            'rating': updated['rating'],
            'wins': updated['wins'],
            'losses': updated['losses'],
            'draws': updated['draws']
        }
        return jsonify({
            'status': 'ok',
            'stats': user_data,
            'user': user_data
        })
    finally:
        conn.close()
