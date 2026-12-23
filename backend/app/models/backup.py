from datetime import date, datetime
from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class BackupRecommendation(Base):
    """Auditable, date-limited cross-process backup recommendation and decision."""
    __tablename__ = "backup_recommendations"
    __table_args__ = (
        UniqueConstraint(
            "roster_id", "work_date", "brand_process_id", "employee_id",
            name="uq_backup_recommendation_roster_date_target_employee",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    roster_id: Mapped[int] = mapped_column(ForeignKey("rosters.id", ondelete="CASCADE"), nullable=False, index=True)
    work_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    brand_process_id: Mapped[int] = mapped_column(ForeignKey("brand_processes.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False, index=True)
    source_brand_process_id: Mapped[int] = mapped_column(ForeignKey("brand_processes.id", ondelete="RESTRICT"), nullable=False)
    allocation_percent: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String(1000), nullable=False)
    decision_note: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
