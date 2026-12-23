from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field


class BackupRecommendationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    roster_id: int
    work_date: date
    brand_process_id: int
    employee_id: int
    source_brand_process_id: int
    allocation_percent: int
    status: str
    reason: str
    decision_note: str | None
    created_at: datetime
    decided_at: datetime | None


class BackupDecision(BaseModel):
    note: str | None = Field(default=None, max_length=500)
