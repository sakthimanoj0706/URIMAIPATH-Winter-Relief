from fastapi import APIRouter

from app.api.routes import households

api_router = APIRouter()
api_router.include_router(households.router)
