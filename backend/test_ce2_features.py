"""
Unit tests for the 5 CE-2 Advanced Features.
Covers:
1. Opening Repertoire Recommender (Association Rules / Apriori)
2. Player Style Clustering (K-Means Profiling)
3. Reinforcement Learning Mini-Agent (Q-Learning)
4. Guess the Move (Grandmaster Tactical Trainer)
5. Real-Time Tilt & Blunder Warning System
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app import app


class TestCe2Features(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_1_repertoire_recommender(self):
        res = self.client.get('/chess/recommend-openings?rating=1550&color=white')
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertIn('recommendations', data)
        self.assertGreater(len(data['recommendations']), 0)
        first = data['recommendations'][0]
        self.assertIn('consequent', first)
        self.assertIn('support', first)
        self.assertIn('confidence', first)
        self.assertIn('lift', first)

    def test_2_player_clustering(self):
        res = self.client.post('/chess/player-archetype', json={
            'avg_move_time': 3.5,
            'trades_per_game': 5.0,
            'center_control_score': 70.0,
            'castle_ply': 12,
            'tactical_swings': 2.5
        })
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertIn('archetype', data)
        self.assertIn('silhouette_score', data)
        self.assertIn('radar_metrics', data)

    def test_3_rl_qlearning_agent(self):
        res = self.client.post('/chess/rl-move', json={
            'fen': 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            'epsilon': 0.05
        })
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertEqual(data['status'], 'success')
        self.assertIn('best_move', data)
        self.assertIn('candidate_q_values', data)
        self.assertGreater(len(data['candidate_q_values']), 0)

    def test_4_guess_the_move(self):
        res = self.client.get('/chess/guess-the-move/puzzle?id=opera_game_1858')
        self.assertEqual(res.status_code, 200)
        puzzle = res.json.get('puzzle', {})
        self.assertEqual(puzzle['id'], 'opera_game_1858')

        res_eval = self.client.post('/chess/guess-the-move/evaluate', json={
            'puzzle_id': 'opera_game_1858',
            'move_uci': 'd1d7'
        })
        self.assertEqual(res_eval.status_code, 200)
        eval_data = res_eval.json
        self.assertEqual(eval_data['tactical_intuition_score'], 100)
        self.assertIn('Grandmaster', eval_data['verdict'])

    def test_5_blunder_tilt_detector(self):
        res = self.client.post('/chess/blunder-risk', json={
            'fen': 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5',
            'remaining_time_sec': 20.0,
            'recent_eval_drop_cp': 250.0,
            'move_number': 10
        })
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertIn('blunder_risk_pct', data)
        self.assertIn('tilt_level', data)
        self.assertGreaterEqual(data['blunder_risk_pct'], 50.0)


if __name__ == '__main__':
    unittest.main()
