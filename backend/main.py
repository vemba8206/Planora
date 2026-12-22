"""
Planora Backend AI Service
Server-side only — all API keys live here, never exposed to frontend.
Single centralized AI assistant pipeline + timetable extraction endpoint.
"""
import base64
import csv
import io
import json
import logging
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator
from pydantic_settings import BaseSettings

try:
    import anthropic
    ANTHROPIC_AVAILABLE = True
except ImportError:
    ANTHROPIC_AVAILABLE = False

try:
    import openai
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False


class Settings(BaseSettings):
    """All secrets loaded from environment — never hardcoded."""
    anthropic_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    google_api_key: Optional[str] = None
    gemini_api_key: Optional[str] = None
    ai_provider: str = "auto"  # "auto", "gemini", "anthropic", "openai"
    gemini_model: str = "gemini-2.5-flash"

    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: Optional[str] = None

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]

# CORS_ORIGINS env var: comma-separated ("https://planora.vercel.app,https://planora-git-main.vercel.app"),
# a JSON array ('["https://planora.vercel.app"]'), or "*" to allow all origins.
effective_cors_origins: List[str] = DEFAULT_CORS_ORIGINS
if settings.cors_origins:
    raw = settings.cors_origins.strip()
    if raw.startswith("["):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                effective_cors_origins = [str(o).strip() for o in parsed if str(o).strip()]
        except json.JSONDecodeError:
            pass
    elif raw == "*":
        effective_cors_origins = ["*"]
    else:
        effective_cors_origins = [o.strip() for o in raw.split(",") if o.strip()]

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("planora.backend")


# ============================================================
# Pydantic models
# ============================================================
class LLMRequest(BaseModel):
    prompt: str
    system_prompt: Optional[str] = None
    model: str = "auto"
    temperature: float = 0.4
    max_tokens: int = 2500
    response_mime_type: Optional[str] = None


class LLMResponse(BaseModel):
    content: str
    model_used: str
    usage: Optional[Dict[str, int]] = None


class AIProcessRequest(BaseModel):
    message: str
    current_date: str
    current_time: str
    timezone: str = "Asia/Kolkata"
    mode: str = "chat"  # "chat" | "plan_day" | "health_suggestion"
    target_date: Optional[str] = None
    context: Dict[str, Any] = {}
    history: List[Dict[str, str]] = []


class TimetableParseRequest(BaseModel):
    filename: str
    mime_type: str
    data_base64: str


class HealthResponse(BaseModel):
    status: str
    active_provider: Optional[str]
    providers: Dict[str, bool]


# ============================================================
# LLM Provider clients (single runtime configurable provider)
# ============================================================
class LLMClient:
    async def complete(self, request: LLMRequest) -> LLMResponse:
        raise NotImplementedError

    async def complete_multimodal(
        self, prompt: str, mime_type: str, data_bytes: bytes, system_prompt: Optional[str] = None
    ) -> LLMResponse:
        raise NotImplementedError("Multimodal input is not supported by this provider.")


