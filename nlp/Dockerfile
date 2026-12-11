FROM python:3.12-slim
WORKDIR /app
ENV FASTEMBED_CACHE_PATH=/models PYTHONUNBUFFERED=1
COPY nlp/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY nlp/app ./app
# Bake the embedding model into the image so start-up needs no download.
RUN python -c "from app.embed import embed; embed(['warm up'])"
RUN useradd -m app && chown -R app /app /models
USER app
EXPOSE 8000
CMD ["uvicorn", "app.server:app", "--host", "0.0.0.0", "--port", "8000"]
