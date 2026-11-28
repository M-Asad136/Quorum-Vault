import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config, db
from .routers.api import router, ws_router
from .security import RateLimit, SecurityHeaders
from .services import ceremonies
from .services.vaults import VaultError


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.connect()

    async def sweeper():
        while True:
            await asyncio.sleep(5)
            try:
                await ceremonies.sweep()
            except Exception:
                pass

    task = asyncio.create_task(sweeper())
    yield
    task.cancel()


app = FastAPI(title="Quorum Vault", version="1.0.0", lifespan=lifespan,
              docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
app.add_middleware(SecurityHeaders)
app.add_middleware(RateLimit)
if config.ALLOWED_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(VaultError)
async def vault_error(_: Request, exc: VaultError):
    return JSONResponse({"code": exc.code, "message": exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", [])[1:])
    return JSONResponse({"code": "validation", "message": f"{field}: {first.get('msg', 'invalid input')}"}, status_code=422)


app.include_router(router)
app.include_router(ws_router)

if config.STATIC_DIR.exists():
    app.mount("/assets", StaticFiles(directory=config.STATIC_DIR / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse({"code": "not_found", "message": "Unknown API route."}, status_code=404)
        file = config.STATIC_DIR / path
        if path and file.is_file() and config.STATIC_DIR in file.resolve().parents:
            return FileResponse(file)
        return FileResponse(config.STATIC_DIR / "index.html")
