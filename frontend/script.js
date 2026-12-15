const game = new Chess();
const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

// Backend API base URL: uses localhost Flask server in local dev,
// or an explicitly configured backend URL (window.CHESSBOT_API_BASE / localStorage) in production.
const API_BASE = (() => {
  try {
    const configured = window.CHESSBOT_API_BASE || localStorage.getItem('chess_arena_api_base');
    if (configured) return configured.replace(/\/+$/, '');
  } catch (_) {}
  const host = window.location.hostname;
  if (host === '127.0.0.1' || host === 'localhost' || host === '') {
    return 'http://127.0.0.1:5000';
  }
  return '';
})();
const pieceMap = {
  p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚',
  P: '♙', R: '♖', N: '♘', B: '♗', Q: '♕', K: '♔'
};
const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const TIPS = [
  'Control the central squares (e4, d4, e5, d5) to dominate the board.',
  'Develop your knights and bishops early before launching attacks.',
  'Castle early to tuck your king safely away and connect your rooks.',
  'Place your rooks on open and semi-open files.',
  'Knights thrive in closed positions; bishops excel on open diagonals.',
  'Calculate forcing moves in order: Checks, Captures, and Threats.',
  'When ahead in material, trade pieces (not pawns) to simplify to a winning endgame.'
];

// Fallback AI evaluation tables (White perspective, rank 8 -> rank 1)
const PIECE_WEIGHTS = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
const PAWN_PST = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 27, 27, 10,  5,  5,
   0,  0,  0, 24, 24,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-22,-22, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0
];
const KNIGHT_PST = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50
];
const BISHOP_PST = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20
];
const ROOK_PST = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0
];
const QUEEN_PST = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20
];
const KING_MID_PST = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20
];
const PIECE_PSTS = { p: PAWN_PST, n: KNIGHT_PST, b: BISHOP_PST, r: ROOK_PST, q: QUEEN_PST, k: KING_MID_PST };

let baseTime = 300;
let whiteTime = 300;
let blackTime = 300;
let timerInterval = null;
let paused = false;
let gameEnded = false;
let aiThinking = false;
let selectedSquare = null;
let flipped = false;
let difficulty = 'medium';
let soundOn = true;
let gameMode = 'ai';
let humanColor = 'w';
let pendingAiTimer = null;
let evalBarVisible = true;
let backendConnected = false;

let lastMove = null;
let hintMove = null;
let pendingPromotion = null;

// Move tracking for analysis & graphs
let gameMoveHistory = [];
let previewMoveIdx = null; // null means live game
let currentAnalysisReport = null;
let selectedAnalysisMoveIdx = null;
let graphPoints = [];
let autoPlayInterval = null;
let toastTimeout = null;

// Persistent match stats
let stats = { wins: 0, losses: 0, draws: 0 };
try {
  const saved = localStorage.getItem('chess_arena_stats');
  if (saved) stats = JSON.parse(saved);
} catch (_) {}

// Authentication & User State
let currentUser = null;
let authToken = null;
try {
  const savedToken = localStorage.getItem('chess_arena_token');
  const savedUser = localStorage.getItem('chess_arena_user');
  if (savedToken && savedUser) {
    authToken = savedToken;
    currentUser = JSON.parse(savedUser);
  }
} catch (_) {}

const boardEl = document.getElementById('board');

// =========================================================
// VIEW NAVIGATION (LANDING vs ARENA)
// =========================================================
function switchView(viewName) {
  const landingView = document.getElementById('landingView');
  const arenaView = document.getElementById('arenaView');
  const navHomeBtn = document.getElementById('navHomeBtn');
  const navArenaBtn = document.getElementById('navArenaBtn');
  const navReviewBtn = document.getElementById('navReviewBtn');
  const navHeritageBtn = document.getElementById('navHeritageBtn');
  const navNeuralBtn = document.getElementById('navNeuralBtn');

  [navHomeBtn, navArenaBtn, navReviewBtn, navHeritageBtn, navNeuralBtn].forEach(b => b?.classList.remove('active'));

  if (viewName === 'landing') {
    landingView?.classList.remove('hidden');
    arenaView?.classList.add('hidden');
    navHomeBtn?.classList.add('active');
    if (window.location.hash !== '#landing') {
      history.replaceState(null, '', '#landing');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (viewName === 'heritage') {
    landingView?.classList.remove('hidden');
    arenaView?.classList.add('hidden');
    navHeritageBtn?.classList.add('active');
    if (window.location.hash !== '#heritage') {
      history.replaceState(null, '', '#heritage');
    }
    document.getElementById('heritageSection')?.scrollIntoView({ behavior: 'smooth' });
  } else if (viewName === 'neuralTech') {
    landingView?.classList.remove('hidden');
    arenaView?.classList.add('hidden');
    navNeuralBtn?.classList.add('active');
    if (window.location.hash !== '#neuralTech') {
      history.replaceState(null, '', '#neuralTech');
    }
    document.getElementById('neuralTechSection')?.scrollIntoView({ behavior: 'smooth' });
  } else if (viewName === 'arena' || viewName === 'review') {
    landingView?.classList.add('hidden');
    arenaView?.classList.remove('hidden');
    const targetHash = viewName === 'review' ? '#review' : '#arena';
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    updateModeUI();
  updateMLOutcomePrediction();
    renderBoard();
    updateTimers();

    if (viewName === 'review') {
      navReviewBtn?.classList.add('active');
      openTab('analysisPanel');
      if (gameMoveHistory.length > 0 && !currentAnalysisReport) {
        runGameAnalysis();
      }
    } else {
      navArenaBtn?.classList.add('active');
    }
  }
}

function openTab(panelId) {
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.panel === panelId);
  });
  const allPanels = [
    'gamePanel', 'movesPanel', 'analysisPanel',
    'repertoirePanel', 'archetypePanel', 'rlLabPanel', 'guessPanel'
  ];
  allPanels.forEach(pid => {
    const el = document.getElementById(pid);
    if (el) el.classList.toggle('hidden', pid !== panelId);
  });

  if (panelId === 'repertoirePanel') {
    fetchOpeningRepertoire();
  } else if (panelId === 'archetypePanel') {
    fetchPlayerArchetype();
  } else if (panelId === 'rlLabPanel') {
    queryRlPolicy();
  } else if (panelId === 'guessPanel') {
    loadGuessPuzzle();
  } else if (panelId === 'analysisPanel') {
    if (currentAnalysisReport) {
      requestAnimationFrame(() => drawAdvantageGraph(currentAnalysisReport));
    } else if (gameMoveHistory.length > 0) {
      requestAnimationFrame(() => runGameAnalysis());
    }
  }
}

// =========================================================
// BACKEND HEALTH & STATS
// =========================================================
function updateConnectionStatus(isOnline) {
  backendConnected = isOnline;
  const dot = document.getElementById('connectionDot');
  const text = document.getElementById('connectionText');
  if (!dot || !text) return;

  if (gameMode === 'friend') {
    dot.className = 'conn-dot';
    text.textContent = 'LOCAL 2-PLAYER';
    return;
  }

  if (isOnline) {
    dot.className = 'conn-dot';
    text.textContent = 'STOCKFISH ONLINE';
  } else {
    dot.className = 'conn-dot offline';
    text.textContent = 'LOCAL AI ACTIVE';
  }
}

async function checkBackendHealth() {
  if (!API_BASE) {
    updateConnectionStatus(false);
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/health`, { method: 'GET' });
    if (res.ok) {
      updateConnectionStatus(true);
      return;
    }
  } catch (_) {}
  updateConnectionStatus(false);
}

function updateStatsUI() {
  const pill = document.getElementById('statsPill');
  if (pill) {
    pill.textContent = `W: ${stats.wins} · L: ${stats.losses} · D: ${stats.draws}`;
  }
}

function saveStats() {
  try {
    localStorage.setItem('chess_arena_stats', JSON.stringify(stats));
  } catch (_) {}
  updateStatsUI();
}

let lastClockTick = null;
let activeClockColor = null;

function formatTime(seconds) {
  if (baseTime === 0) return '∞';
  const whole = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function updateTimers() {
  document.getElementById('white-timer').textContent = formatTime(whiteTime);
  document.getElementById('black-timer').textContent = formatTime(blackTime);
  document.getElementById('white-timer').classList.toggle('active-clock', !gameEnded && game.turn() === 'w' && baseTime > 0);
  document.getElementById('black-timer').classList.toggle('active-clock', !gameEnded && game.turn() === 'b' && baseTime > 0);
}

function flushActiveClock() {
  if (lastClockTick === null || !activeClockColor || paused || gameEnded || baseTime === 0) {
    lastClockTick = performance.now();
    return;
  }
  const now = performance.now();
  const elapsedSec = (now - lastClockTick) / 1000;
  lastClockTick = now;
  if (activeClockColor === 'w') whiteTime = Math.max(0, whiteTime - elapsedSec);
  else blackTime = Math.max(0, blackTime - elapsedSec);
}

function stopClock() {
  flushActiveClock();
  clearInterval(timerInterval);
  timerInterval = null;
  lastClockTick = null;
  activeClockColor = null;
}

function startClock(color = game.turn()) {
  stopClock();
  if (gameEnded || paused || baseTime === 0) {
    updateTimers();
    return;
  }
  activeClockColor = color;
  lastClockTick = performance.now();
  updateTimers();
  timerInterval = setInterval(() => {
    if (paused || gameEnded) return;
    flushActiveClock();
    updateTimers();
    if (whiteTime <= 0) {
      stopClock();
      endGame('Black wins on time!', 'White ran out of time.');
    } else if (blackTime <= 0) {
      stopClock();
      endGame('White wins on time!', 'Black ran out of time.');
    }
  }, 200);
}

function setStatus(text) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

function rotateTip() {
  const tipEl = document.getElementById('tipText');
  if (tipEl) {
    tipEl.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  }
}

// Procedural Web Audio API sound generator
function playSound(type) {
  if (!soundOn) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'move') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.05);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'capture') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'check') {
      [587, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.16, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.12);
      });
    } else if (type === 'castle') {
      [240, 280].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        osc.frequency.exponentialRampToValueAtTime(80, now + i * 0.07 + 0.05);
        gain.gain.setValueAtTime(0.18, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.05);
      });
    } else if (type === 'goodmove') {
      [523, 659, 784].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.12, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.14);
      });
    } else if (type === 'gameover') {
      [440, 554, 659].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.16, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.22);
      });
    }
  } catch (_) {}
}

function findKingSquare(color, targetGame = game) {
  for (const r of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const f of files) {
      const sq = `${f}${r}`;
      const p = targetGame.get(sq);
      if (p && p.type === 'k' && p.color === color) {
        return sq;
      }
    }
  }
  return null;
}

// Built-in Chess Static Evaluator (White perspective in centipawns)
function evaluateBoardStatic(chessGame) {
  if (chessGame.in_checkmate()) {
    return chessGame.turn() === 'w' ? -29000 : 29000;
  }
  if (chessGame.in_draw() || chessGame.in_stalemate() || chessGame.in_threefold_repetition()) {
    return 0;
  }

  let total = 0;
  let wBishops = 0;
  let bBishops = 0;
  const board = chessGame.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      let val = PIECE_WEIGHTS[piece.type] || 0;
      const pst = PIECE_PSTS[piece.type];
      if (pst) {
        // board[0] is rank 8, board[7] is rank 1
        const sqIdx = piece.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
        val += pst[sqIdx] || 0;
      }
      if (piece.type === 'b') {
        if (piece.color === 'w') wBishops++;
        else bBishops++;
      }
      total += piece.color === 'w' ? val : -val;
    }
  }
  if (wBishops >= 2) total += 30;
  if (bBishops >= 2) total -= 30;
  return total;
}

function scoreMoveOrder(m) {
  let score = 0;
  if (m.captured) {
    score += 10 * (PIECE_WEIGHTS[m.captured] || 100) - (PIECE_WEIGHTS[m.piece] || 100) + 1000;
  }
  if (m.promotion) score += (PIECE_WEIGHTS[m.promotion] || 900) + 900;
  if (m.san && m.san.includes('+')) score += 250;
  if (m.san && (m.san === 'O-O' || m.san === 'O-O-O')) score += 120;
  return score;
}

function orderMoves(moves) {
  return moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

function quiescenceSearch(chessGame, alpha, beta, colorSign, qDepth = 1, deadline = Infinity) {
  const standPat = colorSign * evaluateBoardStatic(chessGame);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0 || performance.now() > deadline) return alpha;

  const captures = orderMoves(
    chessGame.moves({ verbose: true }).filter(m => m.captured || m.promotion)
  );

  for (const move of captures) {
    if (performance.now() > deadline) break;
    chessGame.move(move);
    const score = -quiescenceSearch(chessGame, -beta, -alpha, -colorSign, qDepth - 1, deadline);
    chessGame.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamaxSearch(chessGame, depth, alpha, beta, colorSign, deadline = Infinity) {
  if (chessGame.in_checkmate()) {
    return -29000 - depth * 50;
  }
  if (chessGame.in_draw() || chessGame.in_stalemate() || chessGame.in_threefold_repetition()) {
    return 0;
  }
  if (depth <= 0 || performance.now() > deadline) {
    return quiescenceSearch(chessGame, alpha, beta, colorSign, 1, deadline);
  }

  const moves = orderMoves(chessGame.moves({ verbose: true }));
  if (!moves.length) return colorSign * evaluateBoardStatic(chessGame);

  let best = -Infinity;
  for (const move of moves) {
    if (performance.now() > deadline) break;
    chessGame.move(move);
    const score = -negamaxSearch(chessGame, depth - 1, -beta, -alpha, -colorSign, deadline);
    chessGame.undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best === -Infinity ? colorSign * evaluateBoardStatic(chessGame) : best;
}

function getSmartFallbackMove(chessGame, level = 'medium', maxMs = null) {
  const moves = orderMoves(chessGame.moves({ verbose: true }));
  if (!moves.length) return null;

  const colorSign = chessGame.turn() === 'w' ? 1 : -1;
  const searchDepth = level === 'hard' ? 2 : level === 'medium' ? 2 : 1;
  const budgetMs = maxMs ?? (level === 'hard' ? 320 : level === 'medium' ? 180 : 60);
  const deadline = performance.now() + budgetMs;

  const scored = [];
  for (const move of moves) {
    chessGame.move(move);
    if (chessGame.in_checkmate()) {
      chessGame.undo();
      return move;
    }
    const score = performance.now() > deadline
      ? -colorSign * evaluateBoardStatic(chessGame)
      : -negamaxSearch(chessGame, searchDepth - 1, -Infinity, Infinity, -colorSign, deadline);
    chessGame.undo();
    scored.push({ move, score });
  }

  scored.sort((a, b) => b.score - a.score);

  if (level === 'easy') {
    const pool = scored.slice(0, Math.min(3, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }
  const topScore = scored[0].score;
  const bestTier = scored.filter(s => topScore - s.score <= 8);
  return bestTier[Math.floor(Math.random() * bestTier.length)].move;
}

function evaluatePositionLocal(chessGame, depth = 1, maxMs = 45) {
  if (chessGame.in_checkmate()) {
    const whiteWins = chessGame.turn() === 'b';
    return {
      cp: whiteWins ? 29000 : -29000,
      win_chance: whiteWins ? 99.5 : 0.5,
      display: whiteWins ? '+M' : '-M'
    };
  }
  if (chessGame.in_draw() || chessGame.in_stalemate() || chessGame.in_threefold_repetition()) {
    return { cp: 0, win_chance: 50.0, display: '0.0' };
  }
  const colorSign = chessGame.turn() === 'w' ? 1 : -1;
  const deadline = performance.now() + maxMs;
  const cp = colorSign * negamaxSearch(chessGame, depth, -Infinity, Infinity, colorSign, deadline);
  const clampedCp = Math.max(-2000, Math.min(2000, cp));
  const winChance = Math.min(99, Math.max(1, 100.0 / (1.0 + Math.pow(10.0, -clampedCp / 400.0))));
  const pawns = cp / 100.0;
  const display = Math.abs(cp) >= 20000
    ? (cp > 0 ? '+M' : '-M')
    : (pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1));
  return { cp, win_chance: winChance, display };
}

// =========================================================
// REAL-TIME MOVE QUALITY TOAST
// =========================================================
function showMoveQualityToast(quality, text, icon) {
  const toast = document.getElementById('moveQualityToast');
  if (!toast) return;

  clearTimeout(toastTimeout);
  toast.className = `move-quality-toast toast-${quality}`;
  toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-text">${text}</span>`;
  toast.classList.remove('hidden');

  if (quality === 'best' || quality === 'brilliant' || quality === 'good') {
    playSound('goodmove');
  }

  toastTimeout = setTimeout(() => {
    toast.classList.add('hidden');
  }, 1900);
}

function checkLiveMoveQuality(record) {
  if (gameMode !== 'ai' && gameMode !== 'friend') return;

  const gBefore = new Chess(record.fen_before);
  const evalBefore = evaluateBoardStatic(gBefore);
  const gAfter = new Chess(record.fen_after);
  const evalAfter = evaluateBoardStatic(gAfter);

  const isWhite = record.color === 'w';
  const delta = isWhite ? (evalAfter - evalBefore) : (evalBefore - evalAfter);

  const smartMove = getSmartFallbackMove(gBefore, 'easy', 25);
  const isBest = smartMove && (smartMove.from === record.move_uci.slice(0, 2) && smartMove.to === record.move_uci.slice(2, 4));

  if (record.san.includes('#')) {
    showMoveQualityToast('brilliant', 'Checkmate! Brilliant Finish!', '!!');
  } else if (isBest || delta >= 120) {
    showMoveQualityToast('best', '★ Best Move!', '★');
  } else if (delta >= 0) {
    showMoveQualityToast('good', 'Good Move!', '👍');
  } else if (delta >= -70) {
    showMoveQualityToast('inaccuracy', 'Inaccuracy', '?!');
  } else if (delta >= -200) {
    showMoveQualityToast('mistake', 'Mistake', '?');
  } else {
    showMoveQualityToast('blunder', 'Blunder', '??');
  }
}

// =========================================================
// CHESSBOARD RENDERING & INTERACTION
// =========================================================
function getEffectiveGame() {
  if (previewMoveIdx !== null && gameMoveHistory[previewMoveIdx]) {
    return new Chess(gameMoveHistory[previewMoveIdx].fen_after);
  }
  return game;
}

function renderBoard() {
  if (!boardEl) return;
  boardEl.innerHTML = '';
  const activeGame = getEffectiveGame();
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const fs = flipped ? [...files].reverse() : files;
  const checkedKingSq = activeGame.in_check() ? findKingSquare(activeGame.turn(), activeGame) : null;

  let currentLastMove = lastMove;
  if (previewMoveIdx !== null && gameMoveHistory[previewMoveIdx]) {
    const rec = gameMoveHistory[previewMoveIdx];
    currentLastMove = { from: rec.move_uci.slice(0, 2), to: rec.move_uci.slice(2, 4) };
  }

  for (const r of ranks) {
    for (const f of fs) {
      const sq = `${f}${r}`;
      const piece = activeGame.get(sq);
      const el = document.createElement('div');
      const light = (files.indexOf(f) + r) % 2 === 0;
      el.className = `square ${light ? 'light' : 'dark'}`;
      el.dataset.square = sq;

      // Coordinate labels
      const isLeftCol = (f === fs[0]);
      const isBottomRow = (r === ranks[7]);

      if (isLeftCol) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'coord rank-coord';
        rankSpan.textContent = r;
        el.appendChild(rankSpan);
      }

      if (isBottomRow) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'coord file-coord';
        fileSpan.textContent = f;
        el.appendChild(fileSpan);
      }

      // Highlights
      if (selectedSquare === sq) el.classList.add('selected');
      if (currentLastMove && (currentLastMove.from === sq || currentLastMove.to === sq)) {
        el.classList.add(currentLastMove.from === sq ? 'last-move-from' : 'last-move-to');
      }
      if (hintMove && (hintMove.from === sq || hintMove.to === sq)) {
        el.classList.add(hintMove.from === sq ? 'hint-from' : 'hint-to');
      }
      if (checkedKingSq === sq) {
        el.classList.add('in-check');
      }

      if (piece) {
        const span = document.createElement('span');
        span.className = `piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`;
        span.textContent = pieceMap[piece.color === 'w' ? piece.type.toUpperCase() : piece.type];

        if (previewMoveIdx === null && canHumanMove() && (gameMode === 'friend' || piece.color === humanColor)) {
          span.setAttribute('draggable', 'true');
          span.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', sq);
            selectedSquare = sq;
            highlightMoves();
          });
        }
        el.appendChild(span);
      }

      el.addEventListener('dragover', (e) => e.preventDefault());
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromSq = e.dataTransfer.getData('text/plain');
        if (fromSq && fromSq !== sq) {
          handleMoveAttempt(fromSq, sq);
        }
      });

      el.addEventListener('click', () => handleSquareClick(sq));
      boardEl.appendChild(el);
    }
  }

  highlightMoves();
  updateCapturedPieces();
  updateTurnHighlight();
}

