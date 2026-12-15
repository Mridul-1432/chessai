"""
Guess the Move: Grandmaster Tactical Intuition Trainer.
Presents master game puzzle positions, evaluates user moves against grandmaster choices,
and calculates a tactical intuition score with historical context.
"""

import chess

MASTER_PUZZLES = [
    {
        "id": "opera_game_1858",
        "title": "Paul Morphy's Opera Game (1858)",
        "event": "Paris Opera House, 1858",
        "white_player": "Paul Morphy",
        "black_player": "Duke Karl & Count Isouard",
        "fen": "4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16",
        "turn": "white",
        "master_move_uci": "d1d7",
        "master_move_san": "Rxd7!",
        "acceptable_alternatives": ["b5d7"],
        "hint": "Morphy removes the key defender of the e7 queen and pins with devastating piece coordination.",
        "explanation": "Morphy sacrifices the rook on d7 to annihilate Black's pinned defenders, setting up the famous bishop-and-rook checkmate (Qb8+! followed by Rd8#)."
    },
    {
        "id": "game_of_the_century_1956",
        "title": "Bobby Fischer's Game of the Century (1956)",
        "event": "Rosenwald Memorial, New York, 1956",
        "white_player": "Donald Byrne",
        "black_player": "Bobby Fischer (age 13)",
        "fen": "r3r1k1/pp3pbp/1qp1b1p1/2B5/2B1n3/2N2N2/PPP1QPPP/3R1RK1 b - - 0 17",
        "turn": "black",
        "master_move_uci": "e6c4",
        "master_move_san": "Bxc4!",
        "acceptable_alternatives": ["b6c5"],
        "hint": "A stunning queen sacrifice! Black leaves the queen en prise on b6 to launch an unstoppable windmill attack.",
        "explanation": "13-year-old Fischer ignored his attacked queen on b6 and captured Byrne's bishop on c4, initiating a legendary windmill discovered-check attack."
    },
    {
        "id": "kasparov_immortal_1999",
        "title": "Garry Kasparov's Immortal (1999)",
        "event": "Wijk aan Zee, 1999",
        "white_player": "Garry Kasparov",
        "black_player": "Veselin Topalov",
        "fen": "b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 0 24",
        "turn": "white",
        "master_move_uci": "d1d4",
        "master_move_san": "Rxd4!",
        "acceptable_alternatives": ["f4d4", "f4d6"],
        "hint": "Kasparov executes a brilliant rook sacrifice on d4 to dismantle Black's pawn fortress and drag the king into the open.",
        "explanation": "24. Rxd4! sacrifices the rook to blast open lines toward Topalov's king, commencing one of the greatest king-hunts in modern chess history."
    },
    {
        "id": "tal_sac_1960",
        "title": "Mikhail Tal's World Championship Attack (1960)",
        "event": "World Chess Championship Match, Moscow, 1960",
        "white_player": "Mikhail Botvinnik",
        "black_player": "Mikhail Tal",
        "fen": "r1b2rk1/pp1n1ppp/2p1pn2/q2p2B1/2PP4/2PBPN2/P1Q2PPP/2R2RK1 b - - 0 11",
        "turn": "black",
        "master_move_uci": "d5c4",
        "master_move_san": "dxc4",
        "acceptable_alternatives": ["b7b6", "f8e8"],
        "hint": "Tal initiates central tension release to accelerate queenside counterplay and activate his minor pieces.",
        "explanation": "Tal plays dxc4! drawing the White bishop forward to gain vital tempi with subsequent b7-b5 advances."
    },
    {
        "id": "judit_polgar_queen_sac_2003",
        "title": "Judit Polgar's Kingside Demolition (2003)",
        "event": "Wijk aan Zee, 2003",
        "white_player": "Judit Polgar",
        "black_player": "Ferenc Berkes",
        "fen": "r1b2rk1/ppqn1ppp/2pbpn2/8/3P4/2NBBN2/PPP1QPPP/R4RK1 w - - 0 12",
        "turn": "white",
        "master_move_uci": "e3g5",
        "master_move_san": "Bg5",
        "acceptable_alternatives": ["c3e4", "a1d1"],
        "hint": "Polgar pins the f6 defender to establish menacing battery alignments pointing directly at h7.",
        "explanation": "Bg5 creates immediate structural tension, tying Black's knights to kingside defense and setting up tactical sacrifices on h7."
    }
]


def get_puzzle(puzzle_id=None):
    """Retrieve a puzzle by ID or default to the first/random one."""
    if puzzle_id:
        for p in MASTER_PUZZLES:
            if p["id"] == puzzle_id:
                return {"status": "success", "puzzle": p}
    # Default to first
    return {
        "status": "success",
        "puzzle": MASTER_PUZZLES[0],
        "all_puzzles": [{"id": p["id"], "title": p["title"], "event": p["event"]} for p in MASTER_PUZZLES]
    }


def evaluate_guess(puzzle_id: str, user_move_uci: str):
    """
    Evaluate user's guessed move against the grandmaster master move.
    """
    target = None
    for p in MASTER_PUZZLES:
        if p["id"] == puzzle_id:
            target = p
            break
    if not target:
        return {"status": "error", "message": f"Puzzle '{puzzle_id}' not found."}

    user_move_uci = user_move_uci.strip().lower()
    master_move = target["master_move_uci"].lower()
    alternatives = [a.lower() for a in target.get("acceptable_alternatives", [])]

    # Validate legality on the board
    board = chess.Board(target["fen"])
    try:
        user_move_obj = chess.Move.from_uci(user_move_uci)
        if user_move_obj not in board.legal_moves:
            return {
                "status": "error",
                "message": f"Move '{user_move_uci}' is not a legal move in this position."
            }
        user_move_san = board.san(user_move_obj)
    except Exception as exc:
        return {"status": "error", "message": f"Invalid move syntax: {exc}"}

    if user_move_uci == master_move:
        score = 100
        verdict = "Brilliant! Exact Grandmaster Move ⭐⭐⭐"
        accuracy = "Master Exact (100%)"
    elif user_move_uci in alternatives:
        score = 80
        verdict = "Strong Grandmaster Alternative! ⭐⭐"
        accuracy = "Strong Master Alternate (80%)"
    else:
        score = 35
        verdict = "Good Attempt, but not the Grandmaster's tactical masterstroke."
        accuracy = "Decent candidate (35%)"

    return {
        "status": "success",
        "puzzle_id": puzzle_id,
        "title": target["title"],
        "user_move_uci": user_move_uci,
        "user_move_san": user_move_san,
        "master_move_uci": target["master_move_uci"],
        "master_move_san": target["master_move_san"],
        "tactical_intuition_score": score,
        "verdict": verdict,
        "accuracy_tier": accuracy,
        "explanation": target["explanation"]
    }
