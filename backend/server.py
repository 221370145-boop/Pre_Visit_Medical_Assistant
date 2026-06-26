#!/usr/bin/env python3
"""
PVMA Llama-3-8B Backend API Server
FastAPI server wrapping the LlamaInferenceEngine for the React Native frontend.
Endpoints match apiService.js expectations.

Run:  python3 server.py
"""

import os
import sys
import time
import json
import logging
import torch
from typing import List, Dict, Optional
from pydantic import BaseModel

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

# Setup path so we can import from inference/
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inference.moei_inference import LlamaInferenceEngine

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ─── FastAPI App ───────────────────────────────────────
app = FastAPI(title="PVMA Llama-3 Backend", version="2.0")

# Allow all origins for local development (React Native / Expo)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Global State ──────────────────────────────────────
engine: Optional[LlamaInferenceEngine] = None
sessions: Dict[str, LlamaInferenceEngine] = {}
start_time = time.time()

# ─── Request / Response Models ─────────────────────────
class ChatRequest(BaseModel):
    message: str
    session_id: str = "default"
    conversation_history: List[dict] = []

class MessagesRequest(BaseModel):
    messages: List[dict]
    patient_info: Optional[dict] = None

class ChatResponse(BaseModel):
    response: str
    session_id: str

class SummaryResponse(BaseModel):
    summary: Optional[str]

class SOAPResponse(BaseModel):
    soap: Optional[str]
    Subjective: Optional[str] = None
    Objective: Optional[str] = None
    Assessment: Optional[str] = None
    Plan: Optional[str] = None

class ReasonResponse(BaseModel):
    reason: Optional[str]


# ─── Helper: Get or create session engine ──────────────
def get_session_engine(session_id: str) -> LlamaInferenceEngine:
    """Reuse the single loaded model but track conversation per session."""
    global engine
    if engine is None:
        raise RuntimeError("Model not loaded yet")
    
    if session_id not in sessions:
        # Create a lightweight session wrapper that shares the model
        sessions[session_id] = engine
    return sessions[session_id]


def _rebuild_engine_state(eng: LlamaInferenceEngine, messages: list, patient_info: dict = None):
    """Rebuild conversation history AND dialogue state from frontend messages.
    This is critical for report generation endpoints that receive messages
    independently from the chat flow. Without this, the dialogue state
    (confirmed/denied symptoms) would be empty."""
    eng.conversation_history = []
    # Reset dialogue state so we rebuild cleanly
    for key in eng._dialogue_state:
        eng._dialogue_state[key] = None
    eng._symptom_details = {}
    eng._turn_count = 0
    
    # Store patient demographics for use in report generation
    eng._patient_info = patient_info or {}
    
    for msg in messages:
        role = "user" if msg.get("sender") == "user" else "assistant"
        content = msg.get("text", "")
        eng.conversation_history.append({"role": role, "content": content})
        
        # Replay patient messages through dialogue state tracker
        if role == "user":
            eng._turn_count += 1
            eng._update_dialogue_state(content)
    
    logger.info(f"Rebuilt state: {eng._turn_count} patient turns, "
                f"confirmed={sum(1 for v in eng._dialogue_state.values() if v is True)}, "
                f"denied={sum(1 for v in eng._dialogue_state.values() if v == 'denied')}")


# ─── Startup Event ─────────────────────────────────────
@app.on_event("startup")
async def load_model():
    global engine
    logger.info("🚀 Loading Llama-3-8B model and adapters...")
    engine = LlamaInferenceEngine()
    logger.info("✅ Model loaded successfully!")


# ─── Endpoints ─────────────────────────────────────────

@app.get("/health")
async def health_check():
    return {
        "status": "healthy" if engine else "loading",
        "components_loaded": engine is not None,
        "mode": "llama3-moei",
        "uptime_seconds": round(time.time() - start_time, 1),
        "device": str(engine.device) if engine else "unknown"
    }


@app.post("/chat")
async def chat(req: ChatRequest):
    """Send a message and get AI response. Manages conversation per session."""
    try:
        eng = get_session_engine(req.session_id)
        
        # If the frontend sends full history, sync it
        if req.conversation_history and len(req.conversation_history) > 0:
            eng.conversation_history = []
            for msg in req.conversation_history:
                # Handle both frontend format (sender/text) and standard format (role/content)
                role = msg.get("role") or ("user" if msg.get("sender") == "user" else "assistant")
                content = msg.get("content") or msg.get("text", "")
                eng.conversation_history.append({"role": role, "content": content})
            eng._turn_count = sum(1 for m in eng.conversation_history if m.get("role") in ("user", "patient"))
        
        response_text = eng.generate_response(req.message)
        return ChatResponse(response=response_text, session_id=req.session_id)
    except Exception as e:
        logger.error(f"Chat error: {e}")
        return ChatResponse(
            response="I'm here to help — could you tell me more about how you're feeling?",
            session_id=req.session_id
        )


@app.post("/summary")
async def generate_summary(req: MessagesRequest):
    """Generate clinical summary from chat messages."""
    try:
        if engine is None:
            return SummaryResponse(summary=None)
        
        # Build conversation history AND rebuild dialogue state
        _rebuild_engine_state(engine, req.messages, req.patient_info)
        
        # Switch to summary adapter and generate
        summary = engine.generate_summary()
        return SummaryResponse(summary=summary)
    except Exception as e:
        logger.error(f"Summary error: {e}")
        return SummaryResponse(summary=None)


@app.post("/generate-soap")
async def generate_soap(req: MessagesRequest):
    """Generate SOAP note from chat messages."""
    try:
        if engine is None:
            return SOAPResponse(soap=None)
        
        # Build conversation history AND rebuild dialogue state
        _rebuild_engine_state(engine, req.messages, req.patient_info)
        
        # Switch to SOAP adapter and generate
        raw_soap = engine.generate_soap()
        
        # If model returned None, return empty SOAP
        if not raw_soap:
            return SOAPResponse(soap=None)
        
        # Try to parse as JSON for structured response
        result = SOAPResponse(soap=raw_soap)
        try:
            import re
            cleaned = raw_soap.strip()
            
            # Find JSON block using regex if there's conversational filler
            json_match = re.search(r'\{.*\}', cleaned, re.DOTALL)
            if json_match:
                cleaned = json_match.group(0)
            
            parsed = json.loads(cleaned)
            result.Subjective = parsed.get("Subjective", parsed.get("subjective", ""))
            result.Objective = parsed.get("Objective", parsed.get("objective", ""))
            result.Assessment = parsed.get("Assessment", parsed.get("assessment", ""))
            result.Plan = parsed.get("Plan", parsed.get("plan", ""))
        except json.JSONDecodeError:
            logger.warning(f"SOAP output was not valid JSON. Raw output: {raw_soap}")
        
        return result
    except Exception as e:
        logger.error(f"SOAP error: {e}")
        return SOAPResponse(soap=None)


@app.post("/reason-for-visit")
async def reason_for_visit(req: MessagesRequest):
    """Extract chief complaint / reason for visit."""
    try:
        if engine is None:
            return ReasonResponse(reason=None)
            
        # Build conversation history AND rebuild dialogue state
        _rebuild_engine_state(engine, req.messages, req.patient_info)
            
        reason = engine.generate_reason_for_visit()
        return ReasonResponse(reason=reason)
    except Exception as e:
        logger.error(f"Reason error: {e}")
        return ReasonResponse(reason=None)


if __name__ == "__main__":
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
        log_level="info"
    )
