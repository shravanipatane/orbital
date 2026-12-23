from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class BrandCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    code: str = Field(min_length=2, max_length=30)
    description: str | None = None


class BrandOut(ORMModel):
    id: int
    name: str
    code: str
    description: str | None
    is_active: bool
    created_at: datetime


class ProcessCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    code: str = Field(min_length=2, max_length=30)
    description: str | None = None


class ProcessOut(ORMModel):
    id: int
    name: str
    code: str
    description: str | None
    is_active: bool


class PodLeadCreate(BaseModel):
    pod_id: int
    employee_id: int
    assigned_from: date | None = None
    assigned_until: date | None = None


class PodLeadOut(ORMModel):
    id: int
    pod_id: int
    employee_id: int
    assigned_from: date | None
    assigned_until: date | None


class BrandProcessCreate(BaseModel):
    brand_id: int
    process_id: int
    is_active: bool = True


class BrandProcessOut(ORMModel):
    id: int
    brand_id: int
    process_id: int
    is_active: bool


class AllocationCreate(BaseModel):
    employee_id: int
    brand_process_id: int
    allocation_percent: int = Field(default=100, ge=1, le=100)
    valid_from: date | None = None
    valid_until: date | None = None
    is_active: bool = True


class AllocationOut(ORMModel):
    id: int
    employee_id: int
    brand_process_id: int
    allocation_percent: int
    valid_from: date | None
    valid_until: date | None
    is_active: bool


class OperatingRuleCreate(BaseModel):
    brand_process_id: int
    calendar_type: str = Field(default="WEEKDAYS_ONLY", pattern="^(ALL_DAYS|EXCEPT_HOLIDAYS|WEEKDAYS_ONLY|CUSTOM)$")
    works_sundays: bool = False
    works_public_holidays: bool = False
    weekly_off_days: str = Field(default="", pattern=r"^([1-7](,[1-7])*)?$")
    effective_from: date | None = None
    effective_until: date | None = None


class OperatingRuleOut(ORMModel):
    id: int
    brand_process_id: int
    calendar_type: str
    works_sundays: bool
    works_public_holidays: bool
    weekly_off_days: str
    effective_from: date | None
    effective_until: date | None


class StaffingCreate(BaseModel):
    brand_process_id: int
    day_of_week: int = Field(default=0, ge=0, le=7)
    minimum_staff: int = Field(default=1, ge=0)
    effective_from: date | None = None
    effective_until: date | None = None


class StaffingOut(ORMModel):
    id: int
    brand_process_id: int
    day_of_week: int
    minimum_staff: int
    effective_from: date | None
    effective_until: date | None


class WeeklyOffCreate(BaseModel):
    employee_id: int
    day_of_week: int = Field(ge=1, le=7)
    effective_from: date | None = None
    effective_until: date | None = None


class WeeklyOffOut(ORMModel):
    id: int
    employee_id: int
    day_of_week: int
    effective_from: date | None
    effective_until: date | None


class LeaveCreate(BaseModel):
    employee_id: int
    start_date: date
    end_date: date
    leave_type: str = "CASUAL"
    reason: str | None = None


class LeaveStatusUpdate(BaseModel):
    status: str = Field(pattern="^(PENDING|APPROVED|REJECTED|CANCELLED)$")


class LeaveOut(ORMModel):
    id: int
    employee_id: int
    start_date: date
    end_date: date
    leave_type: str
    status: str
    reason: str | None


class HolidayCreate(BaseModel):
    holiday_date: date
    name: str = Field(min_length=2, max_length=150)
    region: str = "DEFAULT"
    is_optional: bool = False


class HolidayOut(ORMModel):
    id: int
    holiday_date: date
    name: str
    region: str
    is_optional: bool


class CompOffCreate(BaseModel):
    employee_id: int
    earned_on: date
    expires_on: date | None = None
    notes: str | None = None


class CompOffApprove(BaseModel):
    used_on: date


class CompOffOut(ORMModel):
    id: int
    employee_id: int
    earned_on: date
    expires_on: date | None
    used_on: date | None
    status: str
    notes: str | None


class AllocationUpdate(BaseModel):
    allocation_percent: int | None = Field(default=None, ge=1, le=100)
    valid_from: date | None = None
    valid_until: date | None = None
    is_active: bool | None = None
