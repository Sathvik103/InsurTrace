from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from config import get_settings
from dependencies import get_current_profile
from services import claim_assistant
from services.rate_limit import limiter

router = APIRouter(prefix="/assistant", tags=["Assistant"])


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=3000)


class Situation(BaseModel):
    """Figures only. Names, registration and policy numbers are rejected, so they can't reach the model."""

    model_config = ConfigDict(extra="forbid")

    bill: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    metal: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    plastic: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    glass: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    labour: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    age: Optional[float] = Field(default=None, ge=0, le=100)
    idv: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    deductible: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    ncb: Optional[int] = Field(default=None, ge=0, le=50)
    zeroDep: Optional[bool] = None
    premium: Optional[float] = Field(default=None, ge=0, le=100_000_000)
    ncbProtected: Optional[bool] = None


class ChatRequest(BaseModel):
    turns: List[Turn] = Field(min_length=1, max_length=20)
    situation: Optional[Situation] = None

    @field_validator("turns")
    @classmethod
    def _starts_and_ends_with_user(cls, turns: List[Turn]) -> List[Turn]:
        if turns[0].role != "user" or turns[-1].role != "user":
            raise ValueError("The conversation must start and end with a user turn.")
        return turns


@router.get("/status")
async def assistant_status():
    return {"model_enabled": claim_assistant.enabled()}


@router.post("/chat")
@limiter.limit(get_settings().rate_limit_assistant)
async def chat(request: Request, body: ChatRequest, profile: dict = Depends(get_current_profile)):
    """Signed-in users only, because each answer is billed. Nothing is stored."""
    if not claim_assistant.enabled():
        raise HTTPException(status_code=503, detail="The AI assistant is not switched on for this deployment.")
    try:
        return await claim_assistant.reply(
            [t.model_dump() for t in body.turns],
            body.situation.model_dump(exclude_none=True) if body.situation else None,
        )
    except claim_assistant.AssistantUnavailable:
        raise HTTPException(status_code=503, detail="The AI assistant could not answer just now.")
