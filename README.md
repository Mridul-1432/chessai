# ♟️ ChessBot AI Arena & Machine Learning Platform

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Backend-Flask%203.1-green.svg)](https://flask.palletsprojects.com/)
[![Stockfish](https://img.shields.io/badge/Engine-Stockfish%2018-black.svg)](https://stockfishchess.org/)
[![scikit-learn](https://img.shields.io/badge/ML-scikit--learn%201.4%2B-orange.svg)](https://scikit-learn.org/)
[![Status](https://img.shields.io/badge/Verification-6%2F6%20Checks%20Passed-brightgreen.svg)](run_tests.py)

An end-to-end Intelligent Chess Platform and Machine Learning Analytics system developed for **Continuous Evaluation (CE-1 & CE-2)** coursework in **Artificial Intelligence & Machine Learning (AIML)**.

---

## 🏛️ Academic Course Details

* **Institution:** Chitkara University Institute of Engineering & Technology, Chitkara University, Punjab *(Accredited by NAAC with Grade 'A+')*
* **Department:** Department of Computer Science & Engineering
* **Course:** Artificial Intelligence & Machine Learning (`24CSE0316`)
* **Academic Cycle:** B.E. Computer Science & Engineering — Batch 2024 (June–December 2026)
* **Project Mentor:** **Dr. Himanshu Gupta**, Assistant Professor, Department of CSE

### 👥 Project Team
| Student Name | Roll / Registration No. | Contribution / Focus Area |
| :--- | :---: | :--- |
| **Aryan Bajpai** | `2410990060` | Full-Stack UI/UX, Web Audio Synthesizer, Canvas Graph |
| **Hirdepal Singh** | `2410990410` | Supervised Learning Benchmarks, Regression & Classification |
| **Mrinal Jain** | `2410990463` | Unsupervised Clustering (K-Means/DBSCAN), PCA, Apriori |
| **Mridul Sharma** | `2410991432` | Backend REST API, Stockfish 18 Integration, Report Engine |

---

## 🚀 System Architecture Overview

The system bridges classical algorithmic chess engine evaluation with modern machine learning analytics:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND CLIENT (HTML5 / ES6)                   │
│  - Drag & Drop Board UI          - Live Position Evaluation Bar        │
│  - Move Feedback Toasts (!!)     - HTML5 Canvas Advantage Graph       │
│  - Post-Match Deep Game Review   - Procedural Web Audio Synthesizer    │
└────────────────────────────────────┬───────────────────────────────────┘
                                     │ HTTP REST Calls (JSON)
                                     ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        FLASK BACKEND (Python API)                      │
│  - /chess/get-move               - /chess/evaluate                     │
│  - /chess/get-hint               - /chess/analyze-game                 │
│  - /chess/predict-outcome (ML)   - /auth & /chess/history (SQLite)     │
└──────────────────┬─────────────────────────────────┬───────────────────┘
                   │ Subprocess IPC                  │ joblib Inference
                   ▼                                 ▼
┌───────────────────────────────────┐ ┌───────────────────────────────────┐
│     STOCKFISH 18 ENGINE (UCI)     │ │   CE-2 RANDOM FOREST ML MODEL     │
│  - Positional Evaluation          │ │  - Trained on 20,000+ Games       │
│  - Multi-threaded Best Move       │ │  - Match Outcome Probability      │
│  - Centipawn Loss (ACPL)          │ │  - Rating Imbalance Forecasting   │
└───────────────────────────────────┘ └───────────────────────────────────┘
```

---

## 🌟 Key Platform Features

### 1. Interactive Web Chess Arena
* **Arena-Themed UI:** Responsive interface honoring street chess culture (Washington Square Park / Union Square) with dark/light themes.
* **Dual Input Modes:** Fluid drag-and-drop piece movement alongside classic click-to-move.
* **Procedural Chess Audio:** Web Audio API sound synthesizer simulating physical wood piece moves, captures, castling, checks, and game endings without external audio assets.
* **Visual Gameplay Aids:** Last-move square indicators, legal move and capture highlights, king-in-check red warning pulse, captured pieces counter, and material differentials (`+3`, `+1`).
* **Flexible Time Controls:** Bullet (1m), Blitz (3m), Rapid (5m), Classical (10m), and Casual (unlimited).

### 2. Stockfish 18 Integration
* **Difficulty Levels:**
  * **Beginner:** ~800 Elo (Skill level 1, search depth 5)
  * **Balanced:** ~1400 Elo (Skill level 8, search depth 10)
  * **Expert:** ~2000 Elo (Skill level 15, search depth 15)
  * **Master:** 2400+ Elo (Skill level 20, search depth 18)
* **Real-time Evaluation Bar:** Positional advantage display (`+1.5`, `-0.8`, `M2`) with dynamic white win chance percentage.
* **Move Hints ("💡 Hint"):** Instant tactical recommendation and evaluation directly from the engine.
* **Tactical Undo ("↺ Undo"):** Smart ply takebacks for analysis and practice.

### 3. Post-Match Game Review & Analytics
* **Centipawn Loss (ACPL) Engine:** Compares player moves against Stockfish optimal evaluations.
* **Move Quality Categorization:**
  * **Brilliant (`!!`):** Tactical sacrifice or counter-intuitive move turning the advantage.
  * **Best (`★`):** Engine-preferred top move.
  * **Excellent / Good (`👍`):** Strong positional play maintaining winning equity.
  * **Inaccuracy / Mistake:** Minor concessions losing advantage.
  * **Blunder (`??`):** Severe blunder throwing positional or material advantage.
* **Interactive Canvas Advantage Graph:** Dynamic graph tracking advantage over time with hover tooltips and step-through move scrubbing.

### 4. Player Authentication & History (SQLite)
* **User Accounts:** Registration and login with password hashing (`werkzeug.security`).
* **Match History:** Persistent match records including PGN strings, durations, White/Black accuracies, and rating progressions.
* **Built-in Admin Viewer:** Visual browser database inspector accessible at `/admin/db`.

---

## 📊 Machine Learning Curriculum Coverage (CE-1 & CE-2)

The pipeline demonstrates the following CE-2 methods. Metrics below come from the reproducible real-data run, and should be presented with the limitations shown:

### 1. Supervised Learning — Classification & Outcome Prediction
* **Problem Formulation:** Multi-class classification forecasting match result (`White Win`, `Draw`, `Black Win`) from opening ECO, rating difference, and match characteristics.
* **Evaluated Algorithms:**
  * Logistic Regression (Multi-class with L2 regularization)
  * K-Nearest Neighbors (KNN with $k=7$)
  * Decision Tree Classifier (Gini Impurity, max depth 8)
  * **Random Forest Classifier (Champion Model: 100 estimators, max depth 12)**
  * Gaussian Naïve Bayes (Conditional independence baseline)
  * Linear Support Vector Machine (LinearSVC with calibrated probabilities)
* **Latest holdout results:** Gradient Boosting achieved 68.00% accuracy (5-fold CV accuracy 66.26%; macro F1 0.464). Draw recall was 0.000 on 172 held-out draw positions, so the headline accuracy does not indicate reliable draw detection.
* The notebook and trainer share a reproducible pipeline: 18,610 eligible early-game positions with 29 features and a stratified 80/20 split. The target is the eventual game outcome, not a pre-game forecast. Live probability calibration is not established.
* **Diagnostic plots and metrics:** confusion matrix, ROC-AUC curves, learning curves, classification report and model comparison table are saved under `ce2/results/`. The notebook writes distinct `notebook_*` artifacts there.

### 2. Supervised Learning — Regression Analysis
* **Target:** Predicting final game duration from ratings and observed-prefix features.
* **Models Tested:** Simple Linear, Multiple Linear, and Polynomial Regression (degrees 2 and 3).
* **Evaluation:** Polynomial degree 3 had the highest R² (0.0329), with MAE 25.60 plies and RMSE 33.11. The low R² means duration prediction is weak.

### 3. Unsupervised Learning & Clustering
* **K-Means and hierarchical clustering:** On a 1,500-position sample, silhouette scores are 0.093 and 0.066, respectively; the groups have weak separation.
* **DBSCAN:** Found no clusters and labelled all 1,500 sampled positions as noise with the selected settings.

### 4. Association Rule Learning & PCA
* **Association Mining:** Apriori and FP-Growth each returned 243 itemsets at minimum support 0.03. Rules describe association, not causation; example recommendations are patterns, not guaranteed best moves.
* **Principal Component Analysis (PCA):** The first two components explain 21.9% of variance (PC1 11.9%, PC2 10.0%).

### 5. Reinforcement Learning
* **Q-learning demonstration:** A tabular agent trains for 1,500 episodes in a six-state, two-action toy route. It demonstrates the update process; it is not a chess-playing agent.

---

## 📁 Repository Directory Structure

```
chessbot_project/
├── backend/                               # Flask REST API & Engine Utilities
│   ├── app.py                             # Main Flask application entrypoint
│   ├── requirements.txt                   # Backend Python dependencies
│   ├── test_stockfish.py                  # Standalone Stockfish integration test
│   ├── train_model.py                     # Model training & serialization script
│   ├── database/
│   │   ├── chess_arena.db                 # SQLite database (users, games)
│   │   └── db_config.py                   # DB connection & schema initialization
│   ├── models/
│   │   └── chess_outcome_model.joblib     # Serialized Champion Random Forest model
│   ├── routes/
│   │   ├── auth_routes.py                 # User authentication endpoints
│   │   ├── chess_routes.py                # Move generation & ML prediction endpoints
│   │   └── game_history_routes.py         # Match history & persistence endpoints
│   └── utils/
│       └── stockfish_engine.py            # Persistent thread-safe Stockfish wrapper
│
├── frontend/                              # Client-Side Web Application
│   ├── index.html                         # Arena UI layout & modals
│   ├── script.js                          # Game logic, canvas graphs & API integration
│   └── style.css                          # Modern dark-mode stylesheets
│
├── stockfish/                             # Stockfish 18 Executable
│   └── stockfish.exe                      # High-performance chess engine binary
│
├── ce1_submission/                        # Continuous Evaluation-1 Deliverables
│   ├── CE1_Presentation_and_Viva_Guide.md # CE-1 presentation & viva prep guide
│   └── chess_ai_ce1_notebook.ipynb        # CE-1 exploratory analysis Jupyter notebook
│
├── ce2/                                   # Fresh CE-2 workspace
│   ├── train_model.py                     # Position-aware model training pipeline
│   ├── chess_ai_ce2_learning.ipynb        # New syllabus-based learning notebook
│   ├── data/lichess_games_20058.csv       # Real Lichess game data
│   └── results/                           # New metrics and plots are generated here
│
├── report/                                # Academic Report Resources
│   ├── assets/
│   │   ├── chitkara_logo_small.jpeg       # University logo (Header)
│   │   └── chitkara_logo_large.jpeg       # University logo (Cover Page)
│   └── drafts/                            # Archived draft section templates
│
├── output/                                # Compiled Academic Submissions
│   └── ChessBot_AI_Arena_AIML_Project_Report.docx # Official 60-page Project Report
│
├── requirements.txt                       # Project-wide Python dependencies
├── run_tests.py                           # Master verification & automated test suite
├── build_submission_report.py             # DOCX academic report generator
└── README.md                              # Master project documentation
```

---

## ⚡ Quick Start Guide

### Step 1: Clone & Configure Virtual Environment
```bash
# Clone the repository (or navigate to project folder)
cd chessbot_project

# Create a virtual environment
python -m venv .venv

# Activate virtual environment
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# Windows (CMD):
.\.venv\Scripts\activate.bat
# Linux / macOS:
source .venv/bin/activate

# Install required dependencies
pip install -r requirements.txt
```

### Step 2: Run the Verification Suite
To confirm that all components, engine binaries, databases, and ML models are healthy:
```bash
python run_tests.py
```
**Expected Output:**
```
====================================================================
♟️  ChessBot AI Arena — Master Platform Verification
    Department of Computer Science & Engineering, Chitkara University
====================================================================
  [PASS] SQLite Database & Schema Integrity
  [PASS] Stockfish 18 Engine & Move Synthesis
  [PASS] Game Review & Move Quality Pipeline
  [PASS] CE-2 Random Forest Outcome Predictor
  [PASS] Frontend Asset & DOM Integrity
  [PASS] Academic Artifacts & Deliverables
--------------------------------------------------------------------
Result: 6/6 Checks Passed (100%)
--------------------------------------------------------------------
✅ ALL SYSTEMS OPERATIONAL AND AUTHENTICATED FOR EVALUATION.
```

### Step 3: Launch the Flask Backend API
```bash
cd backend
python app.py
```
The API starts at `http://127.0.0.1:5000`:
* Engine Health: `http://127.0.0.1:5000/health`
* Database Inspector: `http://127.0.0.1:5000/admin/db`

### Step 4: Open the Web Arena Frontend
Simply open `frontend/index.html` in any modern web browser (Google Chrome, Microsoft Edge, Mozilla Firefox) or use VS Code Live Server.

### Step 5: (Optional) Rebuild the Academic Project Report
To regenerate the official 60-page Chitkara University CE-2 Project Report:
```bash
python build_submission_report.py
```
Output document will be generated at `output/ChessBot_AI_Arena_AIML_Project_Report.docx`.

---

## 🎓 Viva Voce & Evaluation Cheat Sheet

| Question | Recommended Answer / Talking Point |
| :--- | :--- |
| **Q1: What is the core problem addressed by this project?** | Traditional chess engines require computationally expensive deep recursive tree searches ($O(b^d)$) constrained by the horizon effect. Our project combines Stockfish with a multi-paradigm Machine Learning pipeline to forecast match outcome probabilities and provide real-time pedagogy without recursive search overhead. |
| **Q2: Which ML model performed best for outcome prediction and why?** | In the latest run, Random Forest has the highest Macro F1 (0.433), while Linear SVM has the highest accuracy (62.94%). Neither is strong on draw detection: Random Forest draw precision is 6.69% and draw recall is 21.91%. These figures describe early-game prefix snapshots and are not calibrated live odds. |
| **Q3: How is game review and accuracy computed?** | The backend computes Centipawn Loss (ACPL) for each move against Stockfish's top evaluation. Accuracies are mapped using an exponential decay model ($100 \times e^{-0.012 \times \text{CPL}}$), categorizing moves into Brilliant, Best, Excellent, Good, Inaccuracies, Mistakes, and Blunders. |
| **Q4: How do you handle Stockfish engine concurrency in Python?** | We engineered a thread-safe `EngineManager` class in `backend/utils/stockfish_engine.py` using Python `threading.Lock()` to prevent race conditions during concurrent move calculation and evaluations. |
| **Q5: What unsupervised methods were implemented?** | We conducted **K-Means clustering** (validated via Silhouette Analysis), **Hierarchical Agglomerative Clustering** (visualized via Dendrograms), and **DBSCAN** for outlier detection in rating distributions. |

---

## 📄 License & Attribution
* Built for academic evaluation at **Chitkara University Institute of Engineering & Technology**.
* Stockfish engine is licensed under the **GNU General Public License v3 (GPL-3.0)**.
* UI and custom ML pipelines are maintained by the project team.
