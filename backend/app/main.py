from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.core.config import settings
from app.db.base import Base
from app.db.database import engine
from app import models
from app.api.routes import employees, pods
from app.api.routes.operations import router as operations_router
from app.api.routes.rosters import router as rosters_router
@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()
app=FastAPI(title=settings.app_name,version=settings.app_version,description='ORBITAL - Smart Workforce and Roster Management System',lifespan=lifespan)
from fastapi import Request
from fastapi.responses import JSONResponse
from app.auth import guard, router as auth_router
from starlette.concurrency import run_in_threadpool
from app.scheduler.engine import revalidate_upcoming
@app.middleware('http')
async def recheck_rosters(request: Request, call_next):
    """After a successful data change, upcoming rosters must not keep a stale status."""
    response = await call_next(request)
    path = request.url.path
    if (request.method in ('POST', 'PATCH', 'DELETE') and response.status_code < 300
            and not path.startswith(('/api/auth', '/api/users', '/api/rosters'))):
        await run_in_threadpool(recheck)
    return response
def recheck():
    from app.db.database import SessionLocal
    with SessionLocal() as db:
        revalidate_upcoming(db)
app.middleware('http')(guard)
app.add_middleware(CORSMiddleware,allow_origins=[settings.frontend_origin],allow_credentials=True,allow_methods=['*'],allow_headers=['*'])
@app.get('/')
def root(): return {'application':'ORBITAL','message':'Workforce Intelligence API is running.','version':settings.app_version}
@app.get('/api/health')
def health_check():
    with engine.connect() as connection: connection.execute(text('SELECT 1'))
    return {'status':'healthy','database':'connected','application':'ORBITAL'}
app.include_router(auth_router,prefix='/api')
app.include_router(employees.router,prefix='/api')
app.include_router(pods.router,prefix='/api')
app.include_router(operations_router,prefix='/api')
app.include_router(rosters_router,prefix='/api')
from app.api.routes.admin import router as admin_router
app.include_router(admin_router,prefix='/api')
