FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

# Instalar dependencias
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el resto del código
COPY . .

EXPOSE 3002
RUN useradd --create-home appuser
USER appuser

# Arrancar el servicio con uvicorn
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3002"]
