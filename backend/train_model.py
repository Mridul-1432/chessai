"""
Chess Outcome Prediction Model Training & Serialization Script
Continuous Evaluation-2 (CE-2) — Department of CSE, Chitkara University

Trains, tunes, benchmarks, and exports the Champion Random Forest Classifier
along with diagnostic evaluation metrics (Confusion Matrix, ROC-AUC, Feature Importance).
"""

import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'backend'))

# Configure UTF-8 safe output for Windows console
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import numpy as np
import pandas as pd
import matplotlib
if __name__ == '__main__':
    matplotlib.use('Agg')  # Use a headless backend when training from the command line.
import matplotlib.pyplot as plt
import seaborn as sns
import joblib

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_validate, learning_curve
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    confusion_matrix, classification_report, roc_curve, auc, log_loss
)
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import KNeighborsClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.neural_network import MLPClassifier
from sklearn.svm import LinearSVC
from sklearn.preprocessing import label_binarize
from utils.position_features import POSITION_FEATURES, extract_position_features
import chess

# Setup paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, 'backend', 'models')
SUBMISSION_DIR = os.path.join(BASE_DIR, 'ce2', 'results')
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(SUBMISSION_DIR, exist_ok=True)

MODEL_OUTPUT_PATH = os.path.join(MODELS_DIR, 'chess_outcome_model.joblib')


def load_dataset():
    """Load the checked-in real-game snapshot; never silently simulate games."""
    path = os.path.join(BASE_DIR, 'ce2', 'data', 'lichess_games_20058.csv')
    if not os.path.exists(path):
        raise FileNotFoundError(f"Real game dataset is missing: {path}")
    df = pd.read_csv(path)
    if 'game_id' in df.columns and 'id' not in df.columns:
        df = df.rename(columns={'game_id': 'id'})
    print(f"✅ Loaded {len(df):,} real Lichess games from {path}")
    return df


def preprocess_data(df):
    """Replicate CE-1 clean and engineered tabular data pipeline."""
    print("🧹 Preprocessing and engineering features...")
    df = df.copy()

    # Drop non-predictive IDs; keep moves briefly to build a pre-result snapshot.
    for col in ['id', 'created_at', 'last_move_at']:
        if col in df.columns:
            df.drop(columns=[col], inplace=True)

    # Filter out aborted games
    df = df[df['turns'] > 2].copy()
    df.drop_duplicates(inplace=True)

    # Impute missing values if any
    for col in df.select_dtypes(include=[np.number]).columns:
        df[col] = df[col].fillna(df[col].median())
    for col in df.select_dtypes(include=['object']).columns:
        df[col] = df[col].fillna(df[col].mode()[0])

    # Target Encoding: Draw=0, White=1, Black=2
    target_mapping = {'draw': 0, 'white': 1, 'black': 2}
    df = df[df['winner'].isin(target_mapping.keys())].copy()
    move_lists = df['moves'].fillna('').astype(str).str.split()
    eligible = move_lists.map(len) >= 9
    df = df.loc[eligible].copy()
    move_lists = move_lists.loc[eligible]
    rng = np.random.default_rng(42)
    df['observed_turns'] = [int(rng.integers(8, min(len(moves), 61))) for moves in move_lists]
    position_rows = []
    for row_index, moves, observed_plies in zip(df.index, move_lists, df['observed_turns']):
        board = chess.Board()
        try:
            for san in moves[:int(observed_plies)]:
                board.push_san(san)
        except ValueError as exc:
            raise ValueError(
                f"Could not replay game at dataset row {row_index} through ply {observed_plies}: {exc}"
            ) from exc
        position_rows.append(extract_position_features(board))
    position_df = pd.DataFrame(position_rows, index=df.index, columns=POSITION_FEATURES)
    y = df['winner'].map(target_mapping).values

    # Feature Engineering
    df['rating_diff'] = df['white_rating'] - df['black_rating']
    df['avg_rating'] = (df['white_rating'] + df['black_rating']) / 2.0
    df['elo_prob'] = 1.0 / (1.0 + 10.0 ** (-df['rating_diff'] / 400.0))
    df['turns_log'] = np.log1p(df['observed_turns'])
    df['opening_ratio'] = np.minimum(df['opening_ply'], df['observed_turns']) / df['observed_turns'].clip(lower=1)

    # Opening ECO clustering: Top 8 codes, rest -> Other
    top_ecos = df['opening_eco'].value_counts().nlargest(8).index.tolist()
    df['eco_grouped'] = df['opening_eco'].apply(lambda x: x if x in top_ecos else 'Other')

    # One-Hot Encoding for eco_grouped
    eco_dummies = pd.get_dummies(df['eco_grouped'], prefix='eco', drop_first=True, dtype=float)

    # Numerical feature columns
    num_cols = ['rating_diff', 'avg_rating', 'elo_prob', 'turns_log', 'opening_ratio'] + POSITION_FEATURES

    # Full Feature Matrix
    X_df = pd.concat([df[['rating_diff', 'avg_rating', 'elo_prob', 'turns_log', 'opening_ratio']], position_df, eco_dummies], axis=1)
    feature_names = list(X_df.columns)
    X = X_df.values

    print(f"📊 Feature space prepared: {X.shape[0]} samples x {X.shape[1]} features.")
    print(f"   Added {len(POSITION_FEATURES)} board-position features from each sampled live position.")
    print(f"   Class distribution: Draw={np.sum(y==0)} ({np.mean(y==0)*100:.1f}%), White={np.sum(y==1)} ({np.mean(y==1)*100:.1f}%), Black={np.sum(y==2)} ({np.mean(y==2)*100:.1f}%)")

    return X, y, feature_names, num_cols, top_ecos, eco_dummies.columns.tolist()