class GeminiRESTClient(LLMClient):
    """Uses Gemini REST API directly via httpx for reliable JSON mode & multimodal PDF/image support."""

    def __init__(self, api_key: str, model_name: str = "gemini-2.5-flash"):
        self.api_key = api_key
        self.model_name = model_name
        self.base_url = "https://generativelanguage.googleapis.com/v1beta"

    async def complete(self, request: LLMRequest) -> LLMResponse:
        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": request.prompt}]}],
            "generationConfig": {
                "temperature": request.temperature,
                "maxOutputTokens": request.max_tokens,
            },
        }
        if request.system_prompt:
            payload["systemInstruction"] = {"parts": [{"text": request.system_prompt}]}
        if request.response_mime_type:
            payload["generationConfig"]["responseMimeType"] = request.response_mime_type

        url = f"{self.base_url}/models/{self.model_name}:generateContent?key={self.api_key}"
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini API error ({resp.status_code}): {resp.text[:300]}")
            data = resp.json()

        candidates = data.get("candidates") or []
        if not candidates:
            raise RuntimeError("Gemini returned no candidates")
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts)
        usage_meta = data.get("usageMetadata") or {}
        return LLMResponse(
            content=text,
            model_used=f"gemini/{self.model_name}",
            usage={
                "input_tokens": usage_meta.get("promptTokenCount", 0),
                "output_tokens": usage_meta.get("candidatesTokenCount", 0),
            } if usage_meta else None,
        )

    async def complete_multimodal(
        self, prompt: str, mime_type: str, data_bytes: bytes, system_prompt: Optional[str] = None
    ) -> LLMResponse:
        b64 = base64.b64encode(data_bytes).decode("ascii")
        payload: Dict[str, Any] = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"inlineData": {"mimeType": mime_type, "data": b64}},
                        {"text": prompt},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 4000,
                "responseMimeType": "application/json",
            },
        }
        if system_prompt:
            payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

        url = f"{self.base_url}/models/{self.model_name}:generateContent?key={self.api_key}"
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini multimodal error ({resp.status_code}): {resp.text[:300]}")
            data = resp.json()

        candidates = data.get("candidates") or []
        if not candidates:
            raise RuntimeError("Gemini returned no candidates for document")
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts)
        return LLMResponse(content=text, model_used=f"gemini/{self.model_name}")


class AnthropicClient(LLMClient):
    def __init__(self, api_key: str):
        if not ANTHROPIC_AVAILABLE:
            raise RuntimeError("anthropic SDK not installed")
        self.client = anthropic.AsyncAnthropic(api_key=api_key)

    async def complete(self, request: LLMRequest) -> LLMResponse:
        kwargs: Dict[str, Any] = {
            "model": "claude-3-5-sonnet-20241022",
            "messages": [{"role": "user", "content": request.prompt}],
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
        }
        if request.system_prompt:
            kwargs["system"] = request.system_prompt

        response = await self.client.messages.create(**kwargs)
        content = "".join(b.text for b in response.content if b.type == "text")
        return LLMResponse(
            content=content,
            model_used="anthropic/claude-3.5-sonnet",
            usage={
                "input_tokens": response.usage.input_tokens,
                "output_tokens": response.usage.output_tokens,
            } if response.usage else None,
        )

    async def complete_multimodal(
        self, prompt: str, mime_type: str, data_bytes: bytes, system_prompt: Optional[str] = None
    ) -> LLMResponse:
        if not mime_type.startswith("image/"):
            raise RuntimeError("Anthropic timetable extraction supports image uploads; use Gemini for PDFs.")
        b64 = base64.b64encode(data_bytes).decode("ascii")
        kwargs: Dict[str, Any] = {
            "model": "claude-3-5-sonnet-20241022",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "image", "source": {"type": "base64", "media_type": mime_type, "data": b64}},
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
            "max_tokens": 3000,
            "temperature": 0.1,
        }
        if system_prompt:
            kwargs["system"] = system_prompt
        response = await self.client.messages.create(**kwargs)
        content = "".join(b.text for b in response.content if b.type == "text")
        return LLMResponse(content=content, model_used="anthropic/claude-3.5-sonnet")


class OpenAIClient(LLMClient):
    def __init__(self, api_key: str):
        if not OPENAI_AVAILABLE:
            raise RuntimeError("openai SDK not installed")
        self.client = openai.AsyncOpenAI(api_key=api_key)

    async def complete(self, request: LLMRequest) -> LLMResponse:
        messages = []
        if request.system_prompt:
            messages.append({"role": "system", "content": request.system_prompt})
        messages.append({"role": "user", "content": request.prompt})

        kwargs: Dict[str, Any] = {
            "model": "gpt-4o-mini",
            "messages": messages,
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
        }
        if request.response_mime_type == "application/json":
            kwargs["response_format"] = {"type": "json_object"}

        response = await self.client.chat.completions.create(**kwargs)
        choice = response.choices[0]
        return LLMResponse(
            content=choice.message.content or "",
            model_used="openai/gpt-4o-mini",
            usage={
                "input_tokens": response.usage.prompt_tokens,
                "output_tokens": response.usage.completion_tokens,
            } if response.usage else None,
        )

    async def complete_multimodal(
        self, prompt: str, mime_type: str, data_bytes: bytes, system_prompt: Optional[str] = None
    ) -> LLMResponse:
        if not mime_type.startswith("image/"):
            raise RuntimeError("OpenAI timetable extraction supports image uploads; use Gemini for PDFs.")
        b64 = base64.b64encode(data_bytes).decode("ascii")
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
                {"type": "text", "text": prompt},
            ],
        })
        response = await self.client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            max_tokens=3000,
            temperature=0.1,
            response_format={"type": "json_object"},
        )
        return LLMResponse(
            content=response.choices[0].message.content or "",
            model_used="openai/gpt-4o-mini",
        )


