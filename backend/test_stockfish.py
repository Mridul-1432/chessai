from utils.stockfish_engine import get_best_move, evaluate_position, get_hint, analyze_game

print("Testing Stockfish engine integration...")

fen = "r1bqkbnr/pppppppp/n7/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

move = get_best_move(fen, level='medium')
print(f"[OK] Best move: {move}")

eval_res = evaluate_position(fen, depth=10)
print(f"[OK] Position eval: {eval_res['display']} (White win chance: {eval_res['white_win_chance']}%)")

hint_res = get_hint(fen)
print(f"[OK] Move hint: {hint_res['best_move']} (Eval: {hint_res['evaluation']})")

print("\nTesting analyze_game...")
sample_moves = [
    {
        "fen_before": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "move_uci": "e2e4",
        "san": "e4",
        "color": "w",
        "fen_after": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"
    },
    {
        "fen_before": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
        "move_uci": "e7e5",
        "san": "e5",
        "color": "b",
        "fen_after": "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2"
    }
]

analysis = analyze_game(sample_moves, depth=8)
print(f"[OK] White Accuracy: {analysis['white_accuracy']}%")
print(f"[OK] Black Accuracy: {analysis['black_accuracy']}%")
print(f"[OK] Analyzed moves count: {len(analysis['moves'])}")
print(f"[OK] Move 1 classification: {analysis['moves'][0]['classification']}")

print("\nAll Stockfish engine tests passed successfully!")



