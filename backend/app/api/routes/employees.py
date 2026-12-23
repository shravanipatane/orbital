
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.employee import Employee
from app.models.pod import Pod
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeUpdate,
    EmployeeResponse,
)


router = APIRouter(
    prefix="/employees",
    tags=["Employees"],
)


@router.post(
    "/",
    response_model=EmployeeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
):
    if payload.pod_id is not None:
        pod = db.get(Pod, payload.pod_id)

        if pod is None:
            raise HTTPException(
                status_code=404,
                detail="Selected pod does not exist.",
            )

    employee = Employee(**payload.model_dump())

    db.add(employee)

    try:
        db.commit()
        db.refresh(employee)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Employee code or email already exists.",
        )

    return employee


@router.get("/", response_model=list[EmployeeResponse])
def get_employees(
    db: Session = Depends(get_db),
    active_only: bool = True,
    pod_id: int | None = None,
    search: str | None = Query(default=None, max_length=100),
):
    query = select(Employee).order_by(Employee.id)

    if active_only:
        query = query.where(Employee.is_active.is_(True))

    if pod_id is not None:
        query = query.where(Employee.pod_id == pod_id)

    if search:
        query = query.where(
            Employee.full_name.ilike(f"%{search}%")
        )

    return db.scalars(query).all()


@router.get("/{employee_id}", response_model=EmployeeResponse)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = db.get(Employee, employee_id)

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found.",
        )

    return employee


@router.patch(
    "/{employee_id}",
    response_model=EmployeeResponse,
)
def update_employee(
    employee_id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
):
    employee = db.get(Employee, employee_id)

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found.",
        )

    updates = payload.model_dump(exclude_unset=True)

    if "employee_code" in updates and updates["employee_code"] is None:
        raise HTTPException(422, "Employee code cannot be null.")

    if "full_name" in updates and updates["full_name"] is None:
        raise HTTPException(422, "Full name cannot be null.")

    if updates.get("pod_id") is not None:
        pod = db.get(Pod, updates["pod_id"])

        if pod is None:
            raise HTTPException(
                status_code=404,
                detail="Selected pod does not exist.",
            )

    for field, value in updates.items():
        setattr(employee, field, value)

    try:
        db.commit()
        db.refresh(employee)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Employee code or email already exists.",
        )

    return employee


@router.delete(
    "/{employee_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def deactivate_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = db.get(Employee, employee_id)

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found.",
        )

    # Preserve historical roster references.
    # We deactivate rather than physically deleting.
    employee.is_active = False

    db.commit()

    return None
