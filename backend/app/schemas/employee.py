
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class EmployeeCreate(BaseModel):
    employee_code: str = Field(
        min_length=2,
        max_length=30,
    )

    full_name: str = Field(
        min_length=2,
        max_length=150,
    )

    email: str | None = None

    designation: str | None = None

    pod_id: int | None = None


class EmployeeUpdate(BaseModel):
    employee_code: str | None = Field(
        default=None,
        min_length=2,
        max_length=30,
    )

    full_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=150,
    )

    email: str | None = None

    designation: str | None = None

    pod_id: int | None = None

    is_active: bool | None = None


class EmployeeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    employee_code: str
    full_name: str
    email: str | None
    designation: str | None
    pod_id: int | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
