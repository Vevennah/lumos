# LUMOS – container for cloud hosting (Render, Railway, Fly.io, Google Cloud Run, …)
# Train the model on your laptop first (python backend/train.py) so backend/models/crmtsn.npz is included.
FROM python:3.11-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt gunicorn
COPY . .
ENV LUMOS_HOSTED=1 \
    LUMOS_DB=/data/lumos.db \
    PORT=8000
RUN mkdir -p /data
EXPOSE 8000
CMD gunicorn --chdir backend --workers 2 --bind 0.0.0.0:$PORT app:app