function updateTurnHighlight() {
  const whiteCard = document.getElementById('whitePlayerCard');
  const blackCard = document.getElementById('blackPlayerCard');
  if (!whiteCard || !blackCard) return;

  if (gameEnded) {
    whiteCard.classList.remove('active-turn');
    blackCard.classList.remove('active-turn');
    return;
  }

  const currentTurn = game.turn();
  whiteCard.classList.toggle('active-turn', currentTurn === 'w');
  blackCard.classList.toggle('active-turn', currentTurn === 'b');
}

function highlightMoves() {
  if (!selectedSquare || previewMoveIdx !== null) return;
  const moves = game.moves({ square: selectedSquare, verbose: true });
  moves.forEach(move => {
    const el = document.querySelector(`[data-square="${move.to}"]`);
    if (el) el.classList.add(game.get(move.to) ? 'capture' : 'legal');
  });
}

function canHumanMove() {
  if (previewMoveIdx !== null) return false;
  if (paused || gameEnded || aiThinking) return false;
  if (gameMode === 'friend') return true;
  return game.turn() === humanColor;
}

function handleSquareClick(sq) {
  if (previewMoveIdx !== null) {
    // If user clicks board while scrubbing preview, return to live game
    exitScrubPreview();
    return;
  }
  if (!canHumanMove()) return;
  const piece = game.get(sq);

  if (selectedSquare) {
    if (sq === selectedSquare) {
      selectedSquare = null;
      renderBoard();
      return;
    }

    const legal = game.moves({ square: selectedSquare, verbose: true }).find(m => m.to === sq);
    if (legal) {
      const from = selectedSquare;
      selectedSquare = null;
      handleMoveAttempt(from, sq);
      return;
    }

    if (piece && piece.color === game.turn()) {
      selectedSquare = sq;
      renderBoard();
      return;
    }

    selectedSquare = null;
    renderBoard();
    return;
  }

  if (piece && piece.color === game.turn()) {
    selectedSquare = sq;
    renderBoard();
  }
}

function isPromotionMove(from, to) {
  const piece = game.get(from);
  if (!piece || piece.type !== 'p') return false;
  return (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');
}

function handleMoveAttempt(from, to) {
  const legal = game.moves({ square: from, verbose: true }).find(m => m.to === to);
  if (!legal) {
    selectedSquare = null;
    renderBoard();
    return;
  }

  if (isPromotionMove(from, to)) {
    pendingPromotion = { from, to };
    openPromotionModal(game.turn());
  } else {
    executeMove(from, to, 'q');
  }
}

function openPromotionModal(color) {
  const modal = document.getElementById('promotionModal');
  const choices = document.getElementById('promotionChoices');
  choices.innerHTML = '';

  const pieces = [
    { type: 'q', name: 'Queen', icon: color === 'w' ? '♕' : '♛' },
    { type: 'r', name: 'Rook', icon: color === 'w' ? '♖' : '♜' },
    { type: 'b', name: 'Bishop', icon: color === 'w' ? '♗' : '♝' },
    { type: 'n', name: 'Knight', icon: color === 'w' ? '♘' : '♞' }
  ];

  pieces.forEach(p => {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = `<span class="promo-icon">${p.icon}</span><b>${p.name}</b>`;
    btn.addEventListener('click', () => {
      modal.classList.add('hidden');
      if (pendingPromotion) {
        const { from, to } = pendingPromotion;
        pendingPromotion = null;
        executeMove(from, to, p.type);
      }
    });
    choices.appendChild(btn);
  });

  modal.classList.remove('hidden');
}

function executeMove(from, to, promotion = 'q') {
  const isCapture = !!game.get(to) || (game.get(from)?.type === 'p' && from[0] !== to[0]);
  const isCastle = game.get(from)?.type === 'k' && Math.abs(files.indexOf(from[0]) - files.indexOf(to[0])) > 1;

  const fenBefore = game.fen();
  const colorBefore = game.turn();
  const move = game.move({ from, to, promotion });
  if (!move) return;

  const ply = gameMoveHistory.length + 1;
  const moveRecord = {
    ply,
    move_num: Math.floor((ply - 1) / 2) + 1,
    color: colorBefore,
    san: move.san,
    move_uci: `${from}${to}${move.promotion || ''}`,
    fen_before: fenBefore,
    fen_after: game.fen()
  };
  gameMoveHistory.push(moveRecord);

  lastMove = { from, to };
  hintMove = null;

  if (game.in_check()) playSound('check');
  else if (isCastle) playSound('castle');
  else if (isCapture) playSound('capture');
  else playSound('move');

  checkLiveMoveQuality(moveRecord);

  renderBoard();
  updateMoves();
  checkGameStatus();
  updateEvaluation();

  if (gameEnded) return;

  if (gameMode === 'ai' || gameMode === 'rl') {
    if (game.turn() !== humanColor) scheduleAiMove();
    else startClock(game.turn());
  } else if (gameMode === 'guess') {
    handleGuessMoveSubmission(moveRecord);
  } else {
    startClock(game.turn());
  }
}

function scheduleAiMove() {
  clearTimeout(pendingAiTimer);
  startClock(game.turn());
  const delayByLevel = { easy: 350, medium: 450, hard: 550 };
  const delay = (delayByLevel[difficulty] || 450) + Math.random() * 150;
  pendingAiTimer = setTimeout(makeAIMove, delay);
}

// AI Move Execution
async function makeAIMove() {
  pendingAiTimer = null;
  if (paused || gameEnded || (gameMode !== 'ai' && gameMode !== 'rl') || game.turn() === humanColor) return;

  aiThinking = true;
  const thinkEl = document.getElementById('thinking');
  if (thinkEl) thinkEl.classList.remove('hidden');
  setStatus(gameMode === 'rl' ? 'Q-Learning RL Agent is selecting optimal action π(a|s)…' : 'ChessBot is calculating the best move…');

  let moveObj = null;

  // 0. If in RL mode, query Q-Learning Agent endpoint
  if (gameMode === 'rl' && API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/rl-move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen: game.fen(), epsilon: currentEpsilon })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.best_move && data.best_move.length >= 4) {
          moveObj = {
            from: data.best_move.slice(0, 2),
            to: data.best_move.slice(2, 4),
            promotion: data.best_move.length > 4 ? data.best_move[4] : 'q'
          };
          renderQTable(data.candidate_q_values);
        }
      }
    } catch (_) {}
  }

  // 1. Try Stockfish backend (when in AI mode and API_BASE is configured)
  if (!moveObj && gameMode === 'ai' && API_BASE) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/chess/get-move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen: game.fen(), level: difficulty }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data.best_move && data.best_move.length >= 4) {
        moveObj = {
          from: data.best_move.slice(0, 2),
          to: data.best_move.slice(2, 4),
          promotion: data.best_move.length > 4 ? data.best_move[4] : 'q'
        };
        updateConnectionStatus(true);
      }
    }
  } catch (_) {
    updateConnectionStatus(false);
  }
  }

  // 2. Fallback to smart local engine
  if (!moveObj) {
    const fallback = getSmartFallbackMove(game, difficulty);
    if (fallback) {
      moveObj = {
        from: fallback.from,
        to: fallback.to,
        promotion: fallback.promotion || 'q'
      };
    }
  }

  if (!moveObj) {
    setStatus('Game complete.');
    aiThinking = false;
    if (thinkEl) thinkEl.classList.add('hidden');
    return;
  }

  const isCapture = !!game.get(moveObj.to) || (game.get(moveObj.from)?.type === 'p' && moveObj.from[0] !== moveObj.to[0]);
  const isCastle = game.get(moveObj.from)?.type === 'k' && Math.abs(files.indexOf(moveObj.from[0]) - files.indexOf(moveObj.to[0])) > 1;

  const fenBefore = game.fen();
  const colorBefore = game.turn();
  const result = game.move(moveObj);
  if (!result) {
    aiThinking = false;
    if (thinkEl) thinkEl.classList.add('hidden');
    return;
  }

  const ply = gameMoveHistory.length + 1;
  const moveRecord = {
    ply,
    move_num: Math.floor((ply - 1) / 2) + 1,
    color: colorBefore,
    san: result.san,
    move_uci: `${moveObj.from}${moveObj.to}${result.promotion || ''}`,
    fen_before: fenBefore,
    fen_after: game.fen()
  };
  gameMoveHistory.push(moveRecord);

  lastMove = { from: moveObj.from, to: moveObj.to };
  hintMove = null;

  if (game.in_check()) playSound('check');
  else if (isCastle) playSound('castle');
  else if (isCapture) playSound('capture');
  else playSound('move');

  renderBoard();
  updateMoves();
  checkGameStatus();
  updateEvaluation();
  if (!gameEnded) startClock(game.turn());

  aiThinking = false;
  if (thinkEl) thinkEl.classList.add('hidden');
}