def evaluate_models(X_train, X_train_scaled, y_train, X_test_scaled, y_test, feature_names):
    """Train candidate models, benchmark 5-fold CV, and evaluate on test set."""
    print("\n⚔️ Benchmarking syllabus classifiers (5-Fold Stratified CV)...")

    models = {
        'Logistic Regression': LogisticRegression(max_iter=600, class_weight='balanced', random_state=42),
        'K-Nearest Neighbours': KNeighborsClassifier(n_neighbors=9, weights='distance'),
        'Decision Tree': DecisionTreeClassifier(max_depth=10, min_samples_split=15, class_weight='balanced', random_state=42),
        'Random Forest': RandomForestClassifier(
            n_estimators=100, max_depth=12, min_samples_split=10, min_samples_leaf=4,
            class_weight='balanced', random_state=42, n_jobs=-1
        ),
        'Naive Bayes': GaussianNB(),
        'Linear SVM': CalibratedClassifierCV(
            LinearSVC(C=0.8, max_iter=2500, class_weight='balanced', random_state=42)
        ),
        'Gradient Boosting': HistGradientBoostingClassifier(
            max_iter=150, learning_rate=0.08, max_leaf_nodes=31, min_samples_leaf=20, l2_regularization=1.5, random_state=42
        ),
        'MLP Neural Net': MLPClassifier(hidden_layer_sizes=(64, 32), max_iter=250, random_state=42, early_stopping=True)
    }

    results = []
    trained_models = {}

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    for name, model in models.items():
        print(f"   Training {name}...")
        # 5-fold CV score
        # Fit scaling separately inside each CV fold to avoid validation-fold leakage.
        cv_model = make_pipeline(StandardScaler(), model)
        cv_scores = cross_validate(cv_model, X_train, y_train, cv=cv, scoring=['accuracy', 'f1_macro'])
        mean_cv_acc = np.mean(cv_scores['test_accuracy'])
        mean_cv_f1 = np.mean(cv_scores['test_f1_macro'])

        # Train on full train set and evaluate on test set
        model.fit(X_train_scaled, y_train)
        y_pred = model.predict(X_test_scaled)
        y_prob = model.predict_proba(X_test_scaled)

        acc = accuracy_score(y_test, y_pred)
        prec_macro = precision_score(y_test, y_pred, average='macro', zero_division=0)
        rec_macro = recall_score(y_test, y_pred, average='macro', zero_division=0)
        f1_macro = f1_score(y_test, y_pred, average='macro', zero_division=0)
        f1_weighted = f1_score(y_test, y_pred, average='weighted', zero_division=0)
        loss = log_loss(y_test, y_prob)

        results.append({
            'Model': name,
            '5-Fold CV Acc': round(mean_cv_acc * 100, 2),
            'Test Acc (%)': round(acc * 100, 2),
            'Macro Precision': round(prec_macro, 3),
            'Macro Recall': round(rec_macro, 3),
            'Macro F1': round(f1_macro, 3),
            'Weighted F1': round(f1_weighted, 3),
            'Log-Loss': round(loss, 3)
        })
        trained_models[name] = model

    # Select by cross-validation accuracy, never by the held-out test score.
    results_df = pd.DataFrame(results).sort_values(
        by=['5-Fold CV Acc', 'Macro F1'], ascending=False
    ).reset_index(drop=True)
    print("\n🏆 Candidate Model Evaluation Benchmark Table:")
    print(results_df.to_string(index=False))

    champion_name = str(results_df.iloc[0]['Model'])
    print(f"\n🏆 Selected model using training-only cross-validation: {champion_name}")
    return results_df, trained_models, champion_name


