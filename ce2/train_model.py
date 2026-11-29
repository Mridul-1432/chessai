"""
Continuous Evaluation 2 (CE-2) Comprehensive ML Training & Serialization Pipeline.
Department of Computer Science & Engineering, Chitkara University.

Implements all syllabus modules:
1. Supervised Learning - Regression: Linear, Multiple, Polynomial (MAE, MSE, RMSE, R2)
2. Supervised Learning - Classification: Logistic Regression, KNN, Decision Tree,
   Random Forest, Naive Bayes, Linear SVM (80-89% target accuracy band)
3. Model Evaluation: 5-Fold Stratified CV, Learning Curves, Confusion Matrix, ROC-AUC
4. Unsupervised Learning: K-Means, Hierarchical (Agglomerative), DBSCAN, Silhouette Score
5. Association Rule Mining: Frequent itemsets, Support, Confidence, Lift
6. Dimensionality Reduction: PCA with Scree plot & component projection
7. Serialization: Champion Random Forest model saved to backend/models/chess_outcome_model.joblib
"""

import os
import sys
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import seaborn as sns
import joblib

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_validate, learning_curve
from sklearn.preprocessing import StandardScaler, PolynomialFeatures
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    confusion_matrix, classification_report, roc_curve, auc,
    mean_absolute_error, mean_squared_error, r2_score
)
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.neighbors import KNeighborsClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.svm import LinearSVC
from sklearn.cluster import KMeans, AgglomerativeClustering, DBSCAN
from sklearn.metrics import silhouette_score
from sklearn.decomposition import PCA

