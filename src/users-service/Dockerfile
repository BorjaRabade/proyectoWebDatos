FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Instalar dependencias
COPY package*.json ./
RUN npm install --omit=dev

# Copiar el resto del código
COPY . .

EXPOSE 3001
USER node

# Arrancar el servicio
CMD ["node", "index.js"]
