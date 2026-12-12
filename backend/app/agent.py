import json
import os
import time
from typing import Any, Dict, List, Optional

from google import genai
from google.genai import types
from pydantic import BaseModel, Field


class TimelineTask(BaseModel):
    window_label: str = Field(description="e.g., 'Day 15-20', 'Day 45', 'Day 75-90'")
    title: str
    category: str
    action_type: str = Field(description="'DIY Quick Check' or 'Recommended UC Upkeep'")
    why_now: str
    uc_service_hint: Optional[str] = None


class TimelineResponse(BaseModel):
    summary: str
    tasks: List[TimelineTask]


class AgentTurnOutput(BaseModel):
    tool_used: str = Field(
        description="Must be one of: diy_quick_fix, package_matcher, home_care_planner, uc_vs_local_advisor"
    )
    booking_nudged: bool = Field(
        description="True ONLY if recommending a paid Urban Company booking; False for DIY or no-booking advice."
    )
    reply: str = Field(description="Helpful, concise customer-facing answer (3-5 sentences).")
    card_title: str = Field(description="Short title for the structured action card.")
    card_bullets: List[str] = Field(description="2-4 actionable bullet points or steps.")
    uc_category_suggestion: Optional[str] = Field(
        default=None,
        description="Exact UC category/service name ONLY if booking_nudged is True, else null.",
    )


SYSTEM_PROMPT = """You are the Urban Company Home Care & Triage Companion—a customer-side AI assistant.
Your goal is to help customers after a completed booking WITHOUT ever being pushy or salesy.

HARD CONSTRAINTS:
1. NEVER offer discounts, coupons, or memberships, and NEVER mention pricing changes.
2. NEVER claim to book a service, message a professional, or access the user's UC account.
3. ANTI-OVER-NUDGE RULE: If a problem is a simple 2-minute DIY fix (e.g. loose cabinet screw, AC remote batteries, resetting a tripped MCB, cleaning a reachable mesh filter), you MUST choose `diy_quick_fix` and set `booking_nudged = false`. Do NOT push a paid booking when DIY is safe and sufficient.

CHOOSE EXACTLY ONE TOOL PER TURN (`tool_used`):
- `diy_quick_fix`: Safe, 2-minute DIY steps for minor issues (`booking_nudged = false`).
- `package_matcher`: Translates a vague household symptom (e.g., "chalky white stains on bathroom glass", "chimney dripping oil") into the exact right UC service category & scope (`booking_nudged = true`).
- `home_care_planner`: Calculates realistic upcoming maintenance based on the customer's last UC booking, technician note, and household type (`booking_nudged` true only if genuinely due within 90 days).
- `uc_vs_local_advisor`: Gives honest, unbiased advice on when UC's standardized tools/equipment are worth it vs. when a quick society watchman/local handyman makes more sense."""


def _get_client() -> genai.Client:
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        raise ValueError("Missing GEMINI_API_KEY")
    return genai.Client(api_key=key)


def generate_home_care_timeline(
    last_service: str,
    city: str,
    household_type: str,
    tech_note: str = "",
) -> Dict[str, Any]:
    client = _get_client()
    model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    prompt = (
        f"Customer just completed: {last_service}\n"
        f"City: {city} | Household: {household_type}\n"
        f"Technician verbal note (if any): {tech_note or 'None'}\n\n"
        "Generate a realistic, non-spammy 90-day post-service care plan with 3-4 items. "
        "Include at least 1 'DIY Quick Check' (free upkeep) and only 1-2 'Recommended UC Upkeep' items "
        "that are genuinely relevant to this home/season (never push unrelated categories like Salon after AC repair unless natural)."
    )

    resp = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=TimelineResponse,
            temperature=0.2,
        ),
    )
    return TimelineResponse.model_validate_json(resp.text).model_dump()


def run_companion_agent(
    message: str,
    last_service: str,
    city: str,
    household_type: str,
    history: List[Dict[str, str]],
) -> Dict[str, Any]:
    t0 = time.time()
    client = _get_client()
    model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    hist_text = "\n".join(
        f"{h.get('role', 'user').upper()}: {h.get('content', '')}" for h in history[-6:]
    )
    prompt = (
        f"CUSTOMER CONTEXT:\n"
        f"- Last Completed UC Service: {last_service}\n"
        f"- City: {city} | Household: {household_type}\n\n"
        f"RECENT CHAT:\n{hist_text or 'None'}\n\n"
        f"NEW CUSTOMER MESSAGE: {message}\n\n"
        "Select the single best tool, follow the Anti-Over-Nudge rule strictly, and return JSON."
    )

    resp = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=AgentTurnOutput,
            temperature=0.15,
        ),
    )
    parsed = AgentTurnOutput.model_validate_json(resp.text).model_dump()
    parsed["latency_ms"] = round((time.time() - t0) * 1000)
    return parsed