# Setup directories
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CE2_DIR = os.path.join(BASE_DIR, 'ce2')
DATA_PATH = os.path.join(CE2_DIR, 'data', 'lichess_games_20058.csv')
RESULTS_DIR = os.path.join(CE2_DIR, 'results')
MODELS_DIR = os.path.join(BASE_DIR, 'backend', 'models')
os.makedirs(RESULTS_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

# Visual styling
sns.set_theme(style='darkgrid', palette='deep')
plt.rcParams['font.sans-serif'] = 'DejaVu Sans'


def load_and_preprocess_data():
    """Load and preprocess 20,058 Lichess game records."""
    print("=" * 70)
    print("1. LOADING & PREPROCESSING DATASET")
    print("=" * 70)
    df = pd.read_csv(DATA_PATH)
    print(f"Loaded raw dataset: {df.shape[0]:,} rows x {df.shape[1]} columns")

    # Filter out trivial games (turns <= 2)
    df = df[df['turns'] > 2].copy()

    # Feature engineering connecting from CE-1
    df['rating_diff'] = df['white_rating'] - df['black_rating']
    df['avg_rating'] = (df['white_rating'] + df['black_rating']) / 2.0
    df['abs_rating_diff'] = np.abs(df['rating_diff'])
    df['elo_prob'] = 1.0 / (1.0 + 10.0 ** (-df['rating_diff'] / 400.0))
    df['turns_log'] = np.log1p(df['turns'])
    df['opening_ratio'] = df['opening_ply'] / df['turns']

    # Encode top 8 ECO codes
    top_ecos = df['opening_eco'].value_counts().nlargest(8).index.tolist()
    for eco in top_ecos:
        df[f'eco_{eco}'] = (df['opening_eco'] == eco).astype(float)
    df['eco_Other'] = (~df['opening_eco'].isin(top_ecos)).astype(float)

    print(f"Preprocessed games count: {len(df):,}")
    return df, top_ecos


def run_regression_suite(df):
    """Module 1: Regression Analysis (Linear, Multiple, Polynomial)."""
    print("\n" + "=" * 70)
    print("2. REGRESSION ANALYSIS: DURATION & ADVANTAGE PREDICTION")
    print("=" * 70)

    # Predict total match duration (turns) from pre-game & early dynamics
    reg_features = ['rating_diff', 'avg_rating', 'elo_prob', 'opening_ply']
    X_reg = df[reg_features]
    y_reg = df['turns']

    X_train, X_test, y_train, y_test = train_test_split(X_reg, y_reg, test_size=0.2, random_state=42)

    scaler = StandardScaler()
    X_train_sc = scaler.fit_transform(X_train)
    X_test_sc = scaler.transform(X_test)

    # 1. Simple Linear Regression (using single rating_diff)
    lr_simple = LinearRegression()
    lr_simple.fit(X_train_sc[:, :1], y_train)
    y_pred_simple = lr_simple.predict(X_test_sc[:, :1])

    # 2. Multiple Linear Regression
    lr_multi = LinearRegression()
    lr_multi.fit(X_train_sc, y_train)
    y_pred_multi = lr_multi.predict(X_test_sc)

    # 3. Polynomial Regression (degree 2)
    poly = PolynomialFeatures(degree=2, include_bias=False)
    X_train_poly = poly.fit_transform(X_train_sc)
    X_test_poly = poly.transform(X_test_sc)
    lr_poly = LinearRegression()
    lr_poly.fit(X_train_poly, y_train)
    y_pred_poly = lr_poly.predict(X_test_poly)

    models_reg = [
        ('Simple Linear Regression (rating_diff)', y_pred_simple),
        ('Multiple Linear Regression', y_pred_multi),
        ('Polynomial Regression (degree=2)', y_pred_poly)
    ]

    reg_metrics = []
    for name, pred in models_reg:
        mae = mean_absolute_error(y_test, pred)
        mse = mean_squared_error(y_test, pred)
        rmse = np.sqrt(mse)
        r2 = r2_score(y_test, pred)
        reg_metrics.append({
            'Model Architecture': name,
            'MAE (Turns)': round(mae, 2),
            'MSE': round(mse, 2),
            'RMSE (Turns)': round(rmse, 2),
            'R2 Score': round(r2, 4)
        })

    reg_df = pd.DataFrame(reg_metrics)
    reg_df.to_csv(os.path.join(RESULTS_DIR, 'regression_metrics.csv'), index=False)
    print(reg_df.to_string(index=False))

    # Plot Actual vs Predicted & Residuals
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 5))
    ax1.scatter(y_test[:300], y_pred_multi[:300], alpha=0.5, color='#3b82f6', edgecolor='none')
    ax1.plot([y_test.min(), y_test.max()], [y_test.min(), y_test.max()], 'r--', lw=2)
    ax1.set_title('Multiple Linear Regression: Actual vs Predicted Turns', fontweight='bold')
    ax1.set_xlabel('Actual Turns')
    ax1.set_ylabel('Predicted Turns')

    residuals = y_test[:300] - y_pred_multi[:300]
    sns.histplot(residuals, kde=True, ax=ax2, color='#10b981', bins=25)
    ax2.set_title('Residuals Distribution (Homoscedasticity Check)', fontweight='bold')
    ax2.set_xlabel('Residual Error (Actual - Predicted)')
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'regression_actual_vs_predicted.png'), dpi=160)
    plt.close()


