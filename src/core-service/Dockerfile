FROM python:3.11-slim

WORKDIR /app

# Instalar dependencias
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el resto del código
COPY . .

EXPOSE 3002

# Arrancar el servicio con uvicorn
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3002"]