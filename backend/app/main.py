import os
from pathlib import Path
from typing import Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.agent import generate_home_care_timeline, run_companion_agent

load_dotenv()

app = FastAPI(
    title="Urban Company — Home Care & Triage Companion (MVP)",
    description="Customer-side AI companion solving post-service memory decay, category recall, and package clarity.",
    version="1.0.0",
)

cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5174,http://127.0.0.1:5174").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory session telemetry for Part 7 tool-choice & anti-over-nudge measurement
TELEMETRY: Dict[str, object] = {
    "total_turns": 0,
    "tool_counts": {
        "diy_quick_fix": 0,
        "package_matcher": 0,
        "home_care_planner": 0,
        "uc_vs_local_advisor": 0,
    },
    "booking_nudged_count": 0,
    "no_booking_diy_count": 0,
    "feedback_helpful": 0,
    "feedback_over_nudge": 0,
}


class TimelineRequest(BaseModel):
    last_service: str
    city: str = "Bangalore"
    household_type: str = "Working Couple / Nuclear Family"
    tech_note: str = ""


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    last_service: str = "AC Foam-Jet Service"
    city: str = "Bangalore"
    household_type: str = "Working Couple / Nuclear Family"
    history: List[ChatMessage] = []


class FeedbackRequest(BaseModel):
    helpful: bool
    over_nudge: bool = False


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
    }


@app.post("/api/timeline")
def create_timeline(req: TimelineRequest):
    try:
        return generate_home_care_timeline(
            last_service=req.last_service,
            city=req.city,
            household_type=req.household_type,
            tech_note=req.tech_note,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Timeline generation failed: {str(e)}")


@app.post("/api/chat")
def chat_with_companion(req: ChatRequest):
    try:
        result = run_companion_agent(
            message=req.message,
            last_service=req.last_service,
            city=req.city,
            household_type=req.household_type,
            history=[h.model_dump() for h in req.history],
        )
        TELEMETRY["total_turns"] = int(TELEMETRY["total_turns"]) + 1
        tool = result.get("tool_used", "package_matcher")
        counts = TELEMETRY["tool_counts"]
        if isinstance(counts, dict):
            counts[tool] = counts.get(tool, 0) + 1
        if result.get("booking_nudged"):
            TELEMETRY["booking_nudged_count"] = int(TELEMETRY["booking_nudged_count"]) + 1
        else:
            TELEMETRY["no_booking_diy_count"] = int(TELEMETRY["no_booking_diy_count"]) + 1
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent failed: {str(e)}")


@app.post("/api/feedback")
def record_feedback(req: FeedbackRequest):
    if req.helpful:
        TELEMETRY["feedback_helpful"] = int(TELEMETRY["feedback_helpful"]) + 1
    if req.over_nudge:
        TELEMETRY["feedback_over_nudge"] = int(TELEMETRY["feedback_over_nudge"]) + 1
    return {"status": "recorded"}


@app.get("/api/metrics")
def get_metrics():
    total = max(1, int(TELEMETRY["total_turns"]))
    diy_pct = round((int(TELEMETRY["no_booking_diy_count"]) / total) * 100, 1) if TELEMETRY["total_turns"] else 0.0
    return {
        **TELEMETRY,
        "non_pushy_diy_rate_pct": diy_pct,
    }


frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="static")