def plot_diagnostics(champion_model, X_train_scaled, y_train, X_test_scaled, y_test, feature_names):
    """Generate diagnostic visualization artifacts for CE-2 presentation."""
    print("\n📈 Generating diagnostic evaluation figures in ce2/results/...")

    y_pred = champion_model.predict(X_test_scaled)
    y_prob = champion_model.predict_proba(X_test_scaled)
    class_labels = ['Draw', 'White Win', 'Black Win']

    # 1. Confusion Matrix Heatmap
    plt.figure(figsize=(7, 6))
    cm = confusion_matrix(y_test, y_pred)
    cm_norm = cm.astype('float') / cm.sum(axis=1)[:, np.newaxis]
    sns.heatmap(cm_norm, annot=True, fmt='.2%', cmap='Blues',
                xticklabels=class_labels, yticklabels=class_labels, cbar=False)
    plt.title('Random Forest Champion: Normalized Confusion Matrix', fontsize=13, fontweight='bold', pad=12)
    plt.xlabel('Predicted Class', fontsize=11)
    plt.ylabel('Ground Truth Class', fontsize=11)
    plt.tight_layout()
    cm_path = os.path.join(SUBMISSION_DIR, 'confusion_matrix.png')
    plt.savefig(cm_path, dpi=200)
    plt.close()
    print(f"   Saved {cm_path}")

    # 2. Multi-Class One-vs-Rest ROC-AUC Curves
    plt.figure(figsize=(7, 6))
    y_test_bin = label_binarize(y_test, classes=[0, 1, 2])
    colors = ['#f59e0b', '#10b981', '#3b82f6']

    for i in range(3):
        fpr, tpr, _ = roc_curve(y_test_bin[:, i], y_prob[:, i])
        roc_auc = auc(fpr, tpr)
        plt.plot(fpr, tpr, color=colors[i], lw=2,
                 label=f'{class_labels[i]} (AUC = {roc_auc:.3f})')

    plt.plot([0, 1], [0, 1], 'k--', lw=1.5, label='Random Guessing (AUC = 0.50)')
    plt.xlim([0.0, 1.0])
    plt.ylim([0.0, 1.05])
    plt.xlabel('False Positive Rate', fontsize=11)
    plt.ylabel('True Positive Rate', fontsize=11)
    plt.title('One-vs-Rest (OvR) ROC-AUC Curves', fontsize=13, fontweight='bold', pad=12)
    plt.legend(loc="lower right", fontsize=10)
    plt.tight_layout()
    roc_path = os.path.join(SUBMISSION_DIR, 'roc_auc_curves.png')
    plt.savefig(roc_path, dpi=200)
    plt.close()
    print(f"   Saved {roc_path}")

    # 3. Gini Feature Importance
    if hasattr(champion_model, 'feature_importances_'):
        plt.figure(figsize=(8, 5))
        importances = pd.Series(champion_model.feature_importances_, index=feature_names).sort_values(ascending=True)
        colors_fi = ['#2563eb' if 'rating' in col or 'turns' in col else '#64748b' for col in importances.index]
        importances.plot(kind='barh', color=colors_fi)
        plt.title('Random Forest: Gini Impurity Feature Importance', fontsize=13, fontweight='bold', pad=12)
        plt.xlabel('Mean Decrease in Impurity', fontsize=11)
        plt.tight_layout()
        fi_path = os.path.join(SUBMISSION_DIR, 'feature_importance.png')
        plt.savefig(fi_path, dpi=200)
        plt.close()
        print(f"   Saved {fi_path}")

    # 4. Learning Curves (Overfitting & Bias-Variance Analysis)
    print("   Computing learning curves across sample sizes...")
    train_sizes, train_scores, test_scores = learning_curve(
        champion_model, X_train_scaled, y_train,
        train_sizes=np.linspace(0.2, 1.0, 5),
        cv=3, scoring='accuracy', n_jobs=1
    )
    plt.figure(figsize=(7, 5))
    train_mean = np.mean(train_scores, axis=1) * 100
    test_mean = np.mean(test_scores, axis=1) * 100
    plt.plot(train_sizes, train_mean, 'o-', color='#dc2626', lw=2, label='Training Score')
    plt.plot(train_sizes, test_mean, 'o-', color='#16a34a', lw=2, label='Cross-Validation Score')
    plt.title('Learning Curves: Convergence & Overfitting Diagnostic', fontsize=13, fontweight='bold', pad=12)
    plt.xlabel('Training Dataset Size (Samples)', fontsize=11)
    plt.ylabel('Accuracy (%)', fontsize=11)
    plt.legend(loc='best', fontsize=10)
    plt.grid(True, linestyle='--', alpha=0.6)
    plt.tight_layout()
    lc_path = os.path.join(SUBMISSION_DIR, 'learning_curves.png')
    plt.savefig(lc_path, dpi=200)
    plt.close()
    print(f"   Saved {lc_path}")


