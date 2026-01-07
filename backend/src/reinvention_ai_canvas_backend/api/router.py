"""
Canvas Backend API Router
"""

from fastapi import APIRouter

from reinvention_ai_canvas_backend.api.endpoints import canvas, nodes, connections, users

api_router = APIRouter()

api_router.include_router(canvas.router, prefix="/canvas", tags=["canvas"])
api_router.include_router(nodes.router, prefix="/nodes", tags=["nodes"])
api_router.include_router(connections.router, prefix="/connections", tags=["connections"])
api_router.include_router(users.router, prefix="/users", tags=["users"])

