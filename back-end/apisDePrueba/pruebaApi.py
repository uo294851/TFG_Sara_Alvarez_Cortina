from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

# IMPORTANTE: Necesitas CORS para que tu editor pueda llamarla
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/privado")
async def zona_privada(authorization: str = Header(None)):
    token_correcto = "Bearer mi-secreto-99"
    
    if authorization == token_correcto:
        return {
            "autorizado": True,
            "mensaje": "¡Conexión exitosa con Bearer!",
            "datos": [10, 20, 30]
        }
    
    raise HTTPException(status_code=401, detail="Token inválido")

if __name__ == "__main__":
    import uvicorn
    # La lanzamos en el puerto 8001 para que no choque con tu otra API
    uvicorn.run(app, host="0.0.0.0", port=8001)