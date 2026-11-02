FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Instalar dependencias
COPY package*.json ./
RUN npm install --omit=dev

# Copiar el resto del código
COPY . .

# Exponer el puerto
EXPOSE 8080
USER node

# Comando para iniciar
CMD ["node", "index.js"]
