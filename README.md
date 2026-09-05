# ChessBot AI Arena ♞

A feature-packed, browser-based chess platform powered by the Stockfish chess engine and a modern responsive UI.

## Features

- **Arena-Themed Landing Page**: Modern, responsive welcome page honoring Washington Square Park and Union Square speed chess culture, featuring an interactive historic showcase board (Bobby Fischer 1956 "Game of the Century") and one-click game mode launchers.
- **Deep Game Review Report**: Post-match analysis powered by Stockfish 17+ (with local client fallback), reporting White vs Black accuracy scores, Centipawn Loss (ACPL), and comprehensive move quality counts.
- **Interactive Move Quality & Advantage Graph**: High-DPI HTML5 canvas graph plotting positional advantage over time, with color-coded glowing markers highlighting **when you made a Brilliant (!!), Best (★), or Good (👍) move**, interactive hovering tooltips, and a step-through move scrubber.
- **Real-time Live Move Feedback**: Instant floating toast banners celebrating Best, Brilliant, and Good moves as they are played on the board.
- **Key Moments Highlights**: Jump straight to critical turning points, tactical sacrifices, and blunders with one click.
- **Stockfish AI Engine Integration**: High-performance persistent engine with auto-discovery and thread-safe process management.
- **Difficulty Levels**:
  - Beginner (~800 Elo)
  - Balanced (~1400 Elo)
  - Expert (~2000 Elo)
- **Live Position Evaluation Bar**: Real-time evaluation score (`+1.5`, `-0.8`, `M2`) and visual advantage bar with win chance percentage.
- **Move Hints ("💡 Hint")**: Get instant best-move recommendations and positional evaluation directly from Stockfish.
- **Takeback / Undo ("↺ Undo")**: Rewind moves for learning and tactical practice (reverts 2 plies in AI mode, 1 ply in Friend mode).
- **Interactive Pawn Promotion**: Modal dialog enabling promotion to Queen, Rook, Bishop, or Knight.
- **Dual Input Modes**: Seamless Drag-and-Drop piece movement alongside classic Click-to-Move.
- **Visual Board Indicators**:
  - Last-move square highlights (`from` and `to`).
  - King-in-check warning pulse.
  - Legal move and capture indicators.
- **Captured Pieces & Material Advantage**: Live tally of captured pieces for White and Black with point advantage differential (`+3`, `+1`).
- **Flexible Time Controls**:
  - 1 min (Bullet)
  - 3 min (Blitz)
  - 5 min (Rapid)
  - 10 min (Classical)
  - Unlimited (Casual)
- **Procedural Chess Audio Synthesizer**: Realistic Web Audio API effects for moves, captures, castling, checks, and game results without external sound file dependencies.
- **Local Two-Player Mode**: Play against a friend locally on the same device.
- **Match Stats Tracking**: Win/Loss/Draw record saved in localStorage.
- **Board Tools**: Board flip, pause/resume, resign, dark/light theme, and PGN export.

## Quick Start

### 1. Backend

From the `backend/` directory:

```bash
python -m pip install -r requirements.txt
python app.py
```

The Flask API will run on `http://127.0.0.1:5000`.

Stockfish is automatically detected from `stockfish/stockfish.exe` (or any `*.exe` in `stockfish/`).

### 2. Frontend

Open `frontend/index.html` in your browser (e.g. using VS Code Live Server or by double clicking `frontend/index.html`).
Ensure the Flask backend is running on `http://127.0.0.1:5000` to enable AI moves, hints, and live evaluations.

