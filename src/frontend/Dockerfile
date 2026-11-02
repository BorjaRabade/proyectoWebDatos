FROM node:20-alpine

WORKDIR /app

# Instalar dependencias
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copiar el resto de archivos
COPY . .

EXPOSE 3000

# Arrancar el servidor de Vite
CMD ["npm", "run", "dev"]