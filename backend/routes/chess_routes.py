from flask import Blueprint, request, jsonify
from utils.stockfish_engine import get_best_move, evaluate_position, get_hint, analyze_game

chess_routes = Blueprint('chess_routes', __name__, url_prefix='/chess')


@chess_routes.post('/get-move')
def get_move():
    data = request.get_json(silent=True) or {}
    fen = data.get('fen')
    level = data.get('level', 'medium')
    if not fen:
        return jsonify({'error': 'FEN string is required'}), 400
    try:
        move = get_best_move(fen, level)
        return jsonify({'best_move': move})
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/evaluate')
def evaluate():
    data = request.get_json(silent=True) or {}
    fen = data.get('fen')
    depth = data.get('depth', 10)
    if not fen:
        return jsonify({'error': 'FEN string is required'}), 400
    try:
        eval_result = evaluate_position(fen, depth=depth)
        return jsonify(eval_result)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/get-hint')
def hint():
    data = request.get_json(silent=True) or {}
    fen = data.get('fen')
    level = data.get('level', 'hard')
    if not fen:
        return jsonify({'error': 'FEN string is required'}), 400
    try:
        hint_result = get_hint(fen, level=level)
        return jsonify(hint_result)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/analyze-game')
def analyze():
    data = request.get_json(silent=True) or {}
    moves = data.get('moves', [])
    depth = data.get('depth', 10)
    try:
        report = analyze_game(moves, depth=depth)
        return jsonify(report)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


