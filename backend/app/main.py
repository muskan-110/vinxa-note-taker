from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes.meetings import router as meetings_router
from app.api.routes.rag import router as rag_router
from app.api.routes.shared import router as shared_router
from app.api.websocket.audio import router as audio_ws_router

app = FastAPI(title="Vinxa API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(meetings_router)
app.include_router(rag_router)
app.include_router(shared_router)
app.include_router(audio_ws_router)


@app.get("/")
def read_root():
    return {"message": "Welcome to Vinxa API"}


@app.get("/health")
def health_check():
    return {"status": "ok"}
