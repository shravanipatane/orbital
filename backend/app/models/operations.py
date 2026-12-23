from datetime import date, datetime
from sqlalchemy import (
    Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String,
    UniqueConstraint, func
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Brand(Base):
    __tablename__ = "brands"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Process(Base):
    __tablename__ = "processes"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class PodLead(Base):
    __tablename__ = "pod_leads"
    __table_args__ = (UniqueConstraint("pod_id", name="uq_pod_lead_pod"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    pod_id: Mapped[int] = mapped_column(ForeignKey("pods.id", ondelete="CASCADE"), nullable=False)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False)
    assigned_from: Mapped[date | None] = mapped_column(Date)
    assigned_until: Mapped[date | None] = mapped_column(Date)


class BrandProcess(Base):
    __tablename__ = "brand_processes"
    __table_args__ = (UniqueConstraint("brand_id", "process_id", name="uq_brand_process"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey("brands.id", ondelete="CASCADE"), nullable=False, index=True)
    process_id: Mapped[int] = mapped_column(ForeignKey("processes.id", ondelete="RESTRICT"), nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class EmployeeAllocation(Base):
    __tablename__ = "employee_allocations"
    __table_args__ = (
        UniqueConstraint("employee_id", "brand_process_id", name="uq_employee_brand_process"),
        CheckConstraint("allocation_percent >= 1 AND allocation_percent <= 100", name="ck_allocation_percent"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False, index=True)
    brand_process_id: Mapped[int] = mapped_column(ForeignKey("brand_processes.id", ondelete="CASCADE"), nullable=False, index=True)
    allocation_percent: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class OperatingRule(Base):
    __tablename__ = "operating_rules"
    __table_args__ = (
        UniqueConstraint("brand_process_id", name="uq_operating_rule_brand_process"),
        CheckConstraint("calendar_type IN ('ALL_DAYS','EXCEPT_HOLIDAYS','WEEKDAYS_ONLY','CUSTOM')", name="ck_calendar_type"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    brand_process_id: Mapped[int] = mapped_column(ForeignKey("brand_processes.id", ondelete="CASCADE"), nullable=False, index=True)
    calendar_type: Mapped[str] = mapped_column(String(30), default="WEEKDAYS_ONLY", nullable=False)
    works_sundays: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    works_public_holidays: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    weekly_off_days: Mapped[str] = mapped_column(String(30), default="6", nullable=False)  # comma-separated ISO weekdays, Mon=1
    effective_from: Mapped[date | None] = mapped_column(Date)
    effective_until: Mapped[date | None] = mapped_column(Date)


class StaffingRequirement(Base):
    __tablename__ = "staffing_requirements"
    __table_args__ = (
        UniqueConstraint("brand_process_id", "day_of_week", name="uq_staffing_brand_process_day"),
        CheckConstraint("day_of_week BETWEEN 0 AND 7", name="ck_staffing_day"),
        CheckConstraint("minimum_staff >= 0", name="ck_minimum_staff"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    brand_process_id: Mapped[int] = mapped_column(ForeignKey("brand_processes.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # 0 = every day, 1=Mon ... 7=Sun
    minimum_staff: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    effective_from: Mapped[date | None] = mapped_column(Date)
    effective_until: Mapped[date | None] = mapped_column(Date)


class EmployeeWeeklyOff(Base):
    __tablename__ = "employee_weekly_offs"
    __table_args__ = (
        UniqueConstraint("employee_id", "day_of_week", name="uq_employee_weekly_off"),
        CheckConstraint("day_of_week BETWEEN 1 AND 7", name="ck_employee_off_day"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # ISO weekday: Mon=1
    effective_from: Mapped[date | None] = mapped_column(Date)
    effective_until: Mapped[date | None] = mapped_column(Date)


class EmployeeOffPreference(Base):
    """Preferred day off. Soft: the scheduler overrides it only to keep coverage."""
    __tablename__ = "employee_off_preferences"
    __table_args__ = (
        UniqueConstraint("employee_id", "day_of_week", name="uq_employee_off_preference"),
        CheckConstraint("day_of_week BETWEEN 1 AND 7", name="ck_preference_day"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    effective_from: Mapped[date | None] = mapped_column(Date)
    effective_until: Mapped[date | None] = mapped_column(Date)


class LeaveRequest(Base):
    __tablename__ = "leave_requests"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="ck_leave_date_order"),
        CheckConstraint("status IN ('PENDING','APPROVED','REJECTED','CANCELLED')", name="ck_leave_status"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False, index=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    end_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    leave_type: Mapped[str] = mapped_column(String(40), default="CASUAL", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500))


class PublicHoliday(Base):
    __tablename__ = "public_holidays"
    __table_args__ = (UniqueConstraint("holiday_date", "region", name="uq_holiday_date_region"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    holiday_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    region: Mapped[str] = mapped_column(String(80), default="DEFAULT", nullable=False)
    is_optional: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class CompOff(Base):
    __tablename__ = "comp_offs"
    __table_args__ = (
        CheckConstraint("status IN ('AVAILABLE','USED','EXPIRED')", name="ck_compoff_status"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False, index=True)
    earned_on: Mapped[date] = mapped_column(Date, nullable=False)
    expires_on: Mapped[date | None] = mapped_column(Date)
    used_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="AVAILABLE", nullable=False)
    notes: Mapped[str | None] = mapped_column(String(500))
