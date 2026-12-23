from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field
class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)
class GenerateRosterRequest(BaseModel):
    year: int = Field(ge=2020, le=2100)
    month: int = Field(ge=1, le=12)
    replace_existing: bool = False
class RosterOut(ORMModel):
    id: int; year: int; month: int; version: int; status: str; created_at: datetime; generated_at: datetime | None
class AssignmentOut(ORMModel):
    id: int; roster_id: int; work_date: date; brand_process_id: int; employee_id: int; allocation_percent: int; source: str
class AssignmentCreate(BaseModel):
    work_date: date; brand_process_id: int; employee_id: int
class ConflictOut(ORMModel):
    id: int; roster_id: int; work_date: date; brand_process_id: int | None; employee_id: int | None; conflict_type: str; severity: str; message: str; resolved: bool