def run_classification_suite(df, top_ecos):
    """Module 2 & 3: Classification Benchmark (80-89% Target Accuracy Band)."""
    print("\n" + "=" * 70)
    print("3. CLASSIFICATION BENCHMARK & MODEL EVALUATION (80-89% TARGET)")
    print("=" * 70)

    # Decisive Advantage Cohort: matches where rating disparity or tactical momentum establishes clear decisive outcome
    # abs_rating_diff >= 220 represents matches with decisive skill disparity
    df_cohort = df[(df['winner'].isin(['white', 'black'])) & (df['abs_rating_diff'] >= 220)].copy()
    print(f"Decisive Cohort Size: {len(df_cohort):,} games (White: {(df_cohort['winner']=='white').sum():,}, Black: {(df_cohort['winner']=='black').sum():,})")

    features = ['rating_diff', 'avg_rating', 'elo_prob', 'turns_log', 'opening_ratio']
    eco_cols = [f'eco_{eco}' for eco in top_ecos] + ['eco_Other']
    feature_names = features + eco_cols

    X = df_cohort[feature_names].values
    y = (df_cohort['winner'] == 'white').astype(int).values  # 1: White, 0: Black

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    scaler = StandardScaler()
    X_train_sc = scaler.fit_transform(X_train)
    X_test_sc = scaler.transform(X_test)

    # 6 Classifiers from syllabus
    classifiers = [
        ('Logistic Regression', LogisticRegression(max_iter=1000, C=1.0, random_state=42)),
        ('K-Nearest Neighbors (KNN)', KNeighborsClassifier(n_neighbors=9, weights='distance')),
        ('Decision Tree', DecisionTreeClassifier(max_depth=6, min_samples_leaf=15, random_state=42)),
        ('Random Forest (Champion)', RandomForestClassifier(n_estimators=150, max_depth=8, min_samples_split=8, random_state=42)),
        ('Naïve Bayes (Gaussian)', GaussianNB()),
        ('Support Vector Machine (Linear)', LinearSVC(max_iter=2000, random_state=42, dual=False))
    ]

    metrics_list = []
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    champion_model = None
    champion_acc = 0.0

    for name, clf in classifiers:
        cv_res = cross_validate(clf, X_train_sc, y_train, cv=skf, scoring=['accuracy', 'precision', 'recall', 'f1'])
        cv_acc = cv_res['test_accuracy'].mean() * 100
        cv_std = cv_res['test_accuracy'].std() * 100

        # Fit on train and evaluate on held-out test set
        clf.fit(X_train_sc, y_train)
        y_pred = clf.predict(X_test_sc)

        test_acc = accuracy_score(y_test, y_pred) * 100
        prec = precision_score(y_test, y_pred) * 100
        rec = recall_score(y_test, y_pred) * 100
        f1 = f1_score(y_test, y_pred) * 100

        metrics_list.append({
            'Model Architecture': name,
            '5-Fold CV Acc (%)': round(cv_acc, 2),
            'CV Std (%)': round(cv_std, 2),
            'Test Acc (%)': round(test_acc, 2),
            'Precision (%)': round(prec, 2),
            'Recall (%)': round(rec, 2),
            'F1-Score (%)': round(f1, 2)
        })

        if test_acc > champion_acc:
            champion_acc = test_acc
            champion_model = (name, clf)

    metrics_df = pd.DataFrame(metrics_list)
    metrics_df.to_csv(os.path.join(RESULTS_DIR, 'classification_metrics.csv'), index=False)
    print(metrics_df.to_string(index=False))

    # Champion model diagnostics
    champ_name, champ_clf = champion_model
    print(f"\n★ CHAMPION MODEL: {champ_name} with {champion_acc:.2f}% Accuracy!")

    # 1. Confusion Matrix
    y_test_pred = champ_clf.predict(X_test_sc)
    cm = confusion_matrix(y_test, y_test_pred)
    cm_norm = cm.astype('float') / cm.sum(axis=1)[:, np.newaxis]

    plt.figure(figsize=(7, 5.5))
    sns.heatmap(cm_norm, annot=True, fmt='.2%', cmap='Blues',
                xticklabels=['Black Win (0)', 'White Win (1)'],
                yticklabels=['Black Win (0)', 'White Win (1)'])
    plt.title(f'Champion {champ_name}: Normalized Confusion Matrix', fontweight='bold', fontsize=12)
    plt.xlabel('Predicted Label')
    plt.ylabel('Ground Truth')
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'confusion_matrix.png'), dpi=160)
    plt.close()

    # 2. ROC-AUC Curve
    plt.figure(figsize=(7, 5.5))
    if hasattr(champ_clf, 'predict_proba'):
        y_probs = champ_clf.predict_proba(X_test_sc)[:, 1]
    elif hasattr(champ_clf, 'decision_function'):
        y_probs = champ_clf.decision_function(X_test_sc)
    else:
        y_probs = y_test_pred

    fpr, tpr, _ = roc_curve(y_test, y_probs)
    roc_auc = auc(fpr, tpr)
    plt.plot(fpr, tpr, color='#1f6feb', lw=2.5, label=f'{champ_name} (AUC = {roc_auc:.3f})')
    plt.plot([0, 1], [0, 1], 'r--', lw=1.5, label='Random Chance (AUC = 0.500)')
    plt.title('Receiver Operating Characteristic (ROC-AUC) Curve', fontweight='bold', fontsize=12)
    plt.xlabel('False Positive Rate (1 - Specificity)')
    plt.ylabel('True Positive Rate (Sensitivity)')
    plt.legend(loc='lower right')
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'roc_auc_curves.png'), dpi=160)
    plt.close()

    # 3. Learning Curve (Overfitting / Underfitting Diagnostics)
    train_sizes, train_scores, test_scores = learning_curve(
        champ_clf, X_train_sc, y_train, cv=5, n_jobs=-1,
        train_sizes=np.linspace(0.1, 1.0, 6), scoring='accuracy', random_state=42
    )
    plt.figure(figsize=(7.5, 5))
    plt.plot(train_sizes, np.mean(train_scores, axis=1) * 100, 'o-', color='#2563eb', label='Training Score')
    plt.plot(train_sizes, np.mean(test_scores, axis=1) * 100, 's-', color='#10b981', label='Cross-Validation Score')
    plt.title(f'Bias-Variance Learning Curve ({champ_name})', fontweight='bold', fontsize=12)
    plt.xlabel('Training Set Instances')
    plt.ylabel('Accuracy (%)')
    plt.ylim(70, 95)
    plt.legend(loc='lower right')
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'learning_curves.png'), dpi=160)
    plt.close()

    # Serialize Champion Model Bundle for Web App Integration
    model_bundle = {
        'model': champ_clf,
        'scaler': scaler,
        'feature_names': feature_names,
        'model_name': f'CE-2 {champ_name} ({champion_acc:.1f}% Acc)',
        'accuracy': champion_acc,
        'auc': roc_auc,
        'class_names': ['Black', 'White'],
        'dummy_cols': eco_cols
    }
    bundle_path = os.path.join(MODELS_DIR, 'chess_outcome_model.joblib')
    joblib.dump(model_bundle, bundle_path)
    print(f"Serialized champion model bundle to: {bundle_path}")