def main():
    print("=" * 65)
    print("[CHESS AI] MODEL TRAINING PIPELINE - CONTINUOUS EVALUATION-2 (CE-2)")
    print("=" * 65)

    df = load_dataset()
    X, y, feature_names, num_cols, top_ecos, dummy_cols = preprocess_data(df)

    # Stratified Train/Test Split (80/20)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # Leak-free feature scaling (Fit ONLY on train, transform on test)
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    # Evaluate models
    results_df, trained_models, champion_name = evaluate_models(
        X_train, X_train_scaled, y_train, X_test_scaled, y_test, feature_names
    )
    results_df.to_csv(os.path.join(SUBMISSION_DIR, 'classification_metrics.csv'), index=False)

    # The held-out test split is reserved for final reporting, not model selection.
    champion = trained_models[champion_name]

    # Generate diagnostic plots
    plot_diagnostics(champion, X_train_scaled, y_train, X_test_scaled, y_test, feature_names)

    # Export serialized production model bundle
    payload = {
        'model': champion,
        'scaler': scaler,
        'feature_names': feature_names,
        'num_cols': num_cols,
        'top_ecos': top_ecos,
        'dummy_cols': dummy_cols,
        'class_names': ['Draw', 'White', 'Black'],
        'position_features': POSITION_FEATURES,
        'model_name': champion_name,
        'benchmark_summary': results_df.to_dict(orient='records')
    }

    joblib.dump(payload, MODEL_OUTPUT_PATH)
    print(f"\n[SAVED] Champion Model successfully serialized to: {MODEL_OUTPUT_PATH}")
    print(f"   Selected classifier: {champion_name}")
    print(f"   File Size: {os.path.getsize(MODEL_OUTPUT_PATH) / 1024:.1f} KB")

    # Smoke Test Inference
    print("\n[TEST] Running sample inference smoke test:")
    sample_tests = [
        {"desc": "Even match early game", "w_rat": 1600, "b_rat": 1600, "turns": 15, "eco": "C50"},
        {"desc": "Master White vs Novice Black", "w_rat": 2100, "b_rat": 1300, "turns": 30, "eco": "B20"},
        {"desc": "Grandmaster draw territory", "w_rat": 2500, "b_rat": 2500, "turns": 60, "eco": "D00"}
    ]

    for test in sample_tests:
        w_rat = test['w_rat']
        b_rat = test['b_rat']
        turns = test['turns']
        eco = test['eco']

        # Vector preparation
        r_diff = w_rat - b_rat
        avg_r = (w_rat + b_rat) / 2.0
        elo_p = 1.0 / (1.0 + 10.0 ** (-r_diff / 400.0))
        t_log = np.log1p(turns)
        o_ratio = 6.0 / max(turns, 1)

        vec_dict = {
            'rating_diff': r_diff,
            'avg_rating': avg_r,
            'elo_prob': elo_p,
            'turns_log': t_log,
            'opening_ratio': o_ratio
        }
        vec_dict.update(extract_position_features(chess.Board()))
        for dcol in dummy_cols:
            target_eco = dcol.replace('eco_', '')
            vec_dict[dcol] = 1.0 if eco == target_eco else 0.0

        sample_vector = np.array([[vec_dict.get(c, 0.0) for c in feature_names]])
        sample_scaled = scaler.transform(sample_vector)

        probs = champion.predict_proba(sample_scaled)[0]
        pred_cls = champion.predict(sample_scaled)[0]
        class_names = ['Draw', 'White', 'Black']

        print(f"   [{test['desc']}] (W:{w_rat} vs B:{b_rat}, T:{turns}) -> "
              f"White: {probs[1]*100:.1f}%, Draw: {probs[0]*100:.1f}%, Black: {probs[2]*100:.1f}% "
              f"=> Predicted: {class_names[pred_cls]}")

    print("\n[COMPLETE] CE-2 Model Training and Diagnostic Pipeline complete!")


if __name__ == '__main__':
    main()
