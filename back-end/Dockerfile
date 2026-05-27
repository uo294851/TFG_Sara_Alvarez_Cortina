FROM python:3.12-slim
RUN useradd -m myuser
WORKDIR /app

RUN pip install --no-cache-dir \
    fastapi==0.133.0 \
    uvicorn==0.41.0 \
    zen-engine==0.51.0 \
    httpx==0.28.1 \
    psycopg2-binary==2.9.11 \
    mysql-connector-python==9.6.0 
 
COPY api.py .
COPY STRUCTURE.md .
# La carpeta rules/ se monta como volumen en docker-compose
RUN mkdir -p rules && chown -R myuser:myuser /app

USER myuser

EXPOSE 8000

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