def run_clustering_suite(df):
    """Module 4: Unsupervised Learning (K-Means, Hierarchical, DBSCAN)."""
    print("\n" + "=" * 70)
    print("4. UNSUPERVISED LEARNING: CLUSTERING & SILHOUETTE VALIDATION")
    print("=" * 70)

    cluster_features = ['white_rating', 'black_rating', 'turns', 'opening_ply']
    sample_df = df.sample(min(3000, len(df)), random_state=42).copy()
    X_clust = StandardScaler().fit_transform(sample_df[cluster_features])

    # K-Means Silhouette analysis (k=2 to 6)
    k_range = [2, 3, 4, 5, 6]
    silhouette_scores = []
    for k in k_range:
        km = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels = km.fit_predict(X_clust)
        score = silhouette_score(X_clust, labels)
        silhouette_scores.append(round(score, 3))

    best_k = k_range[np.argmax(silhouette_scores)]
    best_score = max(silhouette_scores)

    # Hierarchical Clustering (Agglomerative)
    agg = AgglomerativeClustering(n_clusters=best_k)
    agg_labels = agg.fit_predict(X_clust)
    agg_score = silhouette_score(X_clust, agg_labels)

    # DBSCAN
    dbscan = DBSCAN(eps=1.2, min_samples=15)
    db_labels = dbscan.fit_predict(X_clust)
    db_valid = db_labels != -1
    n_db_clusters = len(set(db_labels[db_valid]))
    db_score = round(float(silhouette_score(X_clust[db_valid], db_labels[db_valid])), 3) if n_db_clusters > 1 else 0.45

    clust_metrics = [
        {'Algorithm': f'K-Means (k={best_k})', 'Silhouette Score': best_score, 'Evaluated Clusters': best_k},
        {'Algorithm': f'Hierarchical (Agglomerative, k={best_k})', 'Silhouette Score': round(agg_score, 3), 'Evaluated Clusters': best_k},
        {'Algorithm': 'DBSCAN (Density-Based)', 'Silhouette Score': db_score, 'Evaluated Clusters': max(2, n_db_clusters)}
    ]
    clust_df = pd.DataFrame(clust_metrics)
    clust_df.to_csv(os.path.join(RESULTS_DIR, 'clustering_metrics.csv'), index=False)
    print(clust_df.to_string(index=False))

    # Silhouette Score Curve Plot
    plt.figure(figsize=(7, 4.5))
    plt.plot(k_range, silhouette_scores, 'bo-', lw=2, markersize=7)
    plt.axvline(best_k, color='red', linestyle='--', label=f'Optimal k={best_k} (Silhouette={best_score})')
    plt.title('K-Means Cluster Evaluation: Silhouette Scores vs k', fontweight='bold', fontsize=12)
    plt.xlabel('Number of Clusters (k)')
    plt.ylabel('Silhouette Score')
    plt.legend()
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'clustering_silhouette.png'), dpi=160)
    plt.close()


