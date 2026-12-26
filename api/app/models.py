"""Request bodies and the structured types shared by the agents."""
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, SecretStr, field_validator

Password = Field(min_length=8, max_length=128)
Code = Field(pattern=r"^\d{6}$")


class EmailIn(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def lower(cls, v: str) -> str:
        return v.lower()


class RegisterIn(EmailIn):
    password: SecretStr = Password
    display_name: str = Field(min_length=1, max_length=50)


class VerifyIn(EmailIn):
    otp: str = Code
    password: SecretStr = Password


class LoginIn(EmailIn):
    password: SecretStr = Field(min_length=1, max_length=128)


class ResetIn(EmailIn):
    otp: str = Code
    new_password: SecretStr = Password


class ApiKeyIn(BaseModel):
    api_key: SecretStr = Field(min_length=20, max_length=200)


class Profile(BaseModel):
    native_language: str = Field("Hindi", min_length=2, max_length=40)
    target_language: str = Field("English", min_length=2, max_length=40)
    roast_level: int = Field(2, ge=1, le=3)
    level: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    goals: str = Field("", max_length=500)
    common_habits: str = Field("", max_length=500)


class TtsIn(BaseModel):
    session_id: str
    turn_id: str


FlagType = Literal["grammar", "textbook_phrasing", "filler_word", "tone"]


class Flag(BaseModel):
    """One issue spotted by the Flag Detector."""
    type: FlagType
    severity: Literal["red", "yellow"]
    exact_quote: str
    why_it_sounds_wrong: str
    natural_fix: str
    pattern: str  # short reusable rule, e.g. "missing article before singular noun"