async function updateEvaluation() {
  if (!evalBarVisible) return;
  const fillEl = document.getElementById('evalFill');
  const scoreEl = document.getElementById('evalScore');
  if (!fillEl || !scoreEl) return;

  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen: game.fen(), depth: 10 })
      });
      if (res.ok) {
        const data = await res.json();
        const winChance = data.white_win_chance ?? 50.0;
        const fillPercent = flipped ? (100 - winChance) : winChance;
        fillEl.style.height = `${fillPercent}%`;
        scoreEl.textContent = data.display || '0.0';
        updateMLOutcomePrediction(data.cp);
        updateBlunderRiskTelemetry(data.cp);
        return;
      }
    } catch (_) {}
  }

  // Calibrated local alpha-beta + sigmoid evaluation
  const localEval = evaluatePositionLocal(game, 1, 45);
  const fillPercent = flipped ? (100 - localEval.win_chance) : localEval.win_chance;
  fillEl.style.height = `${fillPercent}%`;
  scoreEl.textContent = localEval.display;
  updateMLOutcomePrediction(localEval.cp);
  updateBlunderRiskTelemetry(localEval.cp);
}

function detectOpeningEco(history) {
  if (!history || history.length === 0) return 'C50';
  const sanList = history.map(m => (typeof m === 'string' ? m : (m.san || m.move_uci || '')));
  const str = sanList.slice(0, 6).join(' ');
  if (str.startsWith('e4 c5')) return 'B20'; // Sicilian Defense
  if (str.startsWith('e4 e6')) return 'C00'; // French Defense
  if (str.startsWith('e4 c6')) return 'B01'; // Caro-Kann Defense
  if (str.startsWith('d4 d5 c4') || str.startsWith('d4 d5')) return 'D00'; // Queen's Gambit / Pawn
  if (str.startsWith('d4 Nf6')) return 'A40'; // Indian Defense
  if (str.startsWith('e4 e5 Nf3 d6')) return 'C41'; // Philidor Defense
  if (str.startsWith('e4 e5 Nf3 Nc6 Bc4')) return 'C50'; // Italian Game
  if (str.startsWith('e4 e5')) return 'C50'; // Open Game
  if (str.startsWith('c4')) return 'A00'; // English Opening
  return 'C50';
}

async function updateMLOutcomePrediction(knownCp = null) {
  const whiteEl = document.getElementById('mlWhiteProb');
  const drawEl = document.getElementById('mlDrawProb');
  const blackEl = document.getElementById('mlBlackProb');
  if (!whiteEl || !drawEl || !blackEl) return;

  const userRating = (currentUser && currentUser.rating) ? currentUser.rating : 1200;
  const diffRatings = { easy: 900, medium: 1450, hard: 1950 };
  const aiRating = diffRatings[difficulty] || 1450;

  let whiteRating = 1200;
  let blackRating = 1200;

  if (gameMode === 'ai') {
    if (humanColor === 'w') {
      whiteRating = userRating;
      blackRating = aiRating;
    } else {
      whiteRating = aiRating;
      blackRating = userRating;
    }
  } else {
    whiteRating = userRating;
    blackRating = 1200;
  }

  const turns = game ? game.history().length : 0;
  const openingEco = detectOpeningEco(game ? game.history() : []);

  if (turns >= 8 && API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/predict-outcome`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          white_rating: whiteRating,
          black_rating: blackRating,
          turns: turns,
          opening_ply: Math.min(8, turns),
          opening_eco: openingEco,
          fen: game ? game.fen() : undefined
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.win_probability) {
          whiteEl.textContent = `White: ${Number(data.win_probability.white).toFixed(1)}%`;
          drawEl.textContent = `Draw: ${Number(data.win_probability.draw).toFixed(1)}%`;
          blackEl.textContent = `Black: ${Number(data.win_probability.black).toFixed(1)}%`;
          const tag = document.querySelector('.ml-model-tag');
          if (tag) {
            tag.textContent = `(${data.model_used || 'CE-2 model'} · ${data.predicted_winner})`;
          }
          return;
        }
      }
    } catch (_) {}
  }

  // Position-aware local outcome predictor (combines live tactical eval + Elo prior)
  const cp = typeof knownCp === 'number' ? knownCp : evaluatePositionLocal(game, 2).cp;
  const tag = document.querySelector('.ml-model-tag');

  if (game.in_checkmate()) {
    const whiteWon = game.turn() === 'b';
    whiteEl.textContent = `White: ${whiteWon ? '100.0' : '0.0'}%`;
    drawEl.textContent = 'Draw: 0.0%';
    blackEl.textContent = `Black: ${whiteWon ? '0.0' : '100.0'}%`;
    if (tag) tag.textContent = `(Checkmate · ${whiteWon ? 'White' : 'Black'} wins)`;
    return;
  }
  if (game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
    whiteEl.textContent = 'White: 0.0%';
    drawEl.textContent = 'Draw: 100.0%';
    blackEl.textContent = 'Black: 0.0%';
    if (tag) tag.textContent = '(Draw)';
    return;
  }

  // Blend position centipawn sigmoid (80% weight) with Elo prior (20% weight)
  const clampedCp = Math.max(-2000, Math.min(2000, cp));
  const posWhiteScore = 1.0 / (1.0 + Math.pow(10.0, -clampedCp / 400.0));
  const eloWhiteScore = 1.0 / (1.0 + Math.pow(10.0, -(whiteRating - blackRating) / 400.0));
  const blendedScore = turns === 0 ? eloWhiteScore : (0.82 * posWhiteScore + 0.18 * eloWhiteScore);

  // Draw probability peaks (~26%) when position is balanced and shrinks as advantage grows
  const absCp = Math.abs(clampedCp);
  const drawPct = Math.max(2.0, Math.min(28.0, 26.0 * Math.exp(-absCp / 320.0)));
  const decisivePool = 100.0 - drawPct;
  const wPct = blendedScore * decisivePool;
  const bPct = (1.0 - blendedScore) * decisivePool;

  whiteEl.textContent = `White: ${wPct.toFixed(1)}%`;
  drawEl.textContent = `Draw: ${drawPct.toFixed(1)}%`;
  blackEl.textContent = `Black: ${bPct.toFixed(1)}%`;
  if (tag) {
    const favored = wPct > bPct + 3 ? 'White favored' : bPct > wPct + 3 ? 'Black favored' : 'Balanced';
    tag.textContent = `(Position-aware · ${favored})`;
  }
}


async function requestHint() {
  if (paused || gameEnded || aiThinking || !canHumanMove()) return;
  setStatus('Calculating best move hint…');

  let moveStr = null;
  let evalText = '';

  try {
    const res = await fetch(`${API_BASE}/chess/get-hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen: game.fen(), level: 'hard' })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.best_move) {
        moveStr = data.best_move;
        evalText = `(Eval: ${data.evaluation || '0.0'})`;
      }
    }
  } catch (_) {}

  if (!moveStr) {
    const fallback = getSmartFallbackMove(game, 'hard');
    if (fallback) {
      moveStr = `${fallback.from}${fallback.to}`;
      evalText = '(Local AI)';
    }
  }

  if (moveStr && moveStr.length >= 4) {
    const from = moveStr.slice(0, 2);
    const to = moveStr.slice(2, 4);
    hintMove = { from, to };
    renderBoard();
    setStatus(`💡 Recommended move: ${from.toUpperCase()} → ${to.toUpperCase()} ${evalText}`);
  } else {
    setStatus('No hint found.');
  }
}

function undoMove() {
  if (gameEnded) return;
  if (gameMode === 'ai' && aiThinking) {
    clearTimeout(pendingAiTimer);
    aiThinking = false;
    const thinkEl = document.getElementById('thinking');
    if (thinkEl) thinkEl.classList.add('hidden');
  }

  const history = game.history();
  if (!history.length) {
    setStatus('No moves to undo.');
    return;
  }

  if (gameMode === 'ai') {
    if (game.turn() === humanColor && history.length >= 2) {
      game.undo();
      game.undo();
      gameMoveHistory.pop();
      gameMoveHistory.pop();
    } else {
      game.undo();
      gameMoveHistory.pop();
    }
  } else {
    game.undo();
    gameMoveHistory.pop();
  }

  const moves = game.history({ verbose: true });
  if (moves.length) {
    const prev = moves[moves.length - 1];
    lastMove = { from: prev.from, to: prev.to };
  } else {
    lastMove = null;
  }
  hintMove = null;
  selectedSquare = null;
  previewMoveIdx = null;

  renderBoard();
  updateMoves();
  checkGameStatus();
  updateEvaluation();
  startClock(game.turn());
  setStatus('Move undone.');
}

function resignGame() {
  if (gameEnded) return;
  if (game.history().length === 0) {
    setStatus('Match has not started yet. Make a move first or click Reset.');
    return;
  }
  if (gameMode === 'friend') {
    const loser = game.turn() === 'w' ? 'White' : 'Black';
    const winner = game.turn() === 'w' ? 'Black' : 'White';
    endGame(`${winner} wins!`, `${loser} resigned the match.`);
  } else {
    const winner = humanColor === 'w' ? 'Black (ChessBot)' : 'White (ChessBot)';
    endGame(`${winner} wins!`, 'You resigned the match.');
  }
}

function updateCapturedPieces() {
  const activeGame = getEffectiveGame();
  const initial = { p: 8, r: 2, n: 2, b: 2, q: 1 };
  const currentWhite = { p: 0, r: 0, n: 0, b: 0, q: 0 };
  const currentBlack = { p: 0, r: 0, n: 0, b: 0, q: 0 };

  for (let r = 1; r <= 8; r++) {
    for (const f of files) {
      const p = activeGame.get(`${f}${r}`);
      if (p && p.type !== 'k') {
        if (p.color === 'w') currentWhite[p.type]++;
        else currentBlack[p.type]++;
      }
    }
  }

  let whiteCapturedHtml = '';
  let whiteLostVal = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const lost = initial[t] - currentWhite[t];
    if (lost > 0) {
      whiteCapturedHtml += pieceMap[t.toUpperCase()].repeat(lost);
      whiteLostVal += lost * pieceValues[t];
    }
  }

  let blackCapturedHtml = '';
  let blackLostVal = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const lost = initial[t] - currentBlack[t];
    if (lost > 0) {
      blackCapturedHtml += pieceMap[t].repeat(lost);
      blackLostVal += lost * pieceValues[t];
    }
  }

  const whiteEl = document.querySelector('#whiteCaptured .captured-pieces');
  const blackEl = document.querySelector('#blackCaptured .captured-pieces');
  const whiteDiff = document.querySelector('#whiteCaptured .diff-tag');
  const blackDiff = document.querySelector('#blackCaptured .diff-tag');

  if (whiteEl) whiteEl.textContent = blackCapturedHtml;
  if (blackEl) blackEl.textContent = whiteCapturedHtml;

  const diff = blackLostVal - whiteLostVal;
  if (whiteDiff) whiteDiff.textContent = diff > 0 ? `+${diff}` : '';
  if (blackDiff) blackDiff.textContent = diff < 0 ? `+${Math.abs(diff)}` : '';
}

function updateMoves() {
  const history = game.history();
  document.getElementById('moveCount').textContent = history.length;
  const list = document.getElementById('moveList');
  if (!history.length) {
    list.innerHTML = '<div class="empty-moves">Your moves will appear here.</div>';
    return;
  }

  let html = '';
  for (let i = 0; i < history.length; i += 2) {
    html += `<div class="move-row"><span class="num">${i / 2 + 1}.</span><span>${history[i] || ''}</span><span>${history[i + 1] || ''}</span></div>`;
  }
  list.innerHTML = html;
  list.scrollTop = list.scrollHeight;
}

function checkGameStatus() {
  const whiteName = document.getElementById('whiteName')?.textContent || 'White';
  const blackName = document.getElementById('blackName')?.textContent || 'Black';

  if (game.in_checkmate()) {
    const winner = game.turn() === 'w' ? `${blackName} wins!` : `${whiteName} wins!`;
    endGame(winner, 'Checkmate — an excellent finish.');
    return;
  }
  if (game.in_draw()) {
    endGame('Draw game', 'The position is drawn.');
    return;
  }
  if (game.in_check()) {
    if (gameMode === 'friend') {
      const checkedPlayer = game.turn() === 'w' ? whiteName : blackName;
      setStatus(`⚠️ ${checkedPlayer} is in check!`);
    } else {
      setStatus(`${game.turn() === humanColor ? 'You are' : 'ChessBot is'} in check!`);
    }
  } else if (gameMode === 'friend') {
    const activePlayer = game.turn() === 'w' ? whiteName : blackName;
    const colorTag = game.turn() === 'w' ? 'White' : 'Black';
    setStatus(`👉 ${activePlayer}'s turn (${colorTag}) — Make your move.`);
  } else {
    setStatus(game.turn() === humanColor ? 'Your move — choose a piece.' : "ChessBot's move…");
  }
  updateTurnHighlight();
}

function syncUserStatsWithBackend() {
  if (!currentUser || !authToken) return;
  fetch(`${API_BASE}/auth/update-stats`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      wins: stats.wins,
      losses: stats.losses,
      draws: stats.draws,
      rating: currentUser.rating || 1200
    })
  }).then(res => res.json()).then(data => {
    if (data.user) {
      currentUser = data.user;
      localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
      updateAuthUI();
    }
  }).catch(() => {});
}

function saveGameToHistory(gameResult, resultReason) {
  if (!currentUser || !authToken || !backendConnected) return;

  // Build PGN-style move string from gameMoveHistory
  const movesPgn = gameMoveHistory.map((m, i) => {
    const prefix = i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : '';
    return prefix + (m.san || m.move || m);
  }).join(' ');

  // Duration: baseTime minus remaining time for player's color
  const elapsed = (humanColor === 'w')
    ? (baseTime - whiteTime)
    : (baseTime - blackTime);

  const ratingBefore = currentUser.rating || 1200;
  const ratingChange = gameResult === 'win' ? 15 : gameResult === 'loss' ? -12 : 0;
  const ratingAfter  = Math.max(400, ratingBefore + ratingChange);

  // Compute rough accuracy from graphPoints (centipawn loss proxy)
  let accWhite = 0, accBlack = 0;
  if (graphPoints && graphPoints.length > 1) {
    const losses = graphPoints.map((p, i) => i === 0 ? 0 : Math.abs(p - graphPoints[i - 1]));
    const avgLoss = losses.reduce((a, b) => a + b, 0) / Math.max(losses.length, 1);
    const acc = Math.max(0, Math.min(100, 100 - avgLoss / 5));
    accWhite = humanColor === 'w' ? acc : 100 - acc;
    accBlack = humanColor === 'b' ? acc : 100 - acc;
  }

  fetch(`${API_BASE}/chess/save-game`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      opponent:         gameMode === 'ai' ? `Stockfish AI (${difficulty})` : 'Player 2',
      game_mode:        gameMode,
      difficulty:       difficulty,
      player_color:     humanColor === 'w' ? 'white' : 'black',
      result:           gameResult,
      result_reason:    resultReason,
      moves_pgn:        movesPgn,
      total_moves:      gameMoveHistory.length,
      duration_seconds: Math.max(0, elapsed),
      rating_before:    ratingBefore,
      rating_after:     ratingAfter,
      rating_change:    ratingChange,
      accuracy_white:   parseFloat(accWhite.toFixed(1)),
      accuracy_black:   parseFloat(accBlack.toFixed(1)),
    })
  }).catch(() => {});
}

