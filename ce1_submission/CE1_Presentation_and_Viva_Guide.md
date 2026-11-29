# ♟️ Continuous Evaluation-1 (CE-1) Project Guide & Presentation Template
**Department of Computer Science & Engineering**  
**Chitkara University Institute of Engineering & Technology**  
*(Accredited by NAAC with Grade 'A+')*

---

## 🎯 1. Project Evaluation Alignment Overview

| Rubric Component | How Our Chess Project Aligns | Output in Google Colab / Deliverable |
| :--- | :--- | :--- |
| **1. Project Title & Overview** | *Intelligent Chess Outcome & Evaluation Prediction Using Game Dynamics & Engineered Features* | Executive overview connecting game theory with modern machine learning. |
| **2. Problem Statement** | Predicting chess match outcomes & evaluating advantages using pre-match and in-game dynamics instead of raw brute-force tree search. | Clear explanation of computational bottlenecks in game trees and ML heuristics. |
| **3. Objectives (3-5)** | 1. Clean & preprocess 20,000+ competitive chess records.<br>2. Perform missing value treatment & outlier verification.<br>3. Encode categorical features (Label & One-Hot).<br>4. Engineer key chess metrics (`rating_diff`, `opening_ratio`).<br>5. Conduct statistical EDA & prepare scaled train/test splits. | Code cell 1 with markdown breakdown. |
| **4. Dataset Collection & Description** | Lichess 20,000+ Competitive Chess Matches (Kaggle). Formats: `.csv`. Features: `white_rating`, `black_rating`, `turns`, `victory_status`, `winner`, `opening_eco`, etc. | `df.info()`, `df.describe()`, schema inspection table. |
| **5. Data Cleaning** | Drop non-predictive IDs (`id`, `created_at`), remove duplicates, filter out aborted/accidental games (`turns <= 2`). | `df.drop_duplicates()`, `df.drop()`, row count verification. |
| **6. Missing Values & Transformation** | Detect nulls across all columns. Impute numerical features via median and categorical features via mode. Verify with `assert df.isnull().sum().sum() == 0`. Clip extreme rating/turn values using IQR bounds and apply `log1p` to the right-skewed `turns` column. | Missing-value inspection, IQR verification, and transformed feature preview. |
| **6A. Data Integration** | Build a compact opening-reference table (`opening_eco` → `opening_family`) and merge it into the game records. This demonstrates combining the main game dataset with a domain reference dataset. | `merge()` result and row-count/key-integrity verification. |
| **7. Categorical Data Encoding** | **Label Encoding** on target `winner` (Draw: 0, White: 1, Black: 2).<br>**One-Hot Encoding** on `victory_status`, `skill_tier`, and top 8 `opening_eco` codes. | `pd.get_dummies()`, `df_encoded.head()`. |
| **8. EDA & Visualizations** | 1. Outcome distribution (White advantage).<br>2. Rating difference vs outcome boxplot.<br>3. Game length (turns) KDE distribution.<br>4. Feature correlation heatmap. | 4-panel high-res visualization (`eda_visualizations.png`) with detailed observations. |
| **9. Feature Engineering, Reduction & Selection** | Engineer `rating_diff`, `avg_rating`, `opening_ratio`, `skill_tier`, `game_phase`, and integrated `opening_family`. Reduce high-cardinality opening codes to top 8 + `Other`; remove identifiers and post-game leakage (`victory_status`) from features; then apply `VarianceThreshold` and mutual-information `SelectKBest` on training data only. | Selected-feature list plus reduced `X_train` / `X_test`. |
| **9A. Normalization & Standardization** | Demonstrate both `MinMaxScaler` normalization and `StandardScaler` standardization after the split. The standardized matrix is retained as the final CE-1 model-ready dataset. | Train-fitted scaler output, with no test-data leakage. |
| **10. Pre-Processing Dataset Screenshot** | Display final transformed, scaled, encoded training matrix ready for model algorithms. | Formatted DataFrame display (`display_df.head(10)`). |
| **11. Conclusion** | Summary of all CE-1 achievements: clean tabular dataset, zero leakage, standardized feature spaces. | Markdown conclusion block. |
| **12. Project Planning & Future Scope** | Roadmap for CE-2: Training Random Forest, XGBoost, and MLP classifiers, hyperparameter tuning, confusion matrix evaluation, and live Web Arena integration. | CE-2 timeline & architecture blueprint. |

---

