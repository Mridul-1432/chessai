import sqlite3
import os
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "chess_arena.db"


def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT,
            rating INTEGER DEFAULT 1200,
            wins INTEGER DEFAULT 0,
            losses INTEGER DEFAULT 0,
            draws INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            opponent TEXT NOT NULL DEFAULT 'AI',
            game_mode TEXT NOT NULL DEFAULT 'ai',
            difficulty TEXT DEFAULT 'medium',
            player_color TEXT NOT NULL DEFAULT 'white',
            result TEXT NOT NULL,
            result_reason TEXT DEFAULT '',
            moves_pgn TEXT DEFAULT '',
            total_moves INTEGER DEFAULT 0,
            duration_seconds INTEGER DEFAULT 0,
            rating_before INTEGER DEFAULT 1200,
            rating_after INTEGER DEFAULT 1200,
            rating_change INTEGER DEFAULT 0,
            accuracy_white REAL DEFAULT 0.0,
            accuracy_black REAL DEFAULT 0.0,
            played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)
    conn.commit()
    conn.close()


init_db()