function endGame(title, sub) {
  if (gameEnded) return;
  gameEnded = true;
  stopClock();
  clearTimeout(pendingAiTimer);
  playSound('gameover');
  updateTurnHighlight();

  let gameResult = 'draw';
  if (gameMode === 'ai') {
    if (title.toLowerCase().includes('draw')) {
      stats.draws++;
      gameResult = 'draw';
    } else {
      const userWon = (humanColor === 'w' && title.includes('White')) || (humanColor === 'b' && title.includes('Black'));
      if (userWon) { stats.wins++; gameResult = 'win'; }
      else          { stats.losses++; gameResult = 'loss'; }
    }
    saveStats();
    syncUserStatsWithBackend();
    saveGameToHistory(gameResult, sub);
  }

  document.getElementById('gameResultText').textContent = title;
  document.getElementById('resultSubtext').textContent = sub;
  document.getElementById('resultIcon').textContent = title.toLowerCase().includes('draw') ? '½' : title.includes('Black') ? '♟' : '♙';
  document.getElementById('gameResultModal').classList.remove('hidden');
  updateTimers();

  // Run analysis automatically on game over
  if (gameMoveHistory.length > 0) {
    runGameAnalysis();
  }
}

function updateModeUI() {
  const isFriend = gameMode === 'friend';
  const isRL = gameMode === 'rl';
  const isGuess = gameMode === 'guess';

  if (isGuess) {
    document.getElementById('gameTitle').textContent = 'Grandmaster Tactical Challenge';
    document.getElementById('gameSubtitle').textContent = 'Test your tactical intuition against historic masterpieces by Morphy, Fischer, Kasparov, and Tal.';
    document.getElementById('modeLabel').textContent = 'GUESS MOVE';
    document.getElementById('arenaCurrentMode').textContent = 'GRANDMASTER TACTICAL TRAINER';
    document.getElementById('sideSection').classList.add('hidden');
    document.getElementById('difficultySection').classList.add('hidden');
    document.getElementById('friendSection').classList.add('hidden');
  } else if (isRL) {
    document.getElementById('gameTitle').textContent = 'Play vs Q-Learning RL Bot';
    document.getElementById('gameSubtitle').textContent = 'Challenge an autonomous Reinforcement Learning policy trained on Bellman state-action Q-values.';
    document.getElementById('modeLabel').textContent = 'Q-LEARNING RL';
    document.getElementById('arenaCurrentMode').textContent = 'REINFORCEMENT LEARNING AGENT (Q-BOT)';
    document.getElementById('sideSection').classList.remove('hidden');
    document.getElementById('difficultySection').classList.add('hidden');
    document.getElementById('friendSection').classList.add('hidden');
  } else if (isFriend) {
    document.getElementById('gameTitle').textContent = 'Play with a Friend';
    document.getElementById('gameSubtitle').textContent = 'Local 2-player mode — pass & play on the same screen.';
    document.getElementById('modeLabel').textContent = 'VS FRIEND';
    document.getElementById('arenaCurrentMode').textContent = 'LOCAL 2-PLAYER';
    document.getElementById('sideSection').classList.add('hidden');
    document.getElementById('difficultySection').classList.add('hidden');
    document.getElementById('friendSection').classList.remove('hidden');
  } else {
    document.getElementById('gameTitle').textContent = 'Challenge the AI';
    document.getElementById('gameSubtitle').textContent = 'Precision chess against Stockfish or built-in AI.';
    document.getElementById('modeLabel').textContent = 'VS AI';
    document.getElementById('arenaCurrentMode').textContent = `VS STOCKFISH AI (${difficulty.toUpperCase()})`;
    document.getElementById('sideSection').classList.remove('hidden');
    document.getElementById('difficultySection').classList.remove('hidden');
    document.getElementById('friendSection').classList.add('hidden');
  }

  const blackAvatar = document.getElementById('blackAvatar');
  const whiteAvatar = document.getElementById('whiteAvatar');

  if (isRL) {
    if (blackAvatar) {
      blackAvatar.className = 'avatar ai-avatar';
      blackAvatar.textContent = '🧠';
    }
    document.getElementById('blackName').textContent = 'Q-Bot RL Agent';
    document.getElementById('blackMeta').textContent = 'Q-Learning Policy · γ=0.95';
  } else if (isFriend) {
    if (blackAvatar) {
      blackAvatar.className = 'avatar friend-avatar';
      blackAvatar.textContent = '👤';
    }
    if (whiteAvatar) {
      whiteAvatar.className = 'avatar user-avatar';
      whiteAvatar.textContent = '👤';
    }
    // Cancel AI timers & hide thinking in friend mode
    clearTimeout(pendingAiTimer);
    aiThinking = false;
    document.getElementById('thinking')?.classList.add('hidden');

    const p1Name = currentUser?.display_name || document.getElementById('whitePlayerInput')?.value || 'Player 1';
    const p2Name = document.getElementById('blackPlayerInput')?.value || 'Player 2';
    document.getElementById('whiteName').textContent = p1Name;
    document.getElementById('blackName').textContent = p2Name;
    document.getElementById('whiteMeta').textContent = 'White · Pass & Play';
    document.getElementById('blackMeta').textContent = 'Black · Pass & Play';
  } else {
    if (blackAvatar) {
      blackAvatar.className = 'avatar ai-avatar';
      blackAvatar.textContent = '🤖';
    }
    if (whiteAvatar) {
      whiteAvatar.className = 'avatar user-avatar';
      whiteAvatar.textContent = '♙';
    }
    const myName = currentUser?.display_name || (humanColor === 'w' ? 'You' : 'ChessBot AI');
    document.getElementById('blackName').textContent = humanColor === 'w' ? 'ChessBot AI' : myName;
    document.getElementById('whiteName').textContent = humanColor === 'w' ? myName : 'ChessBot AI';
    const aiRating = document.getElementById('rating')?.textContent || '1400';
    document.getElementById('blackMeta').textContent = humanColor === 'w' ? `Stockfish Engine · ${aiRating}` : 'Black · Player';
    document.getElementById('whiteMeta').textContent = humanColor === 'w' ? 'White · Player' : `Stockfish Engine · ${aiRating}`;
  }

  // Synchronize side-panel mode buttons
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.mode === gameMode);
  });

  updateConnectionStatus(backendConnected);
  updateTurnHighlight();
}