## 🖥️ 2. Slide-by-Slide PPT Presentation Structure (12-14 Slides)

### Slide 1: Title & Group Details
- **Title**: Intelligent Chess Match Outcome & Position Evaluation Prediction
- **Course**: AI/ML Project — Continuous Evaluation-1 (CE-1)
- **Department**: Department of Computer Science & Engineering, Chitkara University
- **Team Members**: [Names & Roll Numbers of 3-4 Students]
- **Faculty Mentor / Evaluator**: [Professor's Name]

### Slide 2: Project Overview & Real-World Motivation
- Chess has an action space of $10^{120}$ possible positions (Shannon Number).
- Traditional engines rely on heavy computational minimax search; modern AI leverages data-driven machine learning to predict outcomes, evaluate positions, and guide heuristics.
- Our project bridges **statistical machine learning on 20,000+ competitive games** with a **live interactive web arena**.

### Slide 3: Problem Statement
- **Problem**: Accurately forecasting match outcomes and positional advantage based on player rating disparity, opening choice, and tactical move velocity without exhaustive game-tree traversal.
- **AI/ML Solution**: Supervised classification models trained on cleaned, engineered, and standardized tabular chess features.

### Slide 4: 3-5 Specific Objectives
1. Acquire, audit, and clean 20,000+ competitive chess records.
2. Formulate and treat missing values and eliminate duplicate/aborted records.
3. Apply Label Encoding to ordinal targets and One-Hot Encoding to categorical parameters.
4. Engineer domain-specific features: Rating Disparity ($\Delta R$), Skill Tiers, and Opening Depth Ratios.
5. Perform Exploratory Data Analysis and prepare scaled, leak-free Train/Test datasets.

### Slide 5: Dataset Collection & Schema Description
- **Source**: Lichess Open Database / Kaggle Chess Dataset
- **Records**: 20,058 games across 16 raw features.
- **Key Columns**:
  - `white_rating`, `black_rating` (Numerical / Continuous)
  - `turns` (Numerical / Discrete)
  - `winner` (Categorical Target: White, Black, Draw)
  - `victory_status` (Categorical: Mate, Resign, Out of Time, Draw)
  - `opening_eco` (Categorical: Encyclopedia of Chess Openings)

### Slide 6: Data Cleaning & Missing Value Handling
- **Duplicate Treatment**: Identified and removed redundant records.
- **Outlier / Noise Filtering**: Filtered out non-games with $\le 2$ turns (misclicks and immediate forfeits).
- **Column Pruning**: Dropped non-predictive identifiers (`id`, `created_at`, `moves`).
- **Missing Value Strategy**: Verified nulls; applied median imputation for numericals and mode for categoricals. Final verification confirms 0 missing values.
- **Data Transformation**: Clipped extreme ratings/game lengths with IQR bounds and used `log1p(turns)` to reduce right-skew in game duration.
- **Data Integration**: Merged a separate opening reference table using `opening_eco` to add an `opening_family` feature.

### Slide 7: Categorical Encoding & Feature Engineering
- **Feature Engineering**:
  - `rating_diff = white_rating - black_rating` (Primary signal of match strength)
  - `avg_rating = (white_rating + black_rating) / 2` (Skill bracket classification)
  - `opening_ratio = opening_ply / turns` (Opening phase importance)
- **Encoding**:
  - Target: `winner` $\rightarrow$ `0: Draw, 1: White Win, 2: Black Win`
  - Features: One-Hot Encoding on `victory_status`, `skill_tier`, and top 8 `opening_eco` codes.

### Slide 8: Exploratory Data Analysis (EDA) — Visualizations
*(Insert the 4 generated graphs from `eda_visualizations.png`)*
- **Graph 1**: Outcome distribution (White Win: ~50%, Black Win: ~45%, Draw: ~5%).
- **Graph 2**: Boxplot of Rating Difference vs Match Winner.
- **Graph 3**: Distribution of Game Length (Right-skewed, peak at 40-60 turns).
- **Graph 4**: Correlation Heatmap showing linear relationships.

### Slide 9: Analytical Observations from EDA
- **First-Move Advantage**: White possesses a statistically significant $+5\\%$ win rate bias due to initial tempo.
- **Rating Decisiveness**: When `rating_diff` exceeds $\pm 200$, win probability surges over $75\\%$.
- **Draw Sparsity**: Draws occur primarily when `rating_diff` is near zero and among master-level games (`avg_rating > 1900`).

### Slide 10: Feature Selection, Scaling & Train-Test Split
- **Feature Matrix $X$**: Engineered and encoded features; **Target $y$**: Encoded winner. Post-game `victory_status` is excluded to avoid target leakage.
- **Feature Reduction/Selection**: Top 8 ECO codes + `Other` reduce dimensionality; `VarianceThreshold` removes constant features and mutual-information `SelectKBest` selects the 12 most informative features.
- **Scaling**: Demonstrated Min-Max normalization ($[0,1]$) and retained `StandardScaler` ($\mu = 0, \sigma = 1$) as the final model-ready representation.
- **Split**: 80% Training ($N = 16,000$), 20% Testing ($N = 4,000$) with stratified sampling.
- **Data Leakage Prevention**: Scaler fitted exclusively on $X_{train}$ and applied to $X_{test}$.

### Slide 11: Final Pre-processed Dataset View
*(Screenshot of the cleaned, scaled DataFrame table showing columns and normalized values)*

### Slide 12: Live Arena Integration (Bonus Showcase)
- Show a screenshot of our running Web Arena (`frontend/index.html`).
- Highlight how this preprocessed data and resulting models connect to real-time evaluation and player ratings in the live application.

### Slide 13: Conclusion & Future Scope (Roadmap for CE-2)
- **CE-1 Summary**: Successfully delivered an audit-ready, leak-free, scaled tabular dataset.
- **CE-2 Next Steps**:
  1. Train baseline & ensemble models (Logistic Regression, Random Forest, XGBoost).
  2. Implement Multi-Layer Perceptron (MLP) neural network.
  3. Hyperparameter tuning via 5-fold cross-validation.
  4. Integration of inference model into the Chess Arena backend.

---

## 👥 3. Group Division of Responsibilities (3-4 Students)

| Member | Assigned Presentation Topics | Viva Defense Area |
| :--- | :--- | :--- |
| **Student 1 (Lead)** | Title, Problem Statement, Objectives, Live Arena Integration | Business/Real-World problem formulation, Shannon number, how ML improves game analysis. |
| **Student 2** | Dataset Collection, Schema, Data Cleaning, Missing Value Treatment | Explain data cleaning logic, why aborted games were dropped, verification of 0 nulls. |
| **Student 3** | Feature Engineering, Categorical Encoding (Label vs One-Hot) | Mathematical formulation of `rating_diff`, dummy variable trap avoidance (`drop_first=True`). |
| **Student 4** | EDA Visualizations, Feature Scaling (`StandardScaler`), Train/Test Split | Explain the 4 graphs, data leakage prevention, stratified train-test splitting. |

---

## 🎓 4. Top Viva Questions & Winning Answers

**Q1: Why did you choose a Chess dataset for an AI/ML project?**  
> *"Chess provides a deterministic, mathematically grounded environment where performance metrics (Elo rating, move duration, opening theory) directly influence probability. Rather than using toy datasets like Iris or Titanic, this allows us to explore real-world tabular data engineering, non-linear rating dynamics, and directly deploy the model to an interactive arena."*

**Q2: How did you prevent data leakage during feature scaling?**  
> *"We strictly performed the `train_test_split` before scaling. We called `scaler.fit_transform()` only on the training set $X_{train}$, and then used `scaler.transform()` on the test set $X_{test}$. This ensures no distribution information from the test set leaked into the feature parameters."*

**Q3: Why did you use One-Hot Encoding for opening ECO instead of Label Encoding?**  
> *"Opening ECO codes (e.g., C50, B20) are nominal categorical variables with no intrinsic mathematical ordering. Label Encoding would falsely imply that C50 > B20. To keep dimensionality manageable, we selected the top 8 most frequent ECO categories and grouped rare openings under 'Other' before applying One-Hot Encoding with `drop_first=True` to avoid multicollinearity."*

**Q4: What was your strategy for handling missing values?**  
> *"We analyzed the distribution of each feature. For skewed numerical features like ratings and turns, median imputation was chosen because it is robust against extreme outliers. For categorical features, mode imputation was used. Finally, we programmatically verified zero remaining null values via an assertion check."*

**Q5: What is the primary predictor in your feature matrix?**  
> *"Our engineered feature `rating_diff` ($R_{white} - R_{black}$). Our correlation heatmap and boxplot EDA confirm that rating disparity has the strongest linear and non-linear correlation with the target variable `winner`."*
