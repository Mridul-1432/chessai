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


# ==========================================
# Continuous Evaluation-2 (CE-2): AIML Model
# ==========================================
import os
import joblib
import numpy as np
import chess
from utils.position_features import extract_position_features

MODEL_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'models', 'chess_outcome_model.joblib')
_model_bundle = None

def _get_model():
    global _model_bundle
    if _model_bundle is None and os.path.exists(MODEL_PATH):
        try:
            _model_bundle = joblib.load(MODEL_PATH)
        except Exception:
            _model_bundle = None
    return _model_bundle


@chess_routes.post('/predict-outcome')
def predict_outcome():
    """Predict match outcome probabilities using the selected CE-2 classifier."""
    data = request.get_json(silent=True) or {}
    white_rating = float(data.get('white_rating', 1500))
    black_rating = float(data.get('black_rating', 1500))
    # `turns` means plies observed so far for a live prediction, not the final
    # duration of the completed game used as the training target.
    turns = max(0, int(data.get('turns', 8)))
    if turns < 8:
        return jsonify({'error': 'At least 8 observed plies are required for an outcome estimate.'}), 400
    opening_ply = max(0, int(data.get('opening_ply', 8)))
    opening_eco = str(data.get('opening_eco', 'C50')).upper()
    fen = data.get('fen')

    bundle = _get_model()
    if bundle is not None:
        model = bundle['model']
        scaler = bundle['scaler']
        f_names = bundle['feature_names']
        dummy_cols = bundle.get('eco_columns') or bundle.get('dummy_cols', [])
        class_names = bundle.get('class_names') or ['Draw', 'White', 'Black']

        r_diff = white_rating - black_rating
        avg_r = (white_rating + black_rating) / 2.0
        elo_p = 1.0 / (1.0 + 10.0 ** (-r_diff / 400.0))
        t_log = np.log1p(turns)
        o_ratio = min(opening_ply, turns) / turns

        vec = {
            'rating_diff': r_diff,
            'avg_rating': avg_r,
            'elo_prob': elo_p,
            'turns_log': t_log,
            'opening_ratio': o_ratio
        }
        if bundle.get('position_features'):
            if not fen:
                return jsonify({'error': 'FEN is required for the position-aware outcome model.'}), 400
            try:
                board = chess.Board(fen)
                if not board.is_valid():
                    raise ValueError('The supplied FEN does not describe a valid position.')
                vec.update(extract_position_features(board))
            except (ValueError, TypeError) as exc:
                return jsonify({'error': f'Invalid FEN: {exc}'}), 400
        matched_eco = False
        for dcol in dummy_cols:
            target_eco = dcol.replace('eco_', '')
            if opening_eco == target_eco:
                vec[dcol] = 1.0
                matched_eco = True
            else:
                vec[dcol] = 0.0

        if not matched_eco and 'eco_Other' in dummy_cols:
            vec['eco_Other'] = 1.0

        row = np.array([[vec.get(c, 0.0) for c in f_names]])
        scaled_row = scaler.transform(row)
        probs = model.predict_proba(scaled_row)[0]
        pred_idx = int(model.predict(scaled_row)[0])

        prob_draw = round(float(probs[0]) * 100, 1)
        prob_white = round(float(probs[1]) * 100, 1)
        prob_black = round(float(probs[2]) * 100, 1)
        winner = class_names[pred_idx] if pred_idx < len(class_names) else 'White'
        confidence = round(float(probs[pred_idx]), 3)
    else:
        # Fallback Elo logistic curve if model file is generating
        diff = white_rating - black_rating
        p_white = 1.0 / (1.0 + 10.0 ** (-diff / 400.0))
        prob_draw = 10.0
        prob_white = round((p_white * 0.9) * 100, 1)
        prob_black = round(((1.0 - p_white) * 0.9) * 100, 1)
        winner = "White" if prob_white > prob_black else "Black"
        confidence = round(max(prob_white, prob_black) / 100.0, 3)

    return jsonify({
        'status': 'success',
        'win_probability': {
            'white': prob_white,
            'draw': prob_draw,
            'black': prob_black
        },
        'predicted_winner': winner,
        'confidence': confidence,
        'model_used': bundle.get('model_name', 'Trained CE-2 classifier') if bundle is not None else 'Elo Baseline Fallback'
    })


# =========================================================
# CE-2 ADVANCED FEATURE SUITE: 5 INTELLIGENT CAPABILITIES
# =========================================================
from utils.opening_recommender import get_opening_recommendations
from utils.player_clustering import classify_player_style
from utils.rl_qlearning_agent import get_qlearning_move
from utils.guess_the_move import get_puzzle, evaluate_guess
from utils.tilt_blunder_detector import analyze_blunder_risk


@chess_routes.route('/recommend-openings', methods=['GET', 'POST'])
def recommend_openings_route():
    """1. Opening Repertoire Recommender using Association Rules."""
    if request.method == 'POST':
        data = request.get_json(silent=True) or {}
    else:
        data = request.args
    rating = data.get('rating', 1500)
    color = data.get('color', 'white')
    eco = data.get('eco', None)
    try:
        recs = get_opening_recommendations(rating=rating, color=color, current_eco=eco)
        return jsonify(recs)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/player-archetype')
def player_archetype_route():
    """2. Player Style Clustering & Behavioral Profiling (K-Means)."""
    data = request.get_json(silent=True) or {}
    try:
        archetype_result = classify_player_style(data)
        return jsonify(archetype_result)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/rl-move')
def rl_move_route():
    """3. Reinforcement Learning Mini-Agent (Q-Learning / SARSA)."""
    data = request.get_json(silent=True) or {}
    fen = data.get('fen')
    if not fen:
        return jsonify({'error': 'FEN string is required'}), 400
    epsilon = float(data.get('epsilon', 0.05))
    try:
        result = get_qlearning_move(fen=fen, epsilon=epsilon)
        return jsonify(result)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.get('/guess-the-move/puzzle')
def guess_puzzle_route():
    """4a. Retrieve Grandmaster Tactical Puzzle."""
    puzzle_id = request.args.get('id')
    try:
        puzzle = get_puzzle(puzzle_id)
        return jsonify(puzzle)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/guess-the-move/evaluate')
def guess_evaluate_route():
    """4b. Evaluate User Guess against Grandmaster Choice."""
    data = request.get_json(silent=True) or {}
    puzzle_id = data.get('puzzle_id')
    move_uci = data.get('move_uci')
    if not puzzle_id or not move_uci:
        return jsonify({'error': 'puzzle_id and move_uci are required'}), 400
    try:
        result = evaluate_guess(puzzle_id, move_uci)
        return jsonify(result)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@chess_routes.post('/blunder-risk')
def blunder_risk_route():
    """5. Real-Time Tilt & Blunder Warning System."""
    data = request.get_json(silent=True) or {}
    fen = data.get('fen')
    if not fen:
        return jsonify({'error': 'FEN string is required'}), 400
    clock_sec = float(data.get('remaining_time_sec', 180.0))
    eval_drop = float(data.get('recent_eval_drop_cp', 0.0))
    move_num = int(data.get('move_number', 15))
    try:
        risk = analyze_blunder_risk(
            fen=fen,
            remaining_time_sec=clock_sec,
            recent_eval_drop_cp=eval_drop,
            move_number=move_num
        )
        return jsonify(risk)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500




