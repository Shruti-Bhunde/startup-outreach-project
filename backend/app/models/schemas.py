"""Pydantic schemas matching the live cold_emailing_tool MySQL schema."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


class DbTestResponse(BaseModel):
    status: str
    connected: bool
    database: str
    tables: list[str]
    record_counts: dict[str, int]


class StartupResponse(BaseModel):
    startup_id: str
    startup_name: str
    website: Optional[str] = None
    location: Optional[str] = None
    industry: Optional[str] = None
    description: Optional[str] = None
    hiring_page: Optional[str] = None


class StartupListResponse(BaseModel):
    count: int
    startups: list[StartupResponse]


class StartupIndustriesResponse(BaseModel):
    industries: list[str]


class FounderResponse(BaseModel):
    founder_id: str
    startup_id: str
    founder_name: str
    designation: Optional[str] = None
    linkedin_url: Optional[str] = None
    email: Optional[str] = None
    founder_description: Optional[str] = None
    startup_name: str
    industry: Optional[str] = None
    description: Optional[str] = None
    website: Optional[str] = None
    location: Optional[str] = None
    hiring_page: Optional[str] = None


class FounderListResponse(BaseModel):
    count: int
    founders: list[FounderResponse]


class ProfileResponse(BaseModel):
    profile_id: int
    candidate_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    resume_file_path: str
    skills: list[str] = Field(default_factory=list)
    education: list[str] = Field(default_factory=list)
    experience: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ProfileUploadResponse(ProfileResponse):
    original_filename: str
    needs_review: bool = True
    extraction_warnings: list[str] = Field(default_factory=list)


class ProfileListResponse(BaseModel):
    count: int
    profiles: list[ProfileResponse]


class ProfileUpdateRequest(BaseModel):
    candidate_name: Optional[str] = Field(default=None, max_length=255)
    email: Optional[str] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    skills: Optional[list[str]] = None
    education: Optional[list[str]] = None
    experience: Optional[list[str]] = None
    projects: Optional[list[str]] = None


class ProfileDeleteResponse(BaseModel):
    deleted: bool
    profile_id: int
    deleted_outreach_records: int
    file_deleted: bool
    message: str


class CriterionScoresResponse(BaseModel):
    industry_score: Optional[float] = None
    skills_score: Optional[float] = None
    role_score: Optional[float] = None
    projects_experience_score: Optional[float] = None


class RankedFounderResponse(BaseModel):
    rank: int
    founder_id: str
    founder_name: str
    designation: Optional[str] = None
    email: Optional[str] = None
    linkedin_url: Optional[str] = None
    founder_description: Optional[str] = None
    startup_id: str
    startup_name: str
    industry: Optional[str] = None
    criterion_scores: CriterionScoresResponse
    final_score: float
    score_coverage: float
    explanation: str
    missing_info_warnings: list[str] = Field(default_factory=list)


class MatchingRankResponse(BaseModel):
    profile_id: int
    candidate_name: Optional[str] = None
    weights_used: dict[str, float]
    total_founders_evaluated: int
    results: list[RankedFounderResponse]


class EmailGenerateRequest(BaseModel):
    profile_id: int = Field(..., gt=0)
    founder_id: str = Field(..., min_length=1, max_length=20)
    prefer_ollama: bool = False


class EmailUpdateRequest(BaseModel):
    email_subject: Optional[str] = Field(default=None, min_length=1, max_length=255)
    email_body: Optional[str] = Field(default=None, min_length=1)
    status: Optional[str] = Field(default=None, description="Allowed manual updates: Draft or Approved")


class OutreachStatusUpdateRequest(BaseModel):
    status: str = Field(..., description="Target status: Draft or Approved")


class TestSendRequest(BaseModel):
    test_mode: bool = Field(
        default=True,
        description="Must be explicitly true to allow controlled test sending.",
    )


class OutreachRecordResponse(BaseModel):
    outreach_id: int
    profile_id: int
    founder_id: str
    email_subject: str
    email_body: str
    status: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    sent_at: Optional[datetime] = None
    candidate_name: Optional[str] = None
    candidate_email: Optional[str] = None
    founder_name: Optional[str] = None
    founder_designation: Optional[str] = None
    founder_email: Optional[str] = None
    startup_id: Optional[str] = None
    startup_name: Optional[str] = None


class EmailGenerateResponse(OutreachRecordResponse):
    generator_used: str
    founder_email_available: bool
    warnings: list[str] = Field(default_factory=list)


class OutreachListResponse(BaseModel):
    count: int
    records: list[OutreachRecordResponse]


class TestSendResponse(BaseModel):
    outreach_id: int
    sent: bool
    status: str
    test_recipient: str
    sent_at: Optional[datetime] = None
    message: str


class OutreachDeleteResponse(BaseModel):
    deleted: bool
    outreach_id: int
    message: str



