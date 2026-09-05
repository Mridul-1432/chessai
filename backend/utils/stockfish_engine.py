import math
import os
import shutil
import threading
from pathlib import Path
from stockfish import Stockfish

ROOT = Path(__file__).resolve().parents[2]


def find_stockfish_binary() -> Path:
    direct = ROOT / 'stockfish' / 'stockfish.exe'
    if direct.exists() and direct.stat().st_size > 0:
        return direct

    stockfish_dir = ROOT / 'stockfish'
    if stockfish_dir.exists():
        for exe in stockfish_dir.glob('*.exe'):
            if exe.stat().st_size > 0:
                return exe

    system_path = shutil.which('stockfish')
    if system_path:
        return Path(system_path)

    raise FileNotFoundError(f"Stockfish executable not found in {stockfish_dir} or system PATH.")


STOCKFISH_PATH = find_stockfish_binary()

DIFFICULTY_SETTINGS = {
    'easy': {'skill': 1, 'depth': 5},
    'medium': {'skill': 8, 'depth': 10},
    'hard': {'skill': 15, 'depth': 15},
    'master': {'skill': 20, 'depth': 18},
}


class EngineManager:
    def __init__(self, binary_path: Path):
        self.binary_path = binary_path
        self._lock = threading.Lock()
        self._engine = None
        self._current_skill = None
        self._current_depth = None

    def _get_engine(self, skill=8, depth=10) -> Stockfish:
        if self._engine is None:
            self._engine = Stockfish(
                path=str(self.binary_path),
                depth=depth,
                parameters={
                    "Threads": 2,
                    "Hash": 64,
                    "Skill Level": skill
                }
            )
            self._current_skill = skill
            self._current_depth = depth
        else:
            if self._current_skill != skill:
                self._engine.set_skill_level(skill)
                self._current_skill = skill
            if self._current_depth != depth:
                self._engine.set_depth(depth)
                self._current_depth = depth
        return self._engine

    def get_best_move(self, fen: str, level: str = 'medium') -> str:
        with self._lock:
            config = DIFFICULTY_SETTINGS.get(str(level).lower(), DIFFICULTY_SETTINGS['medium'])
            try:
                engine = self._get_engine(skill=config['skill'], depth=config['depth'])
                engine.set_fen_position(fen)
                return engine.get_best_move()
            except Exception:
                self._engine = None
                engine = self._get_engine(skill=config['skill'], depth=config['depth'])
                engine.set_fen_position(fen)
                return engine.get_best_move()

    def evaluate(self, fen: str, depth: int = 10) -> dict:
        with self._lock:
            try:
                engine = self._get_engine(skill=20, depth=depth)
                engine.set_fen_position(fen)
                eval_data = engine.get_evaluation()
                best_move = engine.get_best_move()
            except Exception:
                self._engine = None
                engine = self._get_engine(skill=20, depth=depth)
                engine.set_fen_position(fen)
                eval_data = engine.get_evaluation()
                best_move = engine.get_best_move()

        eval_type = eval_data.get('type', 'cp')
        white_pov_val = eval_data.get('value', 0)

        if eval_type == 'mate':
            score_display = f"M{abs(white_pov_val)}" if white_pov_val > 0 else f"-M{abs(white_pov_val)}"
            white_win_chance = 99.0 if white_pov_val > 0 else 1.0
        else:
            pawn_eval = white_pov_val / 100.0
            score_display = f"{'+' if pawn_eval > 0 else ''}{pawn_eval:.1f}"
            if score_display == "-0.0":
                score_display = "0.0"
            try:
                white_win_chance = round(100.0 / (1.0 + math.pow(10.0, -white_pov_val / 400.0)), 1)
            except Exception:
                white_win_chance = 50.0

        return {
            'type': eval_type,
            'raw_value': white_pov_val,
            'white_pov': white_pov_val,
            'display': score_display,
            'white_win_chance': white_win_chance,
            'best_move': best_move
        }

    def analyze_game(self, moves_data: list, depth: int = 10) -> dict:
        """
        Analyzes an entire game sequence given a list of move records:
        [{ "fen_before": str, "move_uci": str, "fen_after": str, "color": "w"|"b", "san": str }, ...]
        Returns move-by-move evaluations, classifications, and player accuracy metrics.
        """
        if not moves_data:
            return {
                'white_accuracy': 100.0,
                'black_accuracy': 100.0,
                'white_acpl': 0.0,
                'black_acpl': 0.0,
                'moves': [],
                'counts': {
                    'w': {'best': 0, 'excellent': 0, 'good': 0, 'inaccuracy': 0, 'mistake': 0, 'blunder': 0},
                    'b': {'best': 0, 'excellent': 0, 'good': 0, 'inaccuracy': 0, 'mistake': 0, 'blunder': 0}
                }
            }

        with self._lock:
            engine = self._get_engine(skill=20, depth=depth)

            def eval_pos(fen: str) -> dict:
                try:
                    engine.set_fen_position(fen)
                    raw_eval = engine.get_evaluation()
                    best_m = engine.get_best_move()
                except Exception:
                    return {'type': 'cp', 'cp': 0, 'display': '0.0', 'win_chance': 50.0, 'best_move': None}

                etype = raw_eval.get('type', 'cp')
                val = raw_eval.get('value', 0)
                if etype == 'mate':
                    cp_val = 10000 if val > 0 else -10000
                    disp = f"M{abs(val)}" if val > 0 else f"-M{abs(val)}"
                    wc = 99.0 if val > 0 else 1.0
                else:
                    cp_val = val
                    pawn = val / 100.0
                    disp = f"{'+' if pawn > 0 else ''}{pawn:.1f}"
                    if disp == "-0.0":
                        disp = "0.0"
                    try:
                        wc = round(100.0 / (1.0 + math.pow(10.0, -val / 400.0)), 1)
                    except Exception:
                        wc = 50.0
                return {'type': etype, 'cp': cp_val, 'display': disp, 'win_chance': wc, 'best_move': best_m}

            # Evaluate unique positions sequentially
            pos_evals = []
            if moves_data:
                pos_evals.append(eval_pos(moves_data[0]['fen_before']))
            for m in moves_data:
                pos_evals.append(eval_pos(m['fen_after']))

        analyzed_moves = []
        w_accuracies = []
        b_accuracies = []
        w_cpls = []
        b_cpls = []
        counts = {
            'w': {'brilliant': 0, 'best': 0, 'excellent': 0, 'good': 0, 'inaccuracy': 0, 'mistake': 0, 'blunder': 0},
            'b': {'brilliant': 0, 'best': 0, 'excellent': 0, 'good': 0, 'inaccuracy': 0, 'mistake': 0, 'blunder': 0}
        }

        for idx, m in enumerate(moves_data):
            before = pos_evals[idx]
            after = pos_evals[idx + 1]
            color = m.get('color', 'w')
            move_uci = m.get('move_uci', '')
            san = m.get('san', move_uci)

            if color == 'w':
                player_before_cp = before['cp']
                player_after_cp = after['cp']
                player_win_before = before['win_chance']
                player_win_after = after['win_chance']
            else:
                player_before_cp = -before['cp']
                player_after_cp = -after['cp']
                player_win_before = 100.0 - before['win_chance']
                player_win_after = 100.0 - after['win_chance']

            cpl = max(0, min(1000, player_before_cp - player_after_cp))
            delta_win = max(0.0, player_win_before - player_win_after)

            is_best = (move_uci == before['best_move'])
            # Check for brilliant move: best move that turns a neutral/losing game into a winning breakthrough
            is_brilliant = False
            if is_best and cpl <= 5:
                if player_before_cp <= 50 and player_after_cp >= 200:
                    is_brilliant = True
                elif player_before_cp <= -100 and player_after_cp >= 100:
                    is_brilliant = True

            if is_brilliant:
                classification = 'brilliant'
                move_acc = 100.0
            elif is_best or cpl <= 10:
                classification = 'best'
                move_acc = 100.0
            elif cpl <= 35 or delta_win <= 3.0:
                classification = 'excellent'
                move_acc = max(95.0, 100.0 * math.exp(-0.012 * cpl))
            elif cpl <= 75 or delta_win <= 7.0:
                classification = 'good'
                move_acc = max(80.0, 100.0 * math.exp(-0.012 * cpl))
            elif cpl <= 150 or delta_win <= 15.0:
                classification = 'inaccuracy'
                move_acc = max(60.0, 100.0 * math.exp(-0.012 * cpl))
            elif cpl <= 300 or delta_win <= 25.0:
                classification = 'mistake'
                move_acc = max(35.0, 100.0 * math.exp(-0.012 * cpl))
            else:
                classification = 'blunder'
                move_acc = max(5.0, 100.0 * math.exp(-0.012 * cpl))

            move_acc = round(move_acc, 1)

            if color == 'w':
                w_accuracies.append(move_acc)
                w_cpls.append(cpl)
                counts['w'][classification] += 1
            else:
                b_accuracies.append(move_acc)
                b_cpls.append(cpl)
                counts['b'][classification] += 1

            analyzed_moves.append({
                'ply': idx + 1,
                'move_num': (idx // 2) + 1,
                'color': color,
                'san': san,
                'move_uci': move_uci,
                'best_move': before['best_move'],
                'eval_display': after['display'],
                'eval_cp': after['cp'],
                'white_win_chance': after['win_chance'],
                'cpl': cpl,
                'accuracy': move_acc,
                'classification': classification
            })

        white_acc = round(sum(w_accuracies) / len(w_accuracies), 1) if w_accuracies else 100.0
        black_acc = round(sum(b_accuracies) / len(b_accuracies), 1) if b_accuracies else 100.0
        white_acpl = round(sum(w_cpls) / len(w_cpls), 1) if w_cpls else 0.0
        black_acpl = round(sum(b_cpls) / len(b_cpls), 1) if b_cpls else 0.0

        return {
            'white_accuracy': white_acc,
            'black_accuracy': black_acc,
            'white_acpl': white_acpl,
            'black_acpl': black_acpl,
            'counts': counts,
            'moves': analyzed_moves,
            'initial_eval': pos_evals[0] if pos_evals else None
        }

    def get_hint(self, fen: str, level: str = 'hard') -> dict:
        eval_res = self.evaluate(fen, depth=12)
        return {
            'best_move': eval_res.get('best_move'),
            'evaluation': eval_res.get('display'),
            'white_win_chance': eval_res.get('white_win_chance')
        }


_manager = EngineManager(STOCKFISH_PATH)


def get_best_move(fen: str, level: str = 'medium') -> str:
    return _manager.get_best_move(fen, level)


def evaluate_position(fen: str, depth: int = 10) -> dict:
    return _manager.evaluate(fen, depth)


def get_hint(fen: str, level: str = 'hard') -> dict:
    return _manager.get_hint(fen, level)


def analyze_game(moves_data: list, depth: int = 10) -> dict:
    return _manager.analyze_game(moves_data, depth)