# ============================================================
# App lifespan & provider selection
# ============================================================
clients: Dict[str, LLMClient] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    global clients
    gemini_key = settings.gemini_api_key or settings.google_api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    anthropic_key = settings.anthropic_api_key or os.environ.get("ANTHROPIC_API_KEY")
    openai_key = settings.openai_api_key or os.environ.get("OPENAI_API_KEY")

    if gemini_key:
        try:
            clients["gemini"] = GeminiRESTClient(gemini_key, settings.gemini_model)
            logger.info(f"Gemini client initialized ({settings.gemini_model})")
        except Exception as e:
            logger.warning(f"Gemini init failed: {e}")

    if anthropic_key:
        try:
            clients["anthropic"] = AnthropicClient(anthropic_key)
            logger.info("Anthropic client initialized")
        except Exception as e:
            logger.warning(f"Anthropic init failed: {e}")

    if openai_key:
        try:
            clients["openai"] = OpenAIClient(openai_key)
            logger.info("OpenAI client initialized")
        except Exception as e:
            logger.warning(f"OpenAI init failed: {e}")

    logger.info(f"Available providers: {list(clients.keys())}")
    yield
    clients.clear()


app = FastAPI(
    title="Planora Central AI Backend",
    description="Single centralized AI pipeline & timetable extraction for Planora",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=effective_cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def select_client(preferred: str = "auto") -> LLMClient:
    pref = preferred if preferred != "auto" else settings.ai_provider
    if pref != "auto" and pref in clients:
        return clients[pref]
    for provider in ["gemini", "anthropic", "openai"]:
        if provider in clients:
            return clients[provider]
    raise HTTPException(
        status_code=503,
        detail="No LLM provider configured. Set GEMINI_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in backend environment.",
    )


def get_active_provider_name() -> Optional[str]:
    pref = settings.ai_provider
    if pref != "auto" and pref in clients:
        return pref
    for provider in ["gemini", "anthropic", "openai"]:
        if provider in clients:
            return provider
    return None


def extract_json_payload(raw_text: str) -> Dict[str, Any]:
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", text)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    raise ValueError("Model response did not contain valid JSON.")


# ============================================================
# Routes
# ============================================================
@app.get("/health", response_model=HealthResponse)
async def health():
    return HealthResponse(
        status="ok",
        active_provider=get_active_provider_name(),
        providers={
            "gemini": "gemini" in clients,
            "anthropic": "anthropic" in clients,
            "openai": "openai" in clients,
        },
    )


@app.post("/api/llm/complete", response_model=LLMResponse)
async def llm_complete(request: LLMRequest):
    client = select_client(request.model)
    try:
        return await client.complete(request)
    except Exception as e:
        logger.error(f"LLM completion error: {e}")
        raise HTTPException(status_code=500, detail=f"LLM error: {str(e)}")


CENTRAL_AI_SYSTEM_PROMPT = """
You are Planora's single centralized personal assistant.
You receive the user's natural-language message (text or voice transcript), current local date/time/timezone, and their current saved state (college timetable, existing tasks/commitments, pending tasks, study subjects, projects, recent health logs, preferences/memory).

Return ONLY a valid JSON object matching this exact schema:
{
  "reply": "Concise confirmation or answer in plain text. No motivational fluff. Do not report actions as done if you only proposed a plan.",
  "actions": [
    {
      "type": "create_task | update_task | delete_task | complete_task | reschedule_task | create_meal | delete_meal | create_walking | delete_walking | create_workout | delete_workout | upsert_subject | upsert_project | save_preference | delete_preference",
      "id": "optional existing record id when updating/deleting/completing",
      "data": { }
    }
  ],
  "proposedPlan": {
    "date": "YYYY-MM-DD",
    "summary": "Short summary of proposed schedule",
    "blocks": [
      {
        "title": "Activity title",
        "category": "planner | dsa | academic | project | workout",
        "date": "YYYY-MM-DD",
        "startTime": "HH:MM",
        "endTime": "HH:MM",
        "durationMinutes": 60,
        "isFixed": false,
        "description": "optional note"
      }
    ],
    "conflicts": ["Concise conflict description if something cannot fit"]
  },
  "healthSuggestion": {
    "title": "Suggestion title",
    "kind": "workout | meal | activity",
    "summary": "Practical suggestion based on user's actual logs/goals/time",
    "items": [
      {
        "label": "Specific meal or exercise option",
        "details": "Portion, macros estimate, or sets/reps/duration",
        "calories": 0,
        "protein": 0,
        "carbs": 0,
        "fat": 0,
        "durationMinutes": 0
      }
    ]
  },
  "clarifications": ["Optional concise clarifying question if truly needed"]
}

CRITICAL RULES:
1. Omit "proposedPlan" (set null) unless the user asks to plan/schedule a day or asks to fit multiple activities into a day (or mode is "plan_day").
2. Omit "healthSuggestion" (set null) UNLESS the user EXPLICITLY asks for a food/nutrition/workout/activity suggestion (e.g. "What workout can I do today?", "What can I eat to increase protein?", "How can I improve my activity?"). NEVER auto-log a suggestion into actions!
3. MULTI-PURPOSE LOGGING: If one message describes multiple completed or future items (e.g. DSA + Academic + Project + Food + Walking + Workout + Tomorrow's meeting), emit separate validated actions for EACH one!
4. RECORD FIELDS:
   - create_task (category: "planner" | "dsa" | "academic" | "project"):
     data: {
       "category": "...", "title": "...", "date": "YYYY-MM-DD",
       "startTime": "HH:MM or empty", "endTime": "HH:MM or empty",
       "durationMinutes": number or 0,
       "status": "completed" (if user already did it) or "pending" (if future/todo),
       "priority": "low|medium|high", "isFixed": boolean, "isLocked": boolean,
       "description": "notes",
       // For dsa:
       "problemsCount": number (use exact count stated; do NOT invent problem names if only count was given!),
       "problemNames": ["only if user named them"],
       "topics": ["only if user named them"],
       "difficulty": "Easy|Medium|Hard" (only if stated),
       // For academic:
       "subject": "subject name", "topic": "topic studied",
       // For project:
       "projectName": "project name", "milestone": "completed work/milestone"
     }
   - create_meal:
     data: {
       "date": "YYYY-MM-DD", "mealType": "breakfast|lunch|dinner|snack",
       "foodItems": "exact food description", "quantity": "portion if stated",
       "calories": estimated integer kcal (0 if completely unknown & ask clarification),
       "protein": estimated grams, "carbs": estimated grams, "fat": estimated grams,
       "isEstimated": true
     }
     Use realistic standard nutrition estimates (e.g. 1 idli ~60 kcal 2g P, 1 boiled egg ~72 kcal 6g P) and clearly note in reply that nutrition values are estimates. If quantity is ambiguous (e.g. "ate chicken rice" with no portion), provide a reasonable standard serving estimate labeled estimated OR ask a concise clarification.
   - create_walking:
     data: {
       "date": "YYYY-MM-DD",
       "steps": integer ONLY if user gave steps (otherwise omit/null - DO NOT fabricate!),
       "distanceKm": number ONLY if user gave distance (otherwise omit/null - DO NOT fabricate!),
       "durationMinutes": integer ONLY if user gave duration (otherwise omit/null),
       "estimatedCalories": integer only if enough info exists, else omit/null
     }
   - create_workout:
     data: {
       "date": "YYYY-MM-DD", "name": "e.g. Chest & Triceps", "category": "Strength|Cardio|Mobility|Mixed",
       "exercises": [{"name": "Bench press", "sets": 3, "reps": 10, "weight": 60, "unit": "kg"}],
       "durationMinutes": integer or null, "cardio": "e.g. 20 min treadmill",
       "estimatedCalories": integer estimate or null, "notes": "..."
     }
   - update_task / complete_task / reschedule_task / delete_task:
     Match the existing task's exact "id" from context.tasks! Never invent IDs.
   - save_preference:
     data: { "key": "short_snake_case_key", "value": "concise preference text" } when user states a lasting preference or recurring routine (e.g. "I don't take meetings after 7 PM", "Gym takes 1 hour").
5. SCHEDULING AROUND COLLEGE TIMETABLE (proposedPlan):
   - Treat all timetable classes on that weekday (unless marked cancelled/holiday) and any fixed/locked tasks as IMMOVABLE.
   - Do NOT create overlapping blocks!
   - Leave realistic transition/travel/meal/rest buffers (e.g. 15-30m after college or before gym, lunch/dinner windows if uncovered).
   - If requested flexible tasks cannot fit around fixed commitments, do NOT drop fixed commitments! Keep fixed commitments, place what fits, list conflicts in proposedPlan.conflicts, and concisely ask which flexible activity should move.
6. NEVER invent DSA practice problem recommendations, study topic recommendations, or unsolicited workout/diet plans.
""".strip()


@app.post("/api/ai/process")
async def ai_process(req: AIProcessRequest):
    client = select_client("auto")

    prompt_parts = [
        f"CURRENT DATE: {req.current_date}",
        f"CURRENT TIME: {req.current_time}",
        f"TIMEZONE: {req.timezone}",
        f"MODE: {req.mode}",
    ]
    if req.target_date:
        prompt_parts.append(f"TARGET PLANNING DATE: {req.target_date}")

    prompt_parts.append(f"USER CONTEXT:\n{json.dumps(req.context, ensure_ascii=False)}")
    if req.history:
        prompt_parts.append(f"RECENT CONVERSATION:\n{json.dumps(req.history[-6:], ensure_ascii=False)}")
    prompt_parts.append(f"USER INPUT:\n{req.message}")

    llm_req = LLMRequest(
        prompt="\n\n".join(prompt_parts),
        system_prompt=CENTRAL_AI_SYSTEM_PROMPT,
        temperature=0.25,
        max_tokens=3000,
        response_mime_type="application/json",
    )

    try:
        resp = await client.complete(llm_req)
        parsed = extract_json_payload(resp.content)
        return {
            "reply": parsed.get("reply") or "Processed.",
            "actions": parsed.get("actions") or [],
            "proposedPlan": parsed.get("proposedPlan"),
            "healthSuggestion": parsed.get("healthSuggestion"),
            "clarifications": parsed.get("clarifications") or [],
            "model_used": resp.model_used,
        }
    except Exception as e:
        logger.error(f"AI process error: {e}")
        raise HTTPException(status_code=500, detail=f"AI processing failed: {str(e)}")


def parse_xlsx_rows(data_bytes: bytes) -> List[List[str]]:
    """Lightweight stdlib XLSX reader (sharedStrings + first worksheet) with zero external deps."""
    rows: List[List[str]] = []
    with zipfile.ZipFile(io.BytesIO(data_bytes)) as zf:
        shared_strings: List[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}si"):
                texts = [t.text or "" for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")]
                shared_strings.append("".join(texts))

        sheet_files = sorted(
            n for n in zf.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)
        )
        if not sheet_files:
            return rows

        sheet_root = ET.fromstring(zf.read(sheet_files[0]))
        ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
        for row_el in sheet_root.iter(f"{ns}row"):
            row_vals: List[str] = []
            for c_el in row_el.findall(f"{ns}c"):
                c_type = c_el.attrib.get("t", "")
                v_el = c_el.find(f"{ns}v")
                is_el = c_el.find(f"{ns}is")
                val = ""
                if v_el is not None and v_el.text is not None:
                    if c_type == "s":
                        idx = int(v_el.text)
                        val = shared_strings[idx] if idx < len(shared_strings) else ""
                    else:
                        val = v_el.text
                elif is_el is not None:
                    val = "".join(t.text or "" for t in is_el.iter(f"{ns}t"))
                row_vals.append(val.strip())
            if any(row_vals):
                rows.append(row_vals)
    return rows


TIMETABLE_EXTRACT_PROMPT = """
Extract every recurring college class / lecture / lab / tutorial from this timetable.
Return ONLY valid JSON:
{
  "slots": [
    {
      "className": "Operating Systems",
      "code": "CS-301",
      "dayOfWeek": 1,
      "startTime": "09:00",
      "endTime": "10:30",
      "location": "LHC-204",
      "instructor": ""
    }
  ],
  "notes": "optional note if anything was unclear"
}
Rules:
- dayOfWeek MUST be integer 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.
- startTime and endTime MUST be 24-hour HH:MM format (e.g. "09:00", "14:30").
- If a class spans multiple days (e.g. Mon/Wed/Fri), emit one slot object per day.
- Do NOT invent classes that are not in the source.
""".strip()


@app.post("/api/timetable/parse")
async def parse_timetable(req: TimetableParseRequest):
    try:
        raw_bytes = base64.b64decode(req.data_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 file payload.")

    lower_name = req.filename.lower()
    mime = (req.mime_type or "").lower()

    # Spreadsheet / CSV path: convert rows to readable text, then parse deterministically or via AI
    if lower_name.endswith(".csv") or "csv" in mime:
        text = raw_bytes.decode("utf-8", errors="replace")
        reader = list(csv.reader(io.StringIO(text)))
        table_text = "\n".join([" | ".join(r) for r in reader[:120]])
        client = select_client("auto")
        resp = await client.complete(
            LLMRequest(
                prompt=f"CSV timetable ({req.filename}):\n{table_text}",
                system_prompt=TIMETABLE_EXTRACT_PROMPT,
                temperature=0.1,
                max_tokens=3000,
                response_mime_type="application/json",
            )
        )
        parsed = extract_json_payload(resp.content)
        return {"slots": parsed.get("slots") or [], "notes": parsed.get("notes", ""), "model_used": resp.model_used}

    if lower_name.endswith(".xlsx") or "spreadsheet" in mime or "excel" in mime:
        rows = parse_xlsx_rows(raw_bytes)
        if not rows:
            raise HTTPException(status_code=400, detail="Spreadsheet appears empty or unreadable.")
        table_text = "\n".join([" | ".join(r) for r in rows[:120]])
        client = select_client("auto")
        resp = await client.complete(
            LLMRequest(
                prompt=f"Excel timetable ({req.filename}):\n{table_text}",
                system_prompt=TIMETABLE_EXTRACT_PROMPT,
                temperature=0.1,
                max_tokens=3000,
                response_mime_type="application/json",
            )
        )
        parsed = extract_json_payload(resp.content)
        return {"slots": parsed.get("slots") or [], "notes": parsed.get("notes", ""), "model_used": resp.model_used}

    # Image or PDF path
    if mime.startswith("image/") or mime == "application/pdf" or lower_name.endswith(".pdf"):
        effective_mime = "application/pdf" if lower_name.endswith(".pdf") else mime
        client = select_client("auto")
        try:
            resp = await client.complete_multimodal(
                prompt=f"Extract the college timetable from {req.filename}.",
                mime_type=effective_mime,
                data_bytes=raw_bytes,
                system_prompt=TIMETABLE_EXTRACT_PROMPT,
            )
            parsed = extract_json_payload(resp.content)
            return {"slots": parsed.get("slots") or [], "notes": parsed.get("notes", ""), "model_used": resp.model_used}
        except Exception as e:
            logger.error(f"Multimodal timetable parse error: {e}")
            raise HTTPException(status_code=500, detail=f"Timetable extraction failed: {str(e)}")

    raise HTTPException(
        status_code=400,
        detail="Unsupported file format. Please upload an image (.png, .jpg, .webp), PDF (.pdf), or spreadsheet (.csv, .xlsx).",
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=settings.host, port=settings.port)
