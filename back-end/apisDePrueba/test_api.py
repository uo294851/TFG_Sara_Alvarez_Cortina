from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import HTTPBasic, HTTPBasicCredentials
import uvicorn
import secrets

app = FastAPI(title="API de Prueba para GoRules")
security = HTTPBasic()

# Credenciales de prueba
USER_TEST = "admin"
PASS_TEST = "pizzeria123"
@app.post("/check-post")
def check_post(data: dict, credentials: HTTPBasicCredentials = Depends(security)):
    # La misma seguridad que antes
    is_user_ok = secrets.compare_digest(credentials.username, USER_TEST)
    is_pass_ok = secrets.compare_digest(credentials.password, PASS_TEST)
    
    if not (is_user_ok and is_pass_ok):
        raise HTTPException(status_code=401, detail="No autorizado")
    
    return {
        "status": "post_recibido",
        "tu_usuario": credentials.username,
        "datos_que_enviaste": data
    }
@app.get("/check-auth")
def check_auth(credentials: HTTPBasicCredentials = Depends(security)):
    # Verificación segura de credenciales
    is_user_ok = secrets.compare_digest(credentials.username, USER_TEST)
    is_pass_ok = secrets.compare_digest(credentials.password, PASS_TEST)
    
    if not (is_user_ok and is_pass_ok):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Error: Usuario o contraseña incorrectos",
            headers={"WWW-Authenticate": "Basic"},
        )
    
    return {
        "status": "success",
        "message": "Autenticación básica completada con éxito",
        "user": credentials.username
    }

if __name__ == "__main__":
    # Lo lanzamos en el puerto 8001 para que no choque con tu api.py (8000)
    uvicorn.run(app, host="0.0.0.0", port=8001)