function resetGame() {
  game.reset();
  whiteTime = blackTime = baseTime;
  paused = false;
  gameEnded = false;
  aiThinking = false;
  selectedSquare = null;
  lastMove = null;
  hintMove = null;
  pendingPromotion = null;
  gameMoveHistory = [];
  previewMoveIdx = null;
  currentAnalysisReport = null;
  selectedAnalysisMoveIdx = null;
  graphPoints = [];
  clearInterval(autoPlayInterval);
  autoPlayInterval = null;

  stopClock();
  clearTimeout(pendingAiTimer);
  document.getElementById('gameResultModal').classList.add('hidden');
  document.getElementById('promotionModal').classList.add('hidden');
  document.getElementById('pauseBtn').textContent = 'Ⅱ Pause';
  document.getElementById('scrubAutoPlayBtn').textContent = '▶ Auto';

  // Clear analysis UI
  document.getElementById('whiteAccuracyVal').textContent = '--%';
  document.getElementById('blackAccuracyVal').textContent = '--%';
  document.getElementById('whiteAcplVal').textContent = 'Accuracy';
  document.getElementById('blackAcplVal').textContent = 'Accuracy';
  document.getElementById('selectedMoveBox').classList.add('hidden');
  document.getElementById('highlightsList').innerHTML = '<div class="empty-highlights">Play moves and click "Run Analysis" to highlight your best moves and blunders.</div>';
  document.getElementById('analysisStatus').textContent = 'Click "Run Analysis" to evaluate the game with Stockfish.';
  ['W', 'B'].forEach(c => {
    ['Brilliant', 'Best', 'Exc', 'Good', 'Inacc', 'Mistake', 'Blunder'].forEach(k => {
      const el = document.getElementById(`cnt${c}${k}`);
      if (el) el.textContent = '0';
    });
  });

  const canvas = document.getElementById('analysisCanvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  rotateTip();
  updateModeUI();
  updateMLOutcomePrediction();
  updateTimers();
  updateMoves();
  renderBoard();
  updateEvaluation();

  if (gameMode === 'ai' && humanColor === 'b') {
    setStatus('ChessBot is making the first move…');
    scheduleAiMove();
  } else {
    setStatus(gameMode === 'friend' ? 'White to move — Player 1 starts.' : 'Your move — choose a piece.');
    if (baseTime > 0) startClock('w');
  }
}

// =========================================================
// DEEP GAME ANALYSIS & MOVE QUALITY GRAPH
// =========================================================
function analyzeGameClientSide(movesData) {
  if (!movesData || !movesData.length) {
    return {
      white_accuracy: 100.0,
      black_accuracy: 100.0,
      white_acpl: 0.0,
      black_acpl: 0.0,
      counts: {
        w: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        b: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
      },
      moves: []
    };
  }

  const posEvals = [];
  const startG = new Chess(movesData[0].fen_before);
  const startEval = evaluatePositionLocal(startG, 1);
  posEvals.push(startEval);

  for (const m of movesData) {
    const g = new Chess(m.fen_after);
    posEvals.push(evaluatePositionLocal(g, 1));
  }

  const analyzedMoves = [];
  const wAccs = [];
  const bAccs = [];
  const wCpls = [];
  const bCpls = [];
  const counts = {
    w: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    b: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
  };

  movesData.forEach((m, idx) => {
    const before = posEvals[idx];
    const after = posEvals[idx + 1];
    const color = m.color;

    const playerBefore = color === 'w' ? before.cp : -before.cp;
    const playerAfter = color === 'w' ? after.cp : -after.cp;
    const cpl = Math.max(0, Math.min(1000, playerBefore - playerAfter));

    const gBefore = new Chess(m.fen_before);
    const smart = getSmartFallbackMove(gBefore, 'medium', 30);
    const isBest = smart && (smart.from === m.move_uci.slice(0, 2) && smart.to === m.move_uci.slice(2, 4));

    let classification = 'good';
    let moveAcc = 100.0;

    if (m.san.includes('#') || (isBest && playerBefore <= 50 && playerAfter >= 200)) {
      classification = 'brilliant';
      moveAcc = 100.0;
    } else if (isBest || cpl <= 15) {
      classification = 'best';
      moveAcc = 100.0;
    } else if (cpl <= 40) {
      classification = 'excellent';
      moveAcc = Math.max(92, 100.0 * Math.exp(-0.012 * cpl));
    } else if (cpl <= 85) {
      classification = 'good';
      moveAcc = Math.max(78, 100.0 * Math.exp(-0.012 * cpl));
    } else if (cpl <= 160) {
      classification = 'inaccuracy';
      moveAcc = Math.max(55, 100.0 * Math.exp(-0.012 * cpl));
    } else if (cpl <= 320) {
      classification = 'mistake';
      moveAcc = Math.max(30, 100.0 * Math.exp(-0.012 * cpl));
    } else {
      classification = 'blunder';
      moveAcc = Math.max(5, 100.0 * Math.exp(-0.012 * cpl));
    }

    moveAcc = Math.round(moveAcc * 10) / 10;
    if (color === 'w') {
      wAccs.push(moveAcc);
      wCpls.push(cpl);
      counts.w[classification]++;
    } else {
      bAccs.push(moveAcc);
      bCpls.push(cpl);
      counts.b[classification]++;
    }

    analyzedMoves.push({
      ply: idx + 1,
      move_num: Math.floor(idx / 2) + 1,
      color: color,
      san: m.san,
      move_uci: m.move_uci,
      best_move: smart ? `${smart.from}${smart.to}` : m.move_uci,
      eval_display: (after.cp / 100.0).toFixed(1),
      eval_cp: after.cp,
      white_win_chance: after.win_chance,
      cpl: cpl,
      accuracy: moveAcc,
      classification: classification
    });
  });

  const whiteAcc = wAccs.length ? Math.round((wAccs.reduce((a, b) => a + b, 0) / wAccs.length) * 10) / 10 : 100.0;
  const blackAcc = bAccs.length ? Math.round((bAccs.reduce((a, b) => a + b, 0) / bAccs.length) * 10) / 10 : 100.0;
  const whiteAcpl = wCpls.length ? Math.round((wCpls.reduce((a, b) => a + b, 0) / wCpls.length)) : 0;
  const blackAcpl = bCpls.length ? Math.round((bCpls.reduce((a, b) => a + b, 0) / bCpls.length)) : 0;

  return {
    white_accuracy: whiteAcc,
    black_accuracy: blackAcc,
    white_acpl: whiteAcpl,
    black_acpl: blackAcpl,
    counts: counts,
    moves: analyzedMoves,
    initial_eval: posEvals[0]
  };
}

async function runGameAnalysis() {
  if (!gameMoveHistory.length) {
    document.getElementById('analysisStatus').textContent = 'Make some moves first to analyze the match.';
    return;
  }

  const runBtn = document.getElementById('runAnalysisBtn');
  if (runBtn) runBtn.disabled = true;
  document.getElementById('analysisStatus').textContent = API_BASE
    ? 'Analyzing match with Stockfish engine…'
    : 'Analyzing match with local tactical engine…';

  let report = null;
  let usedBackend = false;
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/analyze-game`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moves: gameMoveHistory, depth: 8 })
      });
      if (res.ok) {
        report = await res.json();
        usedBackend = !!(report && report.moves && report.moves.length);
      }
    } catch (e) {
      console.warn('Backend analyze unavailable, running local analysis:', e);
    }
  }

  if (!report || !report.moves || !report.moves.length) {
    report = analyzeGameClientSide(gameMoveHistory);
  }

  currentAnalysisReport = report;
  displayAnalysisReport(report);
  requestAnimationFrame(() => drawAdvantageGraph(report));
  populateHighlights(report);

  if (runBtn) runBtn.disabled = false;
  document.getElementById('analysisStatus').textContent = `Analysis complete (${usedBackend ? 'Stockfish' : 'Local Engine'}): ${report.moves.length} moves evaluated.`;
}

function displayAnalysisReport(report) {
  document.getElementById('whiteAccuracyVal').textContent = `${report.white_accuracy}%`;
  document.getElementById('blackAccuracyVal').textContent = `${report.black_accuracy}%`;
  document.getElementById('whiteAcplVal').textContent = `${report.white_acpl || 0} ACPL`;
  document.getElementById('blackAcplVal').textContent = `${report.black_acpl || 0} ACPL`;

  const counts = report.counts || {
    w: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    b: { brilliant: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
  };

  const map = {
    Brilliant: 'brilliant',
    Best: 'best',
    Exc: 'excellent',
    Good: 'good',
    Inacc: 'inaccuracy',
    Mistake: 'mistake',
    Blunder: 'blunder'
  };

  Object.entries(map).forEach(([key, valKey]) => {
    const wEl = document.getElementById(`cntW${key}`);
    const bEl = document.getElementById(`cntB${key}`);
    if (wEl) wEl.textContent = counts.w[valKey] || 0;
    if (bEl) bEl.textContent = counts.b[valKey] || 0;
  });
}

// =========================================================
// INTERACTIVE ADVANTAGE & MOVE QUALITY GRAPH
// =========================================================
function updateGraphLegend() {
  const legendEl = document.querySelector('#analysisPanel .graph-legend');
  if (!legendEl) return;
  let whiteLabel = 'White';
  let blackLabel = 'Black';
  if (gameMode === 'ai' || gameMode === 'rl') {
    const botLabel = gameMode === 'rl' ? 'Q-Bot RL' : 'ChessBot AI';
    whiteLabel = humanColor === 'w' ? 'You (White)' : `${botLabel} (White)`;
    blackLabel = humanColor === 'b' ? 'You (Black)' : `${botLabel} (Black)`;
  }
  legendEl.innerHTML = `
    <span class="legend-item"><i class="dot" style="background:#38bdf8"></i> ${whiteLabel}</span>
    <span class="legend-item"><i class="dot" style="background:#c084fc"></i> ${blackLabel}</span>
  `;
}

function drawAdvantageGraph(report) {
  const canvas = document.getElementById('analysisCanvas');
  if (!canvas || !report || !report.moves) return;

  updateGraphLegend();

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width > 10 ? rect.width : (canvas.parentElement?.clientWidth || Number(canvas.getAttribute('width')) || 460);
  const h = rect.height > 10 ? rect.height : (Number(canvas.getAttribute('height')) || 200);

  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const moves = report.moves;
  if (!moves.length) return;

  // Compute centipawn points (clamp between -800 and +800 for smooth visualization)
  const evals = [0]; // starting position equality
  moves.forEach(m => {
    const cp = m.eval_cp ?? 0;
    evals.push(Math.max(-800, Math.min(800, cp)));
  });

  const totalPoints = evals.length;
  const stepX = (w - 30) / Math.max(1, totalPoints - 1);
  const midY = h / 2;

  // 1. Draw Midline (Equality zero line)
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.moveTo(15, midY);
  ctx.lineTo(w - 15, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Calculate coordinates
  const coords = evals.map((val, idx) => {
    const x = 15 + idx * stepX;
    const y = midY - (val / 800) * (midY - 18);
    return { x, y, val, idx };
  });

  // 2. Draw Area Fills (White Advantage Cyan above, Black/Bot Advantage Purple below)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(coords[0].x, midY);
  coords.forEach(pt => ctx.lineTo(pt.x, pt.y));
  ctx.lineTo(coords[coords.length - 1].x, midY);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 10, 0, h - 10);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
  grad.addColorStop(0.48, 'rgba(56, 189, 248, 0.06)');
  grad.addColorStop(0.52, 'rgba(192, 132, 252, 0.06)');
  grad.addColorStop(1, 'rgba(192, 132, 252, 0.35)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // 3. Draw Advantage Curve colored by player/bot side (White = #38bdf8, Black/Bot = #c084fc)
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < moves.length; i++) {
    const fromPt = coords[i];
    const toPt = coords[i + 1];
    const isWhiteMove = moves[i].color === 'w';
    ctx.beginPath();
    ctx.strokeStyle = isWhiteMove ? '#38bdf8' : '#c084fc';
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.lineTo(toPt.x, toPt.y);
    ctx.stroke();
  }

  // 4. Draw Selected Move Scrubber Line
  if (selectedAnalysisMoveIdx !== null && selectedAnalysisMoveIdx < moves.length) {
    const selPt = coords[selectedAnalysisMoveIdx + 1];
    if (selPt) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(229, 169, 75, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.moveTo(selPt.x, 6);
      ctx.lineTo(selPt.x, h - 6);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 5. Draw Move Points (Player/Bot side color + quality ring for key moments)
  graphPoints = [];
  moves.forEach((m, idx) => {
    const pt = coords[idx + 1];
    graphPoints.push({
      x: pt.x,
      y: pt.y,
      move: m,
      idx: idx
    });

    const isSelected = (selectedAnalysisMoveIdx === idx);
    const sideColor = m.color === 'w' ? '#38bdf8' : '#c084fc';

    let fillColor = sideColor;
    let radius = 3.8;
    let ringColor = m.color === 'w' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(192, 132, 252, 0.35)';

    if (m.classification === 'brilliant') {
      fillColor = '#06b6d4';
      radius = 5.5;
      ringColor = 'rgba(6, 182, 212, 0.85)';
    } else if (m.classification === 'best') {
      fillColor = '#10b981';
      radius = 4.8;
      ringColor = sideColor;
    } else if (m.classification === 'mistake') {
      fillColor = '#f97316';
      radius = 4.8;
      ringColor = 'rgba(249, 115, 22, 0.65)';
    } else if (m.classification === 'blunder') {
      fillColor = '#ef4444';
      radius = 5.5;
      ringColor = 'rgba(239, 68, 68, 0.9)';
    }

    if (isSelected) {
      radius += 2.2;
      ringColor = '#ffffff';
    }

    if (ringColor) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = ringColor;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = '#0b0e14';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

window.addEventListener('resize', () => {
  if (currentAnalysisReport) {
    requestAnimationFrame(() => drawAdvantageGraph(currentAnalysisReport));
  }
});

// Scrubber & Board Preview
function selectAnalysisMove(idx) {
  if (!currentAnalysisReport || !currentAnalysisReport.moves[idx]) return;
  selectedAnalysisMoveIdx = idx;
  previewMoveIdx = idx;

  const m = currentAnalysisReport.moves[idx];

  // Update selected move box
  const box = document.getElementById('selectedMoveBox');
  const badge = document.getElementById('boxMoveBadge');
  const title = document.getElementById('boxMoveTitle');
  const evalEl = document.getElementById('boxMoveEval');
  const suggestEl = document.getElementById('boxEngineSuggest');

  if (box && badge && title && evalEl && suggestEl) {
    box.classList.remove('hidden');
    badge.className = `class-badge ${m.classification}`;
    badge.textContent = {
      brilliant: '!! Brilliant',
      best: '★ Best',
      excellent: '✓ Excellent',
      good: '👍 Good',
      inaccuracy: '?! Inaccuracy',
      mistake: '? Mistake',
      blunder: '?? Blunder'
    }[m.classification] || m.classification.toUpperCase();

    title.textContent = `Move ${m.move_num} (${m.color === 'w' ? 'White' : 'Black'}): ${m.san}`;
    evalEl.textContent = `Eval: ${m.eval_display}`;
    suggestEl.textContent = (m.classification === 'best' || m.classification === 'brilliant') ? 'Engine: Found Best Move!' : `Stockfish: ${m.best_move || 'Alternative'}`;
  }

  renderBoard();
  drawAdvantageGraph(currentAnalysisReport);
}

function exitScrubPreview() {
  previewMoveIdx = null;
  renderBoard();
  document.getElementById('selectedMoveBox')?.classList.add('hidden');
  if (currentAnalysisReport) {
    drawAdvantageGraph(currentAnalysisReport);
  }
}

// Populate Key Moments & Best Moves
function populateHighlights(report) {
  const container = document.getElementById('highlightsList');
  if (!container || !report || !report.moves) return;

  const highlights = [];
  report.moves.forEach((m, idx) => {
    if (m.classification === 'brilliant' || m.classification === 'best' || m.classification === 'blunder') {
      highlights.push({ move: m, idx });
    }
  });

  if (!highlights.length) {
    container.innerHTML = '<div class="empty-highlights">Solid game! No critical blunders or decisive turning points detected.</div>';
    return;
  }

  let html = '';
  highlights.slice(0, 10).forEach(h => {
    const m = h.move;
    const badgeClass = m.classification;
    const badgeText = {
      brilliant: '!! Brilliant',
      best: '★ Best Move',
      blunder: '?? Blunder'
    }[m.classification] || m.classification.toUpperCase();

    html += `
      <div class="highlight-chip" data-idx="${h.idx}">
        <div class="chip-meta">
          <span class="class-badge ${badgeClass}">${badgeText}</span>
          <strong>${m.color === 'w' ? 'White' : 'Black'} ${m.move_num}. ${m.san}</strong>
        </div>
        <span>${m.eval_display}</span>
      </div>
    `;
  });

  container.innerHTML = html;

  container.querySelectorAll('.highlight-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const idx = parseInt(chip.dataset.idx, 10);
      selectAnalysisMove(idx);
    });
  });
}

// Canvas Mouse Interactions
const canvasEl = document.getElementById('analysisCanvas');
const tooltipEl = document.getElementById('graphTooltip');

if (canvasEl) {
  canvasEl.addEventListener('mousemove', (e) => {
    if (!graphPoints.length) return;
    const rect = canvasEl.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Find closest point
    let closest = null;
    let minDist = Infinity;
    graphPoints.forEach(pt => {
      const dist = Math.hypot(pt.x - mx, pt.y - my);
      if (dist < minDist) {
        minDist = dist;
        closest = pt;
      }
    });

    if (closest && minDist < 24) {
      const m = closest.move;
      tooltipEl.innerHTML = `
        <strong>Move ${m.move_num} (${m.color === 'w' ? 'White' : 'Black'}): ${m.san}</strong><br/>
        Eval: <b>${m.eval_display}</b> · <span class="class-badge ${m.classification}">${m.classification.toUpperCase()}</span>
      `;
      tooltipEl.style.left = `${closest.x}px`;
      tooltipEl.style.top = `${closest.y}px`;
      tooltipEl.classList.remove('hidden');
    } else {
      tooltipEl.classList.add('hidden');
    }
  });

  canvasEl.addEventListener('mouseleave', () => {
    tooltipEl?.classList.add('hidden');
  });

  canvasEl.addEventListener('click', (e) => {
    if (!graphPoints.length) return;
    const rect = canvasEl.getBoundingClientRect();
    const mx = e.clientX - rect.left;

    let closest = null;
    let minDist = Infinity;
    graphPoints.forEach(pt => {
      const dist = Math.abs(pt.x - mx);
      if (dist < minDist) {
        minDist = dist;
        closest = pt;
      }
    });

    if (closest) {
      selectAnalysisMove(closest.idx);
    }
  });
}

// Scrubber Controls
document.getElementById('scrubStartBtn')?.addEventListener('click', () => {
  if (currentAnalysisReport?.moves.length) selectAnalysisMove(0);
});

document.getElementById('scrubPrevBtn')?.addEventListener('click', () => {
  if (!currentAnalysisReport?.moves.length) return;
  const cur = selectedAnalysisMoveIdx ?? currentAnalysisReport.moves.length - 1;
  if (cur > 0) selectAnalysisMove(cur - 1);
});

document.getElementById('scrubNextBtn')?.addEventListener('click', () => {
  if (!currentAnalysisReport?.moves.length) return;
  const cur = selectedAnalysisMoveIdx ?? -1;
  if (cur < currentAnalysisReport.moves.length - 1) selectAnalysisMove(cur + 1);
});

document.getElementById('scrubEndBtn')?.addEventListener('click', () => {
  if (currentAnalysisReport?.moves.length) {
    selectAnalysisMove(currentAnalysisReport.moves.length - 1);
  }
});

document.getElementById('scrubAutoPlayBtn')?.addEventListener('click', () => {
  if (!currentAnalysisReport?.moves.length) return;
  const btn = document.getElementById('scrubAutoPlayBtn');

  if (autoPlayInterval) {
    clearInterval(autoPlayInterval);
    autoPlayInterval = null;
    btn.textContent = '▶ Auto';
    return;
  }

  btn.textContent = '⏸ Pause';
  if (selectedAnalysisMoveIdx === null || selectedAnalysisMoveIdx >= currentAnalysisReport.moves.length - 1) {
    selectAnalysisMove(0);
  }

  autoPlayInterval = setInterval(() => {
    if (selectedAnalysisMoveIdx < currentAnalysisReport.moves.length - 1) {
      selectAnalysisMove(selectedAnalysisMoveIdx + 1);
    } else {
      clearInterval(autoPlayInterval);
      autoPlayInterval = null;
      btn.textContent = '▶ Auto';
    }
  }, 1200);
});

// =========================================================
// 1,500-YEAR HERO SHOWCASE MINI-BOARD (CHATURANGA, FISCHER, ALPHAZERO)
// =========================================================
const SHOWCASE_COLLECTIONS = {
  chaturanga: {
    title: "Dilaram's Mansuba (Chaturanga, c. 840 CE)",
    sub: '"Sacrifice your two rooks, not me!" · The oldest recorded tactical sacrifice in history.',
    status: 'Position loaded: Dilaram\'s Mansuba (c. 840 CE) — White sacrifices two rooks to deliver checkmate!',
    moves: [
      { fen: '5r1k/6p1/5N1p/8/8/8/1R5R/K7 w - - 0 1', label: 'c. 840 CE: White faces checkmate... but finds the brilliant sacrifice!' },
      { fen: '5r1R/6p1/5N1p/8/8/8/1R6/K6k b - - 1 1', label: '1. Rh8+!! (White sacrifices the 1st rook)' },
      { fen: '7k/6p1/5N1p/5B2/8/8/1R6/K7 w - - 0 2', label: '2. Bf5+ Kg8 (Discovered check from elephant/bishop)' },
      { fen: '5r1R/6p1/5N1p/5B2/8/8/8/K6k b - - 1 2', label: '3. Rh8+!! (White sacrifices the 2nd rook!)' },
      { fen: '7k/6P1/5N1p/5B2/8/8/8/K7 b - - 0 3', label: '4. g7# (Pawn delivers checkmate — Dilaram is saved!)' }
    ]
  },
  fischer: {
    title: 'Bobby Fischer vs Donald Byrne (1956)',
    sub: '"The Game of the Century" · 17... Be6!! Queen sacrifice.',
    status: 'Position loaded: Bobby Fischer vs Donald Byrne (1956) — The pinnacle of human tactical genius.',
    moves: [
      { fen: 'r3k2r/pp3ppp/2n1b3/2b5/8/4PN2/PP3PPP/R1B1KB1R w KQkq - 0 17', label: '17. Be6!! (Fischer sacrifices Queen)' },
      { fen: 'r3k2r/pp3ppp/1Bn1b3/2b5/8/4PN2/PP3PPP/R3KB1R b KQkq - 0 17', label: '18. Bxc4+ (Fischer strikes)' },
      { fen: 'r3k2r/pp3ppp/1Bn1b3/8/2b5/4PN2/PP3PPP/R3K2R w KQkq - 0 18', label: '19. Kg1 Ne2+' },
      { fen: 'r3k2r/pp3ppp/1Bn1b3/8/2b5/4PN2/PP2nPPP/R5KR w - - 1 19', label: '20. Kf1 Nxd4+ (Discovered check)' },
      { fen: 'r3k2r/pp3ppp/1Bn1b3/8/2bn4/4PN2/PP3PPP/R4K1R w - - 2 20', label: '21. Kg1 axb6' },
      { fen: 'r3k2r/1p3ppp/1pn1b3/8/2bn4/4PN2/PP3PPP/R5KR b - - 0 21', label: 'Fischer converts the historic win!' }
    ]
  },
  alphazero: {
    title: 'AlphaZero vs Stockfish (2017)',
    sub: 'Deep Neural Intuition · Revolutionary positional squeeze.',
    status: 'Position loaded: AlphaZero vs Stockfish (2017) — Deep reinforcement learning unlocks new chess dimensions.',
    moves: [
      { fen: 'r1bq1rk1/1p2bppp/p1nppn2/8/2PNP3/2N1BP2/PP2B1PP/R2Q1RK1 w - - 0 11', label: 'Move 11: Deep neural self-play begins long-term positional bind' },
      { fen: 'r1bq1rk1/1p2bppp/p1nppn2/8/2PNP1P1/2N1BP2/PP2B2P/R2Q1RK1 b - - 0 11', label: '12. g4! (AlphaZero initiates aggressive flank expansion)' },
      { fen: 'r1bq1rk1/1p2bpp1/p1nppn1p/8/2PNP1P1/2N1BP2/PP2B2P/R2Q1RK1 w - - 0 12', label: '12... h6 13. Qd2 (Coordinating neural battery)' },
      { fen: 'r1bq1rk1/1p2bpp1/p1nppn1p/8/2PNP1P1/2N1B3/PP1QB2P/R4RK1 b - - 2 13', label: 'AlphaZero locks the position with superhuman positional clarity!' }
    ]
  }
};

let currentShowcaseEra = 'chaturanga';
let showcaseStep = 0;
let showcaseInterval = null;

function renderHeroShowcaseBoard() {
  const showcaseEl = document.getElementById('heroShowcaseBoard');
  if (!showcaseEl) return;

  showcaseEl.innerHTML = '';
  const currentCollection = SHOWCASE_COLLECTIONS[currentShowcaseEra] || SHOWCASE_COLLECTIONS.chaturanga;
  const currentPos = currentCollection.moves[showcaseStep] || currentCollection.moves[0];
  const demoGame = new Chess(currentPos.fen);
  const titleEl = document.getElementById('showcaseOpeningTitle');
  const subEl = document.getElementById('showcaseOpeningSub');

  if (titleEl) titleEl.textContent = currentCollection.title;
  if (subEl) subEl.textContent = currentPos.label;

  for (let r = 8; r >= 1; r--) {
    for (let f = 0; f < 8; f++) {
      const sq = `${files[f]}${r}`;
      const piece = demoGame.get(sq);
      const light = (f + r) % 2 === 0;
      const el = document.createElement('div');
      el.className = `sc-sq ${light ? 'light' : 'dark'}`;
      if (piece) {
        el.textContent = pieceMap[piece.color === 'w' ? piece.type.toUpperCase() : piece.type];
      }
      showcaseEl.appendChild(el);
    }
  }
}

document.getElementById('showcaseEraTabs')?.querySelectorAll('.sc-era-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sc-era-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentShowcaseEra = btn.dataset.era;
    showcaseStep = 0;
    if (showcaseInterval) {
      clearInterval(showcaseInterval);
      showcaseInterval = null;
      const playBtn = document.getElementById('showcasePlayBtn');
      if (playBtn) playBtn.textContent = '▶ Auto Play';
    }
    renderHeroShowcaseBoard();
  });
});

document.getElementById('showcasePrevBtn')?.addEventListener('click', () => {
  const moves = SHOWCASE_COLLECTIONS[currentShowcaseEra]?.moves || [];
  if (!moves.length) return;
  showcaseStep = (showcaseStep - 1 + moves.length) % moves.length;
  renderHeroShowcaseBoard();
});

document.getElementById('showcaseNextBtn')?.addEventListener('click', () => {
  const moves = SHOWCASE_COLLECTIONS[currentShowcaseEra]?.moves || [];
  if (!moves.length) return;
  showcaseStep = (showcaseStep + 1) % moves.length;
  renderHeroShowcaseBoard();
});

document.getElementById('showcasePlayBtn')?.addEventListener('click', () => {
  const btn = document.getElementById('showcasePlayBtn');
  if (showcaseInterval) {
    clearInterval(showcaseInterval);
    showcaseInterval = null;
    btn.textContent = '▶ Auto Play';
    return;
  }
  btn.textContent = '⏸ Pause';
  showcaseInterval = setInterval(() => {
    const moves = SHOWCASE_COLLECTIONS[currentShowcaseEra]?.moves || [];
    if (!moves.length) return;
    showcaseStep = (showcaseStep + 1) % moves.length;
    renderHeroShowcaseBoard();
  }, 1600);
});

document.getElementById('showcaseTryBtn')?.addEventListener('click', () => {
  const collection = SHOWCASE_COLLECTIONS[currentShowcaseEra] || SHOWCASE_COLLECTIONS.chaturanga;
  switchView('arena');
  game.load(collection.moves[0].fen);
  renderBoard();
  setStatus(collection.status);
});

// Telemetry Neural Inference Simulation
document.getElementById('simInferenceBtn')?.addEventListener('click', () => {
  const evalEl = document.getElementById('telemetryEval');
  const whiteWinEl = document.getElementById('telemetryWhiteWin');
  const drawEl = document.getElementById('telemetryDraw');
  const blackWinEl = document.getElementById('telemetryBlackWin');
  const probTextEl = document.getElementById('telemetryProbText');
  const nodesEl = document.getElementById('telemetryNodes');
  const simBtn = document.getElementById('simInferenceBtn');

  if (simBtn) {
    simBtn.textContent = '⚡ Computing Tensors…';
    simBtn.disabled = true;
  }

  setTimeout(() => {
    const cp = (Math.random() * 2.8 - 0.4).toFixed(2);
    const winPct = Math.min(96, Math.max(4, Math.round(100 / (1 + Math.pow(10, -parseFloat(cp) / 4)))));
    const drawPct = Math.min(45, Math.max(10, Math.round((100 - winPct) * 0.65)));
    const blackWinPct = Math.max(2, 100 - winPct - drawPct);
    const nodes = (115 + Math.random() * 25).toFixed(1);

    if (evalEl) {
      evalEl.textContent = (parseFloat(cp) >= 0 ? '+' : '') + cp;
      evalEl.className = 't-value ' + (parseFloat(cp) >= 0 ? 'eval-positive' : 'eval-negative');
    }
    if (whiteWinEl) {
      whiteWinEl.style.width = `${winPct}%`;
      whiteWinEl.textContent = `${winPct}%`;
    }
    if (drawEl) {
      drawEl.style.width = `${drawPct}%`;
      drawEl.textContent = `${drawPct}%`;
    }
    if (blackWinEl) {
      blackWinEl.style.width = `${blackWinPct}%`;
      blackWinEl.textContent = `${blackWinPct}%`;
    }
    if (probTextEl) {
      probTextEl.textContent = `${winPct}% White · ${drawPct}% Draw · ${blackWinPct}% Black`;
    }
    if (nodesEl) {
      nodesEl.textContent = `${nodes}M`;
    }
    if (simBtn) {
      simBtn.textContent = '✓ Tensor Pass Complete';
      setTimeout(() => {
        simBtn.textContent = '⚡ Simulate Neural Inference';
        simBtn.disabled = false;
      }, 1000);
    }
  }, 400);
});

// =========================================================
// EVENT LISTENERS & INITIALIZATION
// =========================================================
// Navigation buttons
document.getElementById('navBrandLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  switchView('landing');
});
document.getElementById('navHomeBtn')?.addEventListener('click', () => switchView('landing'));
document.getElementById('navArenaBtn')?.addEventListener('click', () => switchView('arena'));
document.getElementById('navReviewBtn')?.addEventListener('click', () => switchView('review'));
document.getElementById('navHeritageBtn')?.addEventListener('click', () => switchView('heritage'));
document.getElementById('navNeuralBtn')?.addEventListener('click', () => switchView('neuralTech'));
document.getElementById('topPlayNowBtn')?.addEventListener('click', () => switchView('arena'));
document.getElementById('backToHomeBtn')?.addEventListener('click', () => switchView('landing'));

// Hero CTAs
document.getElementById('heroPlayAiBtn')?.addEventListener('click', () => {
  gameMode = 'ai';
  updateModeUI();
  updateMLOutcomePrediction();
  resetGame();
  switchView('arena');
});
document.getElementById('heroPlayFriendBtn')?.addEventListener('click', () => {
  gameMode = 'friend';
  updateModeUI();
  updateMLOutcomePrediction();
  resetGame();
  switchView('arena');
});
document.getElementById('heroOpenReviewBtn')?.addEventListener('click', () => {
  switchView('review');
});
document.getElementById('footerPlayBtn')?.addEventListener('click', () => {
  switchView('arena');
});

// Mode & Gladiator Launchers
document.querySelectorAll('[data-start-mode]').forEach(btn => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.startMode;
    const diff = btn.dataset.startDiff;
    if (diff) {
      difficulty = diff;
      document.querySelectorAll('.difficulty').forEach(b => b.classList.toggle('selected', b.dataset.level === difficulty));
      const diffLabels = { easy: 'Beginner', medium: 'Balanced', hard: 'Expert' };
      const diffRatings = { easy: '800', medium: '1400', hard: '2000' };
      if (document.getElementById('difficultyLabel')) document.getElementById('difficultyLabel').textContent = diffLabels[difficulty] || 'Balanced';
      if (document.getElementById('rating')) document.getElementById('rating').textContent = diffRatings[difficulty] || '1400';
    }
    if (mode === 'ai') {
      gameMode = 'ai';
      updateModeUI();
  updateMLOutcomePrediction();
      resetGame();
      switchView('arena');
    } else if (mode === 'friend') {
      gameMode = 'friend';
      updateModeUI();
  updateMLOutcomePrediction();
      resetGame();
      switchView('arena');
    } else if (mode === 'review') {
      switchView('review');
    }
  });
});

// Mode Selection in Side Panel
document.querySelectorAll('.mode-btn').forEach(btn => btn.addEventListener('click', () => {
  const newMode = btn.dataset.mode;
  if (newMode === gameMode && !game.history().length) return;
  gameMode = newMode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  updateModeUI();
  updateMLOutcomePrediction();
  resetGame();
  if (newMode === 'guess') {
    openTab('guessPanel');
  } else if (newMode === 'rl') {
    openTab('rlLabPanel');
  }
}));

// Side Selection
document.querySelectorAll('.side-btn').forEach(btn => btn.addEventListener('click', () => {
  if (gameMode !== 'ai') return;
  document.querySelectorAll('.side-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  humanColor = btn.dataset.side;
  document.getElementById('sideLabel').textContent = humanColor === 'w' ? 'White' : 'Black';
  flipped = (humanColor === 'b');
  updateModeUI();
  updateMLOutcomePrediction();
  resetGame();
}));

// Difficulty Selection
document.querySelectorAll('.difficulty').forEach(btn => btn.addEventListener('click', () => {
  if (gameMode !== 'ai') return;
  document.querySelectorAll('.difficulty').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  difficulty = btn.dataset.level;
  document.getElementById('difficultyLabel').textContent = { easy: 'Beginner', medium: 'Balanced', hard: 'Expert' }[difficulty];
  document.getElementById('rating').textContent = { easy: '800', medium: '1400', hard: '2000' }[difficulty];
  updateModeUI();
  updateMLOutcomePrediction();
}));

// Time Control Selection
document.querySelectorAll('.time-btn').forEach(btn => btn.addEventListener('click', () => {
  if (game.history().length || aiThinking) return;
  document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  baseTime = parseInt(btn.dataset.time, 10);
  const labels = { 60: '1 min (Bullet)', 180: '3 min (Blitz)', 300: '5 min (Rapid)', 600: '10 min (Classical)', 0: 'Unlimited (Casual)' };
  document.getElementById('timeLabel').textContent = labels[baseTime] || 'Custom';
  whiteTime = blackTime = baseTime;
  updateTimers();
}));

// Control Buttons
document.getElementById('pauseBtn')?.addEventListener('click', () => {
  if (gameEnded) return;
  paused = !paused;
  document.getElementById('pauseBtn').textContent = paused ? '▶ Resume' : 'Ⅱ Pause';
  setStatus(paused ? 'Game paused.' : (gameMode === 'friend' ? `${game.turn() === 'w' ? 'White' : 'Black'} to move.` : (game.turn() === humanColor ? 'Your move.' : "ChessBot's move…")));
  if (!paused) {
    if (baseTime > 0) startClock(game.turn());
    if (gameMode === 'ai' && game.turn() !== humanColor) scheduleAiMove();
  } else {
    clearTimeout(pendingAiTimer);
  }
});

document.getElementById('newGameBtn')?.addEventListener('click', resetGame);
document.getElementById('playAgainBtn')?.addEventListener('click', resetGame);
document.getElementById('flipBtn')?.addEventListener('click', () => {
  flipped = !flipped;
  renderBoard();
  updateEvaluation();
});
document.getElementById('undoBtn')?.addEventListener('click', undoMove);
document.getElementById('hintBtn')?.addEventListener('click', requestHint);
document.getElementById('resignBtn')?.addEventListener('click', resignGame);

document.getElementById('analysisShortcutBtn')?.addEventListener('click', () => {
  openTab('analysisPanel');
  if (gameMoveHistory.length > 0) runGameAnalysis();
});

document.getElementById('reviewGameBtn')?.addEventListener('click', () => {
  document.getElementById('gameResultModal')?.classList.add('hidden');
  openTab('analysisPanel');
  if (gameMoveHistory.length > 0) runGameAnalysis();
});

document.getElementById('runAnalysisBtn')?.addEventListener('click', runGameAnalysis);

document.getElementById('themeBtn')?.addEventListener('click', () => {
  document.body.classList.toggle('light-mode');
  document.getElementById('themeBtn').textContent = document.body.classList.contains('light-mode') ? '☀' : '☾';
});

document.getElementById('soundBtn')?.addEventListener('click', () => {
  soundOn = !soundOn;
  document.getElementById('soundBtn').textContent = soundOn ? '🔊' : '🔇';
});

document.getElementById('evalToggleBtn')?.addEventListener('click', () => {
  evalBarVisible = !evalBarVisible;
  const wrap = document.getElementById('evalBarWrapper');
  if (wrap) wrap.classList.toggle('hidden', !evalBarVisible);
  document.getElementById('evalToggleBtn').classList.toggle('active', evalBarVisible);
  if (evalBarVisible) updateEvaluation();
});

document.getElementById('copyPgn')?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(game.pgn());
    const btn = document.getElementById('copyPgn');
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = 'Copy PGN', 1000);
  } catch (_) {}
});

['whitePlayerInput', 'blackPlayerInput'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateModeUI);
});

// Side-panel Tab switching
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => {
  openTab(tab.dataset.panel);
  if (tab.dataset.panel === 'analysisPanel' && !currentAnalysisReport && gameMoveHistory.length) {
    runGameAnalysis();
  }
}));

// =========================================================
// AUTHENTICATION & USER MANAGEMENT
// =========================================================
function updateAuthUI() {
  const authNavBtn = document.getElementById('authNavBtn');
  const userProfileBadge = document.getElementById('userProfileBadge');
  const userAvatarPill = document.getElementById('userAvatarPill');
  const userNameText = document.getElementById('userNameText');

  if (currentUser) {
    authNavBtn?.classList.add('hidden');
    userProfileBadge?.classList.remove('hidden');
    if (userNameText) userNameText.textContent = currentUser.display_name || currentUser.username;
    if (userAvatarPill) {
      const initial = (currentUser.display_name || currentUser.username || 'U')[0].toUpperCase();
      userAvatarPill.textContent = initial;
    }
    // Update player 1 name input if empty or default
    const whiteInput = document.getElementById('whitePlayerInput');
    if (whiteInput && (!whiteInput.value || whiteInput.value === 'Player 1')) {
      whiteInput.value = currentUser.display_name;
    }
  } else {
    authNavBtn?.classList.remove('hidden');
    userProfileBadge?.classList.add('hidden');
  }
  updateModeUI();
  updateMLOutcomePrediction();
}

function showAuthAlert(msg, type = 'error') {
  const alertEl = document.getElementById('authAlert');
  if (!alertEl) return;
  alertEl.textContent = msg;
  alertEl.className = `auth-alert ${type}`;
  alertEl.classList.remove('hidden');
}

function clearAuthAlert() {
  const alertEl = document.getElementById('authAlert');
  if (alertEl) {
    alertEl.textContent = '';
    alertEl.className = 'auth-alert hidden';
  }
}

function openAuthModal(tab = 'signin') {
  clearAuthAlert();
  document.getElementById('authModal')?.classList.remove('hidden');
  switchAuthTab(tab);
}

function closeAuthModal() {
  document.getElementById('authModal')?.classList.add('hidden');
  clearAuthAlert();
}

function switchAuthTab(tab) {
  clearAuthAlert();
  const isSignIn = tab === 'signin';
  document.getElementById('tabSignInBtn')?.classList.toggle('active', isSignIn);
  document.getElementById('tabSignUpBtn')?.classList.toggle('active', !isSignIn);
  document.getElementById('signInForm')?.classList.toggle('hidden', !isSignIn);
  document.getElementById('signUpForm')?.classList.toggle('hidden', isSignIn);
}

async function handleSignInSubmit() {
  clearAuthAlert();
  const usernameOrEmail = document.getElementById('loginUsername')?.value.trim();
  const password = document.getElementById('loginPassword')?.value;
  const submitBtn = document.getElementById('signInSubmitBtn');

  if (!usernameOrEmail || !password) {
    showAuthAlert('Please enter both username/email and password.', 'error');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in…';
  }

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username_or_email: usernameOrEmail, password })
    });

    const data = await res.json();
    if (res.ok && data.token) {
      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('chess_arena_token', authToken);
      localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
      if (currentUser.wins !== undefined) {
        stats.wins = currentUser.wins;
        stats.losses = currentUser.losses;
        stats.draws = currentUser.draws;
        saveStats();
      }
      showAuthAlert(`Welcome back, ${currentUser.display_name}!`, 'success');
      setTimeout(() => {
        closeAuthModal();
        updateAuthUI();
      }, 700);
      return;
    } else {
      showAuthAlert(data.error || 'Invalid username or password.', 'error');
    }
  } catch (err) {
    // Local / Offline fallback
    const localUsers = JSON.parse(localStorage.getItem('chess_arena_local_users') || '{}');
    const user = Object.values(localUsers).find(u =>
      (u.username.toLowerCase() === usernameOrEmail.toLowerCase() || u.email.toLowerCase() === usernameOrEmail.toLowerCase()) &&
      u.password === password
    );
    if (user) {
      authToken = 'offline-token-' + Date.now();
      currentUser = {
        id: user.id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        rating: user.rating || 1200,
        wins: stats.wins,
        losses: stats.losses,
        draws: stats.draws
      };
      localStorage.setItem('chess_arena_token', authToken);
      localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
      showAuthAlert(`Welcome back, ${currentUser.display_name}! (Offline Mode)`, 'success');
      setTimeout(() => {
        closeAuthModal();
        updateAuthUI();
      }, 700);
      return;
    }
    showAuthAlert('Unable to connect to server and no matching local account found.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Arena';
    }
  }
}

async function handleSignUpSubmit() {
  clearAuthAlert();
  const displayName = document.getElementById('signupDisplayName')?.value.trim();
  const username = document.getElementById('signupUsername')?.value.trim();
  const email = document.getElementById('signupEmail')?.value.trim();
  const password = document.getElementById('signupPassword')?.value;
  const confirmPassword = document.getElementById('signupConfirmPassword')?.value;
  const submitBtn = document.getElementById('signUpSubmitBtn');

  if (!displayName || !username || !email || !password) {
    showAuthAlert('Please fill in all required fields.', 'error');
    return;
  }
  if (username.length < 3) {
    showAuthAlert('Username must be at least 3 characters long.', 'error');
    return;
  }
  if (password.length < 6) {
    showAuthAlert('Password must be at least 6 characters long.', 'error');
    return;
  }
  if (password !== confirmPassword) {
    showAuthAlert('Passwords do not match.', 'error');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account…';
  }

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: displayName,
        username,
        email,
        password
      })
    });

    const data = await res.json();
    if (res.ok && data.token) {
      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('chess_arena_token', authToken);
      localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
      showAuthAlert(`Account created! Welcome to ChessBot Arena, ${currentUser.display_name}!`, 'success');
      setTimeout(() => {
        closeAuthModal();
        updateAuthUI();
      }, 700);
      return;
    } else {
      showAuthAlert(data.error || 'Failed to create account.', 'error');
    }
  } catch (err) {
    // Local / Offline fallback
    const localUsers = JSON.parse(localStorage.getItem('chess_arena_local_users') || '{}');
    if (localUsers[username.toLowerCase()]) {
      showAuthAlert('Username already exists locally.', 'error');
    } else {
      const newUser = {
        id: Date.now(),
        username,
        email,
        display_name: displayName,
        password,
        rating: 1200,
        wins: 0,
        losses: 0,
        draws: 0
      };
      localUsers[username.toLowerCase()] = newUser;
      localStorage.setItem('chess_arena_local_users', JSON.stringify(localUsers));
      authToken = 'offline-token-' + Date.now();
      currentUser = newUser;
      localStorage.setItem('chess_arena_token', authToken);
      localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
      showAuthAlert(`Account created locally! Welcome, ${displayName}!`, 'success');
      setTimeout(() => {
        closeAuthModal();
        updateAuthUI();
      }, 700);
      return;
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account & Play';
    }
  }
}

function handleLogout() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('chess_arena_token');
  localStorage.removeItem('chess_arena_user');
  updateAuthUI();
  setStatus('Signed out. Playing as guest.');
}

async function verifyAuthSession() {
  if (!authToken) return;
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        currentUser = data.user;
        localStorage.setItem('chess_arena_user', JSON.stringify(currentUser));
        if (currentUser.wins !== undefined) {
          stats.wins = currentUser.wins;
          stats.losses = currentUser.losses;
          stats.draws = currentUser.draws;
          updateStatsUI();
        }
      }
    }
  } catch (_) {}
  updateAuthUI();
}

// Wire Auth Event Listeners
document.getElementById('authNavBtn')?.addEventListener('click', () => openAuthModal('signin'));
document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
document.getElementById('authCloseBtn')?.addEventListener('click', closeAuthModal);
document.getElementById('tabSignInBtn')?.addEventListener('click', () => switchAuthTab('signin'));
document.getElementById('tabSignUpBtn')?.addEventListener('click', () => switchAuthTab('signup'));
document.getElementById('linkToSignUp')?.addEventListener('click', (e) => { e.preventDefault(); switchAuthTab('signup'); });
document.getElementById('linkToSignIn')?.addEventListener('click', (e) => { e.preventDefault(); switchAuthTab('signin'); });
document.getElementById('guestContinueBtn')?.addEventListener('click', (e) => { e.preventDefault(); closeAuthModal(); setStatus('Playing as Guest.'); });
document.getElementById('guestContinueBtn2')?.addEventListener('click', (e) => { e.preventDefault(); closeAuthModal(); setStatus('Playing as Guest.'); });

document.getElementById('toggleLoginPwd')?.addEventListener('click', () => {
  const pwd = document.getElementById('loginPassword');
  if (pwd) pwd.type = pwd.type === 'password' ? 'text' : 'password';
});

document.getElementById('toggleSignupPwd')?.addEventListener('click', () => {
  const p1 = document.getElementById('signupPassword');
  const p2 = document.getElementById('signupConfirmPassword');
  if (p1) p1.type = p1.type === 'password' ? 'text' : 'password';
  if (p2) p2.type = p2.type === 'password' ? 'text' : 'password';
});

document.getElementById('signInForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  handleSignInSubmit();
});

document.getElementById('signUpForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  handleSignUpSubmit();
});

// Window Hash change for direct deep linking (#arena, #landing, #heritage, #review)
window.addEventListener('hashchange', () => {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'arena') switchView('arena');
  else if (hash === 'review') switchView('review');
  else if (hash === 'heritage') switchView('heritage');
  else switchView('landing');
});

// =========================================================
// CE-2 ADVANCED FEATURE SUITE IMPLEMENTATION
// =========================================================

// 1. Real-Time Tilt & Blunder Risk Warning System
let lastKnownCentipawns = 0;

async function updateBlunderRiskTelemetry(currentCp = null) {
  const badgeEl = document.getElementById('riskBadge');
  const pctEl = document.getElementById('blunderRiskPct');
  const fillEl = document.getElementById('riskBarFill');
  const adviceEl = document.getElementById('riskAdvice');
  if (!badgeEl || !pctEl || !fillEl || !adviceEl || !game) return;

  const clockTime = humanColor === 'w' ? whiteTime : blackTime;
  let evalDrop = 0;
  if (currentCp !== null && typeof currentCp === 'number') {
    if (humanColor === 'w' && lastKnownCentipawns > currentCp) {
      evalDrop = lastKnownCentipawns - currentCp;
    } else if (humanColor === 'b' && lastKnownCentipawns < currentCp) {
      evalDrop = currentCp - lastKnownCentipawns;
    }
    lastKnownCentipawns = currentCp;
  }

  try {
    const res = await fetch(`${API_BASE}/chess/blunder-risk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fen: game.fen(),
        remaining_time_sec: baseTime > 0 ? clockTime : 180,
        recent_eval_drop_cp: evalDrop,
        move_number: gameMoveHistory.length
      })
    });
    if (res.ok) {
      const data = await res.json();
      badgeEl.textContent = data.badge;
      badgeEl.style.color = data.indicator_color;
      pctEl.textContent = `${data.blunder_risk_pct}%`;
      fillEl.style.width = `${data.blunder_risk_pct}%`;
      fillEl.style.background = data.indicator_color;
      adviceEl.textContent = `${data.strategic_advice} (${data.primary_drivers.join(' · ')})`;
    }
  } catch (_) {}
}

