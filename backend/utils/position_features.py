"""Shared chess-board features for training and live outcome predictions."""

import chess


POSITION_FEATURES = [
    'material_balance',
    'pawn_balance',
    'minor_piece_balance',
    'major_piece_balance',
    'white_piece_count',
    'black_piece_count',
    'white_king_castled',
    'black_king_castled',
    'white_king_in_check',
    'black_king_in_check',
    'white_center_control',
    'black_center_control',
    'white_to_move',
    'mobility_balance',
    'bishop_pair_balance',
    'advanced_pawns_balance',
]

PIECE_VALUES = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
}
CENTER_SQUARES = [chess.D4, chess.E4, chess.D5, chess.E5]


def extract_position_features(board):
    """Return deterministic, white-perspective features for a python-chess Board."""
    material = {chess.WHITE: 0, chess.BLACK: 0}
    pawns = {chess.WHITE: 0, chess.BLACK: 0}
    minors = {chess.WHITE: 0, chess.BLACK: 0}
    majors = {chess.WHITE: 0, chess.BLACK: 0}
    piece_types = (*PIECE_VALUES.keys(), chess.KING)
    piece_counts = {
        color: sum(len(board.pieces(piece_type, color)) for piece_type in piece_types)
        for color in (chess.WHITE, chess.BLACK)
    }

    for piece_type, value in PIECE_VALUES.items():
        for color in (chess.WHITE, chess.BLACK):
            count = len(board.pieces(piece_type, color))
            material[color] += value * count
            if piece_type == chess.PAWN:
                pawns[color] = count
            elif piece_type in (chess.KNIGHT, chess.BISHOP):
                minors[color] += count
            else:
                majors[color] += count

    def king_castled(color):
        king_square = board.king(color)
        return int(king_square in (chess.C1, chess.G1) if color == chess.WHITE
                   else king_square in (chess.C8, chess.G8))

    def king_in_check(color):
        king_square = board.king(color)
        if king_square is None:
            return 0
        return int(board.is_attacked_by(not color, king_square))

    center_control = {
        color: sum(len(board.attackers(color, square)) for square in CENTER_SQUARES)
        for color in (chess.WHITE, chess.BLACK)
    }

    # Dynamic mobility (legal move options for each side)
    orig_turn = board.turn
    board.turn = chess.WHITE
    w_mobility = board.legal_moves.count()
    board.turn = chess.BLACK
    b_mobility = board.legal_moves.count()
    board.turn = orig_turn

    # Bishop pair advantage (two active bishops)
    w_bishop_pair = int(len(board.pieces(chess.BISHOP, chess.WHITE)) >= 2)
    b_bishop_pair = int(len(board.pieces(chess.BISHOP, chess.BLACK)) >= 2)

    # Advanced pawn pressure (pawns past rank 4)
    w_adv_pawns = sum(1 for sq in board.pieces(chess.PAWN, chess.WHITE) if chess.square_rank(sq) >= 4)
    b_adv_pawns = sum(1 for sq in board.pieces(chess.PAWN, chess.BLACK) if chess.square_rank(sq) <= 3)

    return {
        'material_balance': material[chess.WHITE] - material[chess.BLACK],
        'pawn_balance': pawns[chess.WHITE] - pawns[chess.BLACK],
        'minor_piece_balance': minors[chess.WHITE] - minors[chess.BLACK],
        'major_piece_balance': majors[chess.WHITE] - majors[chess.BLACK],
        'white_piece_count': piece_counts[chess.WHITE],
        'black_piece_count': piece_counts[chess.BLACK],
        'white_king_castled': king_castled(chess.WHITE),
        'black_king_castled': king_castled(chess.BLACK),
        'white_king_in_check': king_in_check(chess.WHITE),
        'black_king_in_check': king_in_check(chess.BLACK),
        'white_center_control': center_control[chess.WHITE],
        'black_center_control': center_control[chess.BLACK],
        'white_to_move': int(board.turn == chess.WHITE),
        'mobility_balance': w_mobility - b_mobility,
        'bishop_pair_balance': w_bishop_pair - b_bishop_pair,
        'advanced_pawns_balance': w_adv_pawns - b_adv_pawns,
    }
