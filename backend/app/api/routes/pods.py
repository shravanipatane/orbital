
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.pod import Pod
from app.schemas.pod import PodCreate, PodResponse


router = APIRouter(
    prefix="/pods",
    tags=["Pods"],
)


@router.post(
    "/",
    response_model=PodResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_pod(
    payload: PodCreate,
    db: Session = Depends(get_db),
):
    pod = Pod(**payload.model_dump())

    db.add(pod)

    try:
        db.commit()
        db.refresh(pod)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pod with this name already exists.",
        )

    return pod


@router.get(
    "/",
    response_model=list[PodResponse],
)
def get_pods(db: Session = Depends(get_db)):
    query = select(Pod).order_by(Pod.id)

    return db.scalars(query).all()


@router.get(
    "/{pod_id}",
    response_model=PodResponse,
)
def get_pod(
    pod_id: int,
    db: Session = Depends(get_db),
):
    pod = db.get(Pod, pod_id)

    if pod is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pod not found.",
        )

    return pod
