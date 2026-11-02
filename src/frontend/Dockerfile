# --- Dependencias (compartidas por todas las etapas) ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# --- Desarrollo: servidor de Vite con HMR (docker-compose.dev.yml) ---
FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# --- Build de producción ---
FROM deps AS build
COPY . .
RUN npm run build

# --- Producción: nginx sirve la SPA y hace de proxy de /api hacia el API Gateway ---
FROM nginx:1.27-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 3000