// 2. Opening Repertoire Recommender (Apriori & Association Rule Mining)
async function fetchOpeningRepertoire() {
  const rating = document.getElementById('repertoireRatingSelect')?.value || 1500;
  const color = document.getElementById('repertoireColorSelect')?.value || 'white';
  const listEl = document.getElementById('repertoireCardsList');
  if (!listEl) return;
  listEl.innerHTML = '<div class="text-center text-muted py-20">Mining frequent itemsets and association rules…</div>';

  try {
    const res = await fetch(`${API_BASE}/chess/recommend-openings?rating=${rating}&color=${color}`);
    if (res.ok) {
      const data = await res.json();
      const recs = data.recommendations || [];
      const badge = document.getElementById('repertoireCountBadge');
      if (badge) badge.textContent = `${recs.length} Systems`;
      listEl.innerHTML = recs.map(r => `
        <div class="repertoire-card">
          <div class="rep-card-header">
            <span class="rep-name">${r.consequent}</span>
            <span class="rep-eco-pill">${r.eco}</span>
          </div>
          <div class="rep-moves">${r.moves}</div>
          <div class="rep-stats-bar">
            <div class="rep-win-w" style="width: ${r.white_win_pct}%" title="White ${r.white_win_pct}%"></div>
            <div class="rep-win-d" style="width: ${r.draw_pct}%" title="Draw ${r.draw_pct}%"></div>
            <div class="rep-win-b" style="width: ${r.black_win_pct}%" title="Black ${r.black_win_pct}%"></div>
          </div>
          <div class="rep-stats-legend">
            <span>⚪ ${r.white_win_pct}%</span>
            <span>🤝 ${r.draw_pct}%</span>
            <span>⚫ ${r.black_win_pct}%</span>
          </div>
          <div class="rep-apriori-metrics">
            <span><b>Support:</b> ${(r.support * 100).toFixed(1)}%</span>
            <span><b>Confidence:</b> ${(r.confidence * 100).toFixed(1)}%</span>
            <span><b>Lift:</b> ${r.lift.toFixed(2)}x</span>
          </div>
          <div class="rep-rationale">${r.rationale}</div>
        </div>
      `).join('');
      return;
    }
  } catch (_) {}
  listEl.innerHTML = '<div class="text-muted p-10">Unable to load opening recommendations. Ensure backend is running.</div>';
}

