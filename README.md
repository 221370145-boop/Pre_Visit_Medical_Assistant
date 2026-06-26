# PVMA — Pre-Visit Medical Assistant

> **AI-Powered Clinical Documentation System using Llama-3-8B with Mixture of Expert Inference (MoEI)**

## Project Overview

PVMA is a complete clinical documentation pipeline that uses a fine-tuned Llama-3-8B model with 4 specialized LoRA adapters to:
1. **Triage patients** through empathetic, clinically-guided conversations
2. **Generate clinical summaries** from doctor-patient dialogues
3. **Produce SOAP notes** in strict JSON format following NLM standards

This directory contains ONLY the necessary code to run the frontend application and the backend API server.

---

## Project Structure

```
PVMA_Final_Submission/
├── README.md                          # This file
│
├── backend/                           # Python Backend (FastAPI + Llama-3)
│   ├── server.py                      # FastAPI server (main entry point)
│   ├── requirements.txt               # Python dependencies
│   ├── inference/
│   │   └── moei_inference.py          # MoEI engine (DST, Router, Adapters)
│   ├── training/
│   │   └── config.py                  # Model hyperparameters & paths
│   └── adapters/                      # Trained LoRA weights (Excluded from GitHub due to 25MB limit. See Google Drive ZIP)
│       ├── medical/                   # MedQuAD adapter
│       ├── empathy/                   # EmpatheticDialogues adapter
│       ├── summary/                   # ACI-Bench adapter
│       └── soap/                      # MEDIQA-Chat adapter
│
└── frontend/                          # React Native App (Expo)
    ├── package.json
    ├── app.json
    ├── .env                           # Environment variables
    ├── app/                           # Expo Router entry
    ├── Screens/                       # All UI screens
    │   ├── LoginScreen.js
    │   ├── Signup.js
    │   ├── PatientDashboard.js
    │   ├── DoctorDashboard.js
    │   ├── ChatScreen.js              # AI chat interface
    │   ├── ConsultationReportScreen.js
    │   ├── DoctorPatientDetail.js
    │   ├── SoapScreen.js              # SOAP note viewer
    │   ├── ProfileScreen.js
    │   └── theme.js                   # Design system
    ├── services/
    │   └── apiService.js              # Backend API client
    ├── config/
    │   └── firebase.js                # Firebase configuration
    └── context/
        └── UserContext.js             # Auth context provider
```

---

## Prerequisites

### Hardware Requirements & Training Environment
- **GPU:** NVIDIA RTX 4080 (16GB VRAM) or higher. *(Note: The model and LoRA adapters were strictly trained and tested on an RTX 4080).*
- **RAM:** ≥64GB system RAM *(Crucial for loading the 32GB base model during execution).*
- **Storage:** ≥50GB free disk space *(Required to accommodate the 32GB model weights, environment dependencies, and project files).*

### Software
- **Python:** 3.10+
- **CUDA:** 12.0+ with compatible NVIDIA drivers
- **Node.js:** 18+ with npm
- **Expo CLI:** `npm install -g expo-cli`

---

## Setup & Run Instructions

### Step 1: Download Base Model

Download Meta Llama-3-8B and place it at the path specified in `backend/training/config.py`:
```bash
# Update the model_name path in config.py to your local Llama-3-8B location
```

### Step 2: Backend Setup

```bash
cd backend

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the server
PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True python3 server.py
```

Wait for the log message: `✅ Model loaded successfully!`

The server runs at `http://localhost:8000`

### Step 3: Frontend Setup

Open a **new terminal** and navigate to the frontend directory. *(Note: Because `node_modules` are excluded from this repository to save space, you must install the dependencies first to recreate them)*:

```bash
cd frontend

# Install dependencies
npm install

# Start Expo dev server
npx expo start
```

Scan the QR code with the Expo Go app on your phone, or press `w` to run it in a web browser.
