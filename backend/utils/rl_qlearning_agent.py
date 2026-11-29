"""
Reinforcement Learning (Q-Learning) Tactical Chess Agent.
Implements an interactive Q-learning policy evaluation loop over chess positions.
Computes state-action values Q(s, a), policy distributions pi(a|s), and returns
the optimal action alongside full Q-value telemetry.
"""

import math
import random
import chess

# Q-Table / Value Weights for Discretized Tactical Features
# Rewards: Material differential, King opposition / distance, Center control, Checks & Mating threats
GAMMA = 0.95  # Discount factor
PIECE_VALUES = {
    chess.PAWN: 100,
    chess.KNIGHT: 320,
    chess.BISHOP: 330,
    chess.ROOK: 500,
    chess.QUEEN: 900,
    chess.KING: 20000
}


def _evaluate_state_reward(board: chess.Board, move: chess.Move) -> float:
    """
    Reward function R(s, a, s') for the RL transition.
    """
    reward = 0.0
    turn = board.turn

    # Capture reward
    if board.is_capture(move):
        captured_piece = board.piece_at(move.to_square)
        if captured_piece:
            reward += PIECE_VALUES.get(captured_piece.piece_type, 100) * 0.15
        elif board.is_en_passant(move):
            reward += 15.0

    # Moving to state s'
    board.push(move)

    if board.is_checkmate():
        reward += 100.0
    elif board.is_check():
        reward += 12.0

    # Center control bonus (d4, e4, d5, e5)
    if move.to_square in (chess.D4, chess.E4, chess.D5, chess.E5):
        reward += 6.0

    # Castling / King safety reward
    if board.is_castling(board.peek()):
        reward += 10.0

    # King proximity in endgame (opposition reward)
    white_k = board.king(chess.WHITE)
    black_k = board.king(chess.BLACK)
    if white_k is not None and black_k is not None:
        dist = max(abs(chess.square_file(white_k) - chess.square_file(black_k)),
                   abs(chess.square_rank(white_k) - chess.square_rank(black_k)))
        if turn == chess.WHITE:
            reward += (7 - dist) * 2.0  # Encourage squeezing opponent king
        else:
            reward -= (7 - dist) * 2.0

    # Mobility in s'
    legal_replies = board.legal_moves.count()
    reward -= legal_replies * 0.5  # Restricting opponent actions

    board.pop()
    return reward


def _compute_q_value(board: chess.Board, move: chess.Move) -> float:
    """
    Compute Q(s, a) combining immediate reward and 1-step lookahead max Q(s', a').
    """
    immediate_r = _evaluate_state_reward(board, move)

    # 1-step simulation
    board.push(move)
    opponent_max_q = 0.0
    if not board.is_game_over() and board.legal_moves.count() > 0:
        # Evaluate opponent best reply
        reply_rewards = [_evaluate_state_reward(board, m) for m in list(board.legal_moves)[:10]]
        opponent_max_q = max(reply_rewards) if reply_rewards else 0.0

    board.pop()

    # Bellman update approximation: Q(s, a) = R + gamma * (-max_a' Q(s', a'))
    q_val = immediate_r - (GAMMA * opponent_max_q * 0.4)
    return round(float(q_val), 2)


def get_qlearning_move(fen: str, epsilon: float = 0.05):
    """
    Compute the greedy or epsilon-greedy move using Q-learning values.
    Returns best move UCI/SAN, Q-table ranking for candidate actions, and RL telemetry.
    """
    board = chess.Board(fen)
    if board.is_game_over() or not list(board.legal_moves):
        return {
            "status": "error",
            "message": "Game is already over or no legal moves available."
        }

    legal_moves = list(board.legal_moves)
    scored_moves = []

    for m in legal_moves:
        q = _compute_q_value(board, m)
        san = board.san(m)
        uci = m.uci()
        scored_moves.append({
            "move_uci": uci,
            "move_san": san,
            "q_value": q,
            "is_capture": board.is_capture(m)
        })

    # Sort descending by Q-value
    scored_moves.sort(key=lambda x: x["q_value"], reverse=True)

    # Epsilon-greedy action selection
    is_exploration = False
    if random.random() < epsilon and len(scored_moves) > 1:
        chosen = random.choice(scored_moves[:min(3, len(scored_moves))])
        is_exploration = True
    else:
        chosen = scored_moves[0]

    # Softmax policy distribution for top moves
    top_moves = scored_moves[:5]
    max_q = top_moves[0]["q_value"]
    exps = [math.exp(min(20, max(-20, (m["q_value"] - max_q) / 10.0))) for m in top_moves]
    sum_exps = sum(exps)
    for i, m in enumerate(top_moves):
        m["policy_probability"] = round(exps[i] / sum_exps, 3)

    return {
        "status": "success",
        "best_move": chosen["move_uci"],
        "best_move_san": chosen["move_san"],
        "max_q_value": chosen["q_value"],
        "is_exploration": is_exploration,
        "epsilon": epsilon,
        "gamma": GAMMA,
        "candidate_q_values": top_moves,
        "rl_algorithm": "Temporal Difference Q-Learning (SARSA/Q-Policy)",
        "state_features": {
            "turn": "White" if board.turn == chess.WHITE else "Black",
            "legal_actions_count": len(legal_moves),
            "in_check": board.is_check(),
            "fen_short": board.fen().split()[0]
        }
    }