// 3. Player Style Clustering & Behavioral Profiling (K-Means)
async function fetchPlayerArchetype() {
  const heroCard = document.getElementById('archetypeHeroCard');
  if (!heroCard) return;

  const movesCount = gameMoveHistory.length;
  const avgTime = baseTime > 0 ? Math.max(2.0, (baseTime - (humanColor === 'w' ? whiteTime : blackTime)) / Math.max(1, movesCount / 2)) : 5.0;
  const trades = gameMoveHistory.filter(m => m.san && m.san.includes('x')).length;

  try {
    const res = await fetch(`${API_BASE}/chess/player-archetype`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        avg_move_time: avgTime,
        trades_per_game: trades * 1.5,
        center_control_score: 65,
        castle_ply: 12,
        tactical_swings: 2.1
      })
    });
    if (res.ok) {
      const data = await res.json();
      document.getElementById('archetypeBadge').textContent = data.badge;
      document.getElementById('archetypeTitle').textContent = data.archetype;
      document.getElementById('archetypeCounterpart').textContent = `Famous Counterpart: ${data.famous_counterpart}`;
      document.getElementById('archetypeDesc').textContent = data.description;
      document.getElementById('silhouetteScoreVal').textContent = data.silhouette_score;
      document.getElementById('coachingAdviceBox').textContent = data.coaching_tip;

      const radarContainer = document.getElementById('archetypeRadarBars');
      if (radarContainer && data.radar_metrics) {
        radarContainer.innerHTML = Object.entries(data.radar_metrics).map(([key, val]) => `
          <div class="radar-row">
            <div class="radar-label-row">
              <span>${key}</span>
              <b>${val}%</b>
            </div>
            <div class="radar-track">
              <div class="radar-fill" style="width: ${val}%;"></div>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (_) {}
}

// 4. Reinforcement Learning Lab (Q-Learning Agent)
let currentEpsilon = 0.05;

async function queryRlPolicy() {
  const tbody = document.getElementById('qValuesTbody');
  if (!tbody || !game) return;
  tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Calculating Bellman Q-values…</td></tr>';

  try {
    const res = await fetch(`${API_BASE}/chess/rl-move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen: game.fen(), epsilon: currentEpsilon })
    });
    if (res.ok) {
      const data = await res.json();
      renderQTable(data.candidate_q_values);
    }
  } catch (_) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">RL engine offline.</td></tr>';
  }
}

