"""
Real-Time Tilt & Blunder Risk Warning System.
Predicts the real-time probability of a blunder using game telemetry:
clock urgency, recent evaluation volatility, hanging tactical pieces, and position complexity.
"""

import chess


def analyze_blunder_risk(fen: str, remaining_time_sec: float = 180.0, recent_eval_drop_cp: float = 0.0, move_number: int = 15):
    """
    Compute real-time Blunder Risk Index and Psychological Tilt Factor.
    """
    board = chess.Board(fen)
    risk_score = 15.0  # Baseline ambient risk
    drivers = []

    # 1. Clock time pressure factor
    if remaining_time_sec <= 15:
        risk_score += 45.0
        drivers.append("Critical Time Pressure (≤ 15s)")
    elif remaining_time_sec <= 45:
        risk_score += 30.0
        drivers.append("High Time Scramble (≤ 45s)")
    elif remaining_time_sec <= 90:
        risk_score += 15.0
        drivers.append("Moderate Clock Pressure")

    # 2. Recent evaluation drop (psychological frustration / tilt trigger)
    if recent_eval_drop_cp >= 300:
        risk_score += 30.0
        drivers.append("Severe Recent Position Loss (≥ 3.0 pawns)")
    elif recent_eval_drop_cp >= 150:
        risk_score += 18.0
        drivers.append("Moderate Advantage Slip (≥ 1.5 pawns)")

    # 3. Tactical complexity on current board (hanging pieces & king exposure)
    turn = board.turn
    opponent = not turn
    hanging_pieces = 0

    for square, piece in board.piece_map().items():
        if piece.color == turn and piece.piece_type != chess.KING:
            # Attacked by opponent and not adequately defended
            attackers = list(board.attackers(opponent, square))
            defenders = list(board.attackers(turn, square))
            if attackers and len(attackers) > len(defenders):
                hanging_pieces += 1

    if hanging_pieces >= 2:
        risk_score += 25.0
        drivers.append(f"Tactical Instability ({hanging_pieces} pieces en prise)")
    elif hanging_pieces == 1:
        risk_score += 12.0
        drivers.append("Undefended piece under pressure")

    # 4. In Check
    if board.is_check():
        risk_score += 10.0
        drivers.append("King In Check")

    # Clamp 5% to 98%
    blunder_risk_pct = round(min(98.0, max(5.0, risk_score)), 1)

    if blunder_risk_pct >= 75.0:
        tilt_level = "Critical / Severe Tilt"
        badge = "🚨 CRITICAL BLUNDER RISK"
        color = "#ef4444"
        advice = "High risk of sudden collapse! Slow down, verify all checks and captures before moving."
    elif blunder_risk_pct >= 50.0:
        tilt_level = "High / Caution"
        badge = "⚠️ ELEVATED TACTICAL RISK"
        color = "#f59e0b"
        advice = "Tension is building. Keep tactical pieces defended and look out for forks or pins."
    elif blunder_risk_pct >= 30.0:
        tilt_level = "Moderate / Alert"
        badge = "🟡 MODERATE RISK"
        color = "#3b82f6"
        advice = "Position is playable. Maintain steady calculation time per move."
    else:
        tilt_level = "Low / Calm"
        badge = "🟢 CALM & CONTROLLED"
        color = "#10b981"
        advice = "Excellent composure. Continue executing your strategic plan."

    if not drivers:
        drivers.append("Stable position & calm clock")

    return {
        "status": "success",
        "blunder_risk_pct": blunder_risk_pct,
        "tilt_level": tilt_level,
        "badge": badge,
        "indicator_color": color,
        "primary_drivers": drivers,
        "strategic_advice": advice,
        "telemetry_inputs": {
            "clock_seconds": remaining_time_sec,
            "eval_drop_cp": recent_eval_drop_cp,
            "hanging_pieces": hanging_pieces,
            "in_check": board.is_check()
        }
    }