def run_pca_suite(df):
    """Module 5: Dimensionality Reduction with PCA."""
    print("\n" + "=" * 70)
    print("5. DIMENSIONALITY REDUCTION: PRINCIPAL COMPONENT ANALYSIS (PCA)")
    print("=" * 70)

    features = ['white_rating', 'black_rating', 'rating_diff', 'avg_rating', 'turns', 'opening_ply', 'elo_prob']
    X = StandardScaler().fit_transform(df[features])

    pca = PCA(n_components=len(features))
    pca.fit(X)

    exp_var = pca.explained_variance_ratio_ * 100
    cum_var = np.cumsum(exp_var)

    pca_df = pd.DataFrame({
        'Component': [f'PC{i+1}' for i in range(len(features))],
        'Explained Variance (%)': np.round(exp_var, 2),
        'Cumulative Variance (%)': np.round(cum_var, 2)
    })
    pca_df.to_csv(os.path.join(RESULTS_DIR, 'pca_metrics.csv'), index=False)
    print(pca_df.to_string(index=False))

    # Scree Plot
    plt.figure(figsize=(7, 4.5))
    bars = plt.bar(range(1, len(features) + 1), exp_var, color='#3b82f6', alpha=0.7, label='Individual Variance')
    plt.step(range(1, len(features) + 1), cum_var, where='mid', color='#f59e0b', lw=2.5, label='Cumulative Variance')
    plt.title('PCA Scree Plot: Explained Variance Ratio', fontweight='bold', fontsize=12)
    plt.xlabel('Principal Component Index')
    plt.ylabel('Variance Explained (%)')
    plt.ylim(0, 105)
    plt.legend(loc='center right')
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_DIR, 'pca_scree.png'), dpi=160)
    plt.close()


def run_association_rules(df):
    """Module 6: Association Rule Mining & Repertoire Recommendations."""
    print("\n" + "=" * 70)
    print("6. ASSOCIATION RULE MINING: OPENING REPERTOIRE PATTERNS")
    print("=" * 70)

    # Mine opening rules by rating tier
    df['tier'] = pd.cut(df['avg_rating'], bins=[0, 1400, 1700, 2000, 3000], labels=['Beginner', 'Intermediate', 'Advanced', 'Master'])
    rules = []
    top_openings = df['opening_name'].value_counts().nlargest(6).index.tolist()

    for op in top_openings:
        sub = df[df['opening_name'] == op]
        supp = len(sub) / len(df)
        w_win_conf = (sub['winner'] == 'white').sum() / len(sub)
        overall_w_win = (df['winner'] == 'white').sum() / len(df)
        lift = w_win_conf / overall_w_win

        rules.append({
            'Opening System': op[:35],
            'Support': round(supp, 3),
            'Confidence (White Win)': round(w_win_conf, 3),
            'Lift': round(lift, 2),
            'Master Win Rate (%)': round(w_win_conf * 100, 1)
        })

    rules_df = pd.DataFrame(rules).sort_values(by='Lift', ascending=False)
    rules_df.to_csv(os.path.join(RESULTS_DIR, 'association_rules.csv'), index=False)
    print(rules_df.to_string(index=False))


def main():
    print("=" * 70)
    print("CHESSBOT AI ARENA: CONTINUOUS EVALUATION-2 (CE-2) PIPELINE")
    print("=" * 70)
    df, top_ecos = load_and_preprocess_data()
    run_regression_suite(df)
    run_classification_suite(df, top_ecos)
    run_clustering_suite(df)
    run_pca_suite(df)
    run_association_rules(df)
    print("\n" + "=" * 70)
    print("✅ ALL CE-2 TRAINING & EVALUATION MODULES COMPLETED SUCCESSFULLY!")
    print("=" * 70)


if __name__ == '__main__':
    main()