function renderQTable(candidateMoves) {
  const tbody = document.getElementById('qValuesTbody');
  if (!tbody) return;
  if (!candidateMoves || candidateMoves.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No legal candidate actions.</td></tr>';
    return;
  }
  tbody.innerHTML = candidateMoves.map((m, idx) => `
    <tr>
      <td><b>#${idx + 1}</b></td>
      <td><span class="rep-moves">${m.move_san || m.move_uci}</span> ${m.is_capture ? '⚔️' : ''}</td>
      <td><strong style="color: ${m.q_value >= 0 ? '#3fb950' : '#f85149'}">${m.q_value > 0 ? '+' : ''}${m.q_value}</strong></td>
      <td>${((m.policy_probability || 0) * 100).toFixed(1)}%</td>
    </tr>
  `).join('');
}

// 5. Guess the Move: Grandmaster Tactical Trainer
const LOCAL_MASTER_PUZZLES = [
  {
    id: 'opera_game_1858',
    title: "Paul Morphy's Opera Game (1858)",
    event: 'Paris Opera House, 1858',
    white_player: 'Paul Morphy',
    black_player: 'Duke Karl & Count Isouard',
    fen: '4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    turn: 'white',
    master_move_uci: 'd1d7',
    master_move_san: 'Rxd7!',
    acceptable_alternatives: ['b5d7'],
    hint: 'Morphy removes the key defender of the e7 queen and pins with devastating piece coordination.',
    explanation: "Morphy sacrifices the rook on d7 to annihilate Black's pinned defenders, setting up the famous bishop-and-rook checkmate (Qb8+! followed by Rd8#)."
  },
  {
    id: 'game_of_the_century_1956',
    title: "Bobby Fischer's Game of the Century (1956)",
    event: 'Rosenwald Memorial, New York, 1956',
    white_player: 'Donald Byrne',
    black_player: 'Bobby Fischer (age 13)',
    fen: 'r3r1k1/pp3pbp/1qp1b1p1/2B5/2B1n3/2N2N2/PPP1QPPP/3R1RK1 b - - 0 17',
    turn: 'black',
    master_move_uci: 'e6c4',
    master_move_san: 'Bxc4!',
    acceptable_alternatives: ['b6c5'],
    hint: 'A stunning queen sacrifice! Black leaves the queen en prise on b6 to launch an unstoppable windmill attack.',
    explanation: "13-year-old Fischer ignored his attacked queen on b6 and captured Byrne's bishop on c4, initiating a legendary windmill discovered-check attack."
  },
  {
    id: 'kasparov_immortal_1999',
    title: "Garry Kasparov's Immortal (1999)",
    event: 'Wijk aan Zee, 1999',
    white_player: 'Garry Kasparov',
    black_player: 'Veselin Topalov',
    fen: 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 0 24',
    turn: 'white',
    master_move_uci: 'd1d4',
    master_move_san: 'Rxd4!',
    acceptable_alternatives: ['f4d4', 'f4d6'],
    hint: "Kasparov executes a brilliant rook sacrifice on d4 to dismantle Black's pawn fortress and drag the king into the open.",
    explanation: "24. Rxd4! sacrifices the rook to blast open lines toward Topalov's king, commencing one of the greatest king-hunts in modern chess history."
  },
  {
    id: 'tal_sac_1960',
    title: "Mikhail Tal's World Championship Attack (1960)",
    event: 'World Chess Championship Match, Moscow, 1960',
    white_player: 'Mikhail Botvinnik',
    black_player: 'Mikhail Tal',
    fen: 'r1b2rk1/pp1n1ppp/2p1pn2/q2p2B1/2PP4/2PBPN2/P1Q2PPP/2R2RK1 b - - 0 11',
    turn: 'black',
    master_move_uci: 'd5c4',
    master_move_san: 'dxc4',
    acceptable_alternatives: ['b7b6', 'f8e8'],
    hint: 'Tal initiates central tension release to accelerate queenside counterplay and activate his minor pieces.',
    explanation: 'Tal plays dxc4! drawing the White bishop forward to gain vital tempi with subsequent b7-b5 advances.'
  },
  {
    id: 'judit_polgar_queen_sac_2003',
    title: "Judit Polgar's Kingside Demolition (2003)",
    event: 'Wijk aan Zee, 2003',
    white_player: 'Judit Polgar',
    black_player: 'Ferenc Berkes',
    fen: 'r1b2rk1/ppqn1ppp/2pbpn2/8/3P4/2NBBN2/PPP1QPPP/R4RK1 w - - 0 12',
    turn: 'white',
    master_move_uci: 'e3g5',
    master_move_san: 'Bg5',
    acceptable_alternatives: ['c3e4', 'a1d1'],
    hint: 'Polgar pins the f6 defender to establish menacing battery alignments pointing directly at h7.',
    explanation: "Bg5 creates immediate structural tension, tying Black's knights to kingside defense and setting up tactical sacrifices on h7."
  }
];

function evaluateGuessLocally(puzzle, moveRecord) {
  const userUci = (moveRecord.move_uci || '').trim().toLowerCase();
  const masterUci = (puzzle.master_move_uci || '').trim().toLowerCase();
  const alternatives = (puzzle.acceptable_alternatives || []).map(a => a.toLowerCase());

  let score = 35;
  let verdict = "Good Attempt, but not the Grandmaster's tactical masterstroke.";
  if (userUci === masterUci) {
    score = 100;
    verdict = 'Brilliant! Exact Grandmaster Move ⭐⭐⭐';
  } else if (alternatives.includes(userUci)) {
    score = 80;
    verdict = 'Strong Grandmaster Alternative! ⭐⭐';
  }

  return {
    status: 'success',
    puzzle_id: puzzle.id,
    title: puzzle.title,
    user_move_uci: userUci,
    user_move_san: moveRecord.san || userUci,
    master_move_uci: puzzle.master_move_uci,
    master_move_san: puzzle.master_move_san,
    tactical_intuition_score: score,
    verdict,
    explanation: puzzle.explanation
  };
}

let currentGuessPuzzle = null;
let currentGuessScore = 0;

function applyGuessPuzzleToUI(puzzle) {
  currentGuessPuzzle = puzzle;
  const select = document.getElementById('masterPuzzleSelect');
  if (select && select.value !== puzzle.id) {
    select.value = puzzle.id;
  }
  const titleEl = document.getElementById('puzzleTitle');
  const playersEl = document.getElementById('puzzlePlayers');
  const eventEl = document.getElementById('puzzleEvent');
  const hintBox = document.getElementById('guessHintBox');
  const statusTag = document.getElementById('guessStatusTag');
  const resultBox = document.getElementById('guessResultBox');

  if (titleEl) titleEl.textContent = puzzle.title;
  if (playersEl) playersEl.textContent = `${puzzle.turn === 'white' ? '⚪' : '⚫'} ${puzzle.white_player} vs ${puzzle.black_player}`;
  if (eventEl) eventEl.textContent = puzzle.event;
  if (hintBox) {
    hintBox.classList.add('hidden');
    hintBox.textContent = puzzle.hint;
  }
  if (statusTag) statusTag.textContent = 'Your turn to guess';
  if (resultBox) {
    resultBox.innerHTML = '<p class="text-muted">Play your candidate move on the board to test your tactical intuition.</p>';
  }

  // Reset match state cleanly before loading the famous position
  clearTimeout(pendingAiTimer);
  pendingAiTimer = null;
  stopClock();
  gameMoveHistory = [];
  previewMoveIdx = null;
  selectedSquare = null;
  lastMove = null;
  hintMove = null;
  gameEnded = false;
  paused = false;
  aiThinking = false;

  if (!game.load(puzzle.fen)) {
    setStatus('Could not load puzzle position.');
    return;
  }
  humanColor = puzzle.turn === 'white' ? 'w' : 'b';
  flipped = (humanColor === 'b');
  gameMode = 'guess';
  updateModeUI();
  renderBoard();
  updateMoves();
  updateTimers();
  setStatus(`Grandmaster Challenge: Find the winning move for ${puzzle.turn === 'white' ? 'White' : 'Black'}!`);
}

async function loadGuessPuzzle(puzzleId = null) {
  const select = document.getElementById('masterPuzzleSelect');
  const targetId = puzzleId || select?.value || LOCAL_MASTER_PUZZLES[0].id;
  const idParam = targetId ? `?id=${encodeURIComponent(targetId)}` : '';

  let puzzle = null;
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/guess-the-move/puzzle${idParam}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.puzzle) puzzle = data.puzzle;
      }
    } catch (_) {}
  }

  if (!puzzle) {
    puzzle = LOCAL_MASTER_PUZZLES.find(p => p.id === targetId) || LOCAL_MASTER_PUZZLES[0];
  }

  applyGuessPuzzleToUI(puzzle);
}

async function handleGuessMoveSubmission(moveRecord) {
  if (!currentGuessPuzzle) return;
  const uci = moveRecord.move_uci;
  let data = null;

  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/chess/guess-the-move/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ puzzle_id: currentGuessPuzzle.id, move_uci: uci })
      });
      if (res.ok) {
        const json = await res.json();
        if (json && json.status === 'success') data = json;
      }
    } catch (_) {}
  }

  if (!data) {
    data = evaluateGuessLocally(currentGuessPuzzle, moveRecord);
  }

  currentGuessScore += (data.tactical_intuition_score || 0);
  const scoreBadge = document.getElementById('guessScoreBadge');
  const statusTag = document.getElementById('guessStatusTag');
  const resultBox = document.getElementById('guessResultBox');
  if (scoreBadge) scoreBadge.textContent = `Score: ${currentGuessScore}`;
  if (statusTag) statusTag.textContent = data.verdict;
  if (resultBox) {
    resultBox.innerHTML = `
      <div style="font-size: 14px; font-weight: 700; color: ${data.tactical_intuition_score >= 80 ? '#3fb950' : '#e3b341'}; margin-bottom: 6px;">
        ${data.verdict} (+${data.tactical_intuition_score} pts)
      </div>
      <p><b>Your move:</b> <code>${data.user_move_san}</code> | <b>Master Move:</b> <code>${data.master_move_san}</code></p>
      <p style="color: #c9d1d9; margin-top: 6px;">${data.explanation}</p>
    `;
  }
  setStatus(`Move evaluated: ${data.verdict}`);
}

// Attach event listeners for new features
document.getElementById('fetchRepertoireBtn')?.addEventListener('click', fetchOpeningRepertoire);
document.getElementById('refreshArchetypeBtn')?.addEventListener('click', fetchPlayerArchetype);
document.getElementById('queryRlMoveBtn')?.addEventListener('click', queryRlPolicy);
document.getElementById('applyRlMoveBtn')?.addEventListener('click', () => {
  if (gameMode !== 'rl') {
    gameMode = 'rl';
    updateModeUI();
  }
  scheduleAiMove();
});

document.getElementById('epsilonSlider')?.addEventListener('input', (e) => {
  currentEpsilon = parseFloat(e.target.value);
  const lbl = document.getElementById('epsilonLabel');
  if (lbl) lbl.textContent = currentEpsilon.toFixed(2);
});

document.getElementById('masterPuzzleSelect')?.addEventListener('change', (e) => {
  loadGuessPuzzle(e.target.value);
});

document.getElementById('guessHintBtn')?.addEventListener('click', () => {
  const hintBox = document.getElementById('guessHintBox');
  if (hintBox) hintBox.classList.toggle('hidden');
});

document.getElementById('guessRevealBtn')?.addEventListener('click', () => {
  if (!currentGuessPuzzle) return;
  document.getElementById('guessResultBox').innerHTML = `
    <div style="font-size: 14px; font-weight: 700; color: #58a6ff; margin-bottom: 6px;">
      Master Solution Revealed
    </div>
    <p><b>Master Move:</b> <code>${currentGuessPuzzle.master_move_san} (${currentGuessPuzzle.master_move_uci})</code></p>
    <p style="color: #c9d1d9; margin-top: 6px;">${currentGuessPuzzle.explanation}</p>
  `;
});

document.getElementById('guessNextBtn')?.addEventListener('click', () => {
  const select = document.getElementById('masterPuzzleSelect');
  if (select) {
    const nextIdx = (select.selectedIndex + 1) % select.options.length;
    select.selectedIndex = nextIdx;
    loadGuessPuzzle(select.value);
  }
});

// Initial boot
updateStatsUI();
updateAuthUI();
updateModeUI();
renderBoard();
updateTimers();
updateMoves();
updateEvaluation();
checkBackendHealth();
verifyAuthSession();
renderHeroShowcaseBoard();

if (window.location.hash === '#arena') {
  switchView('arena');
} else if (window.location.hash === '#review') {
  switchView('review');
} else if (window.location.hash === '#heritage') {
  switchView('heritage');
} else {
  switchView('landing');
}
