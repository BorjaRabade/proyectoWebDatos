# TuScrap

Comparador de precios de videojuegos multiplataforma. Reúne en una sola vista los precios de distintas tiendas, guarda su evolución en el tiempo, avisa cuando un juego baja de un precio objetivo, propone qué juegos de la lista de deseados comprar sin salirse del presupuesto e incluye un **asistente con LLM** que responde preguntas en lenguaje natural usando los datos reales de la aplicación.

Proyecto de la asignatura **Desarrollo de Aplicaciones para la Web de Datos**. La [presentación final](../presentation/Presentacion_Final_BorjaRabadeCarballo.pdf) y la [propuesta inicial](../presentation/Propuesta_BorjaRabadeCarballo.pdf) están en `presentation/`.

Este documento está en `src/`, que contiene todo el código necesario para ejecutar la aplicación. Salvo que se indique otra cosa, los comandos se ejecutan **desde esta carpeta** (`src/`).

---

## Arquitectura

```mermaid
flowchart TD
    B[Navegador] -->|:3000| N[Frontend React SPA<br/>nginx]
    N -->|/api, /api-docs| G[API Gateway<br/>Node.js + Express :8080]
    G -->|/api/v1/auth, /api/v1/users| U[Users & Preferences<br/>Node.js + Express]
    G -->|/api/v1/games, /prices, /scraper, /ai| C[Core & AI Engine<br/>Python + FastAPI]
    U --> PG[(PostgreSQL<br/>usuarios, wishlist,<br/>alertas, notificaciones)]
    C --> M[(MongoDB<br/>catálogo + histórico de precios)]
    C --> ES[(Elasticsearch<br/>búsqueda difusa)]
    C -->|metadatos| RAWG[RAWG API]
    C -->|scraping HTML| ST[Steam Store]
    C -->|ofertas| CS[CheapShark API]
    C -->|tipos de cambio| FX[Frankfurter / BCE]
    C -->|LLM con tool calling| GQ[Groq API<br/>openai/gpt-oss-120b]
    C -.->|POST /internal/price-updates| U
    U -.->|GET /api/v1/games/summary| C
    C -.->|GET /auth/me, /users/me/wishlist<br/>con el JWT del usuario| U
```

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| **Frontend** | React 18, Vite 8, i18next (es/en/fr/de), Recharts, nginx | SPA con buscador, ficha con comparativa y gráfica, wishlist, alertas, próximos lanzamientos, asistente IA y ajustes |
| **API Gateway** | Express, http-proxy-middleware, Swagger UI | Punto de entrada único, CORS, documentación OpenAPI 3 en `/api-docs`, health check agregado |
| **Users & Preferences** | Express, PostgreSQL, JWT, bcrypt | Registro/login, login con Steam (OpenID), preferencias, wishlist, alertas y notificaciones |
| **Core & AI Engine** | FastAPI, MongoDB, Elasticsearch, BeautifulSoup, Groq (LLM) | Catálogo (RAWG), búsqueda difusa, captura de precios, histórico, conversión de moneda, optimizador de presupuesto y asistente agente con LLM |

Los microservicios **no publican puertos**: solo se accede a ellos a través del gateway. Las rutas `/internal/*` (comunicación entre servicios, protegidas con `INTERNAL_API_KEY`) no las expone el gateway.

### Flujo de precios y alertas

1. Al abrir la ficha de un juego, el Core comprueba si sus precios para el país del usuario tienen más de `PRICE_TTL_MINUTES` (6 h por defecto).
2. Si han caducado, captura precios nuevos de:
   - **Steam**: *scraping* de la ficha pública (HTML + BeautifulSoup) con el país del usuario (`cc=XX`), obteniendo el precio regional, los descuentos y todas las ediciones a la venta (Standard, Deluxe…). Se descartan los *bundles*.
   - **CheapShark**: ofertas de unas 30 tiendas digitales de PC (GOG, Humble, Fanatical, GreenManGaming, Epic…), en USD.
3. Cada captura se guarda como documento nuevo en `price_history` (MongoDB). Esa colección es a la vez el **histórico** de la gráfica y la fuente de la **última oferta** de cada tienda.
4. Los precios se convierten a la moneda del usuario con los tipos de referencia del BCE, cacheados 12 h.
5. El Core envía el mejor precio en cada moneda al Users Service, que **dispara las alertas** cuyo umbral se alcanza y crea una **notificación**.
6. Un proceso periódico (`SCRAPE_INTERVAL_MINUTES`) refresca los juegos consultados en los últimos 30 días, de modo que el histórico crece y las alertas se evalúan aunque nadie abra la ficha.

### Modelo de datos

| Almacén | Colección / tabla | Contenido |
|---|---|---|
| PostgreSQL | `users` | email, hash de contraseña, `steam_id`, país, moneda, presupuesto mensual, idioma |
| PostgreSQL | `wishlists` | juego, prioridad (orden de preferencia) |
| PostgreSQL | `alerts` | juego, precio objetivo y su moneda, fecha de disparo |
| PostgreSQL | `notifications` | precio, tienda y enlace que dispararon una alerta |
| MongoDB | `games` | catálogo (RAWG): título, descripción, géneros, etiquetas, plataformas, portada, ids de Steam/CheapShark, traducciones cacheadas |
| MongoDB | `price_history` | tienda, edición, formato, región, precio, precio original, % descuento, moneda, URL, fuente y fecha de captura |
| Elasticsearch | índice `games` | título, descripción, etiquetas y géneros, con mapping explícito |

El esquema de PostgreSQL se gestiona con **migraciones versionadas** ([`users-service/db/migrations`](users-service/db/migrations)), que el Users Service aplica al arrancar.

---

## Puesta en marcha

### Requisitos

- Docker y Docker Compose v2 (opción recomendada). Para ejecutar sin Docker, consulta [Ejecución sin Docker](#ejecución-sin-docker).
- Una API key gratuita de [RAWG](https://rawg.io/apidocs). Sin ella no se importa el catálogo.
- Una API key gratuita de [Groq](https://console.groq.com/keys) para el asistente IA. Es opcional: sin ella el resto de la aplicación funciona y el asistente responde `503`.

### 1. Configurar los secretos

Crea `src/.env` (está en `.gitignore`, **no se sube al repositorio**) con este contenido:

```dotenv
POSTGRES_USER=postgres
POSTGRES_PASSWORD=cambia_esto
POSTGRES_DB=proyectoWB_usuarios

# Genera cada secreto con: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=
INTERNAL_API_KEY=
ADMIN_API_KEY=

RAWG_API_KEY=

# Asistente IA (opcional). Modelo por defecto: openai/gpt-oss-120b
GROQ_API_KEY=

# URL pública con la que el navegador accede a la app (necesaria para el login con Steam)
PUBLIC_URL=http://localhost:3000
```

Si falta algún secreto obligatorio, `docker compose` se detiene con un mensaje que indica cuál.

Variables opcionales: `PRICE_TTL_MINUTES` (por defecto 360), `SCRAPE_INTERVAL_MINUTES` (360; 0 lo desactiva) `SEED_PAGES` (2 páginas de 40 juegos populares que se importan si el catálogo está vacío), `GROQ_MODEL` (`openai/gpt-oss-120b`; también sirve `openai/gpt-oss-20b`), `GROQ_REASONING_EFFORT` (`low`, `medium` o `high`), `ASSISTANT_MAX_STEPS` (6 rondas de herramientas por pregunta) y `ASSISTANT_RATE_LIMIT_PER_MINUTE` (8 preguntas por usuario y minuto).

### 2. Arrancar

```bash
# desde src/
docker compose up -d --build          # producción: build de React servido por nginx
```

Para desarrollo con recarga en caliente del frontend:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

| URL | Servicio |
|---|---|
| http://localhost:3000 | Aplicación web |
| http://localhost:8080/api-docs | Documentación OpenAPI (Swagger UI) |
| http://localhost:8080/health | Estado del gateway y de los microservicios |

Para depurar, las bases de datos solo escuchan en `127.0.0.1`: PostgreSQL en `5434`, MongoDB en `27017` y Elasticsearch en `9201`.

Al arrancar por primera vez, el Core importa unos 80 juegos populares de RAWG en segundo plano. Hay que esperar unos segundos antes de que aparezcan en el buscador. Para pararlo todo: `docker compose down` (los datos se conservan en volúmenes).

### 3. Probar las APIs

La forma más cómoda es **Swagger UI** en http://localhost:8080/api-docs. El botón *Authorize* permite pegar el JWT y probar las rutas protegidas. Desde la terminal:

```bash
# Rutas públicas
curl "http://localhost:8080/api/v1/games/search?q=witcher"
curl "http://localhost:8080/api/v1/games/the-witcher-3-wild-hunt/prices?country=ES&currency=EUR"

# Registro y login: la respuesta del login incluye "token"
curl -X POST http://localhost:8080/api/v1/auth/register -H "Content-Type: application/json" \
     -d '{"email":"demo@example.com","password":"una-contraseña-larga"}'
curl -X POST http://localhost:8080/api/v1/auth/login -H "Content-Type: application/json" \
     -d '{"email":"demo@example.com","password":"una-contraseña-larga"}'

# Rutas protegidas con el token
curl http://localhost:8080/api/v1/users/me/wishlist -H "Authorization: Bearer <token>"
curl -X POST http://localhost:8080/api/v1/ai/assistant -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"messages":[{"role":"user","content":"¿Cuáles son las mejores ofertas ahora mismo?"}]}'
```

El `game_id` de un juego lo devuelve la búsqueda. Las rutas de administración necesitan la cabecera `X-Admin-Key` con el valor de `ADMIN_API_KEY`.

### Ejecución sin Docker

Es una alternativa a Docker Compose. Requiere instalar y arrancar en local:
- Node.js 22, como mínimo la 20.19.
- Python 3.11.
- PostgreSQL 15.
- MongoDB 8.
- Elasticsearch 8.10, con `xpack.security.enabled=false`.

Cada servicio se arranca en una terminal distinta y lee su configuración de variables de entorno, con los mismos secretos del `.env`:

| Servicio | Instalar y arrancar (desde `src/`) | Variables de entorno |
|---|---|---|
| Users Service (:3001) | `cd users-service`, `npm install`, `npm start` | `DATABASE_URL=postgres://usuario:contraseña@localhost:5432/proyectoWB_usuarios`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CORE_SERVICE_URL=http://localhost:3002`, `PUBLIC_URL=http://localhost:3000` |
| Core Service (:3002) | `cd core-service`, `pip install -r requirements.txt`, `uvicorn main:app --port 3002` | `MONGO_URI=mongodb://localhost:27017/proyectoWB_juegos`, `ELASTICSEARCH_URL=http://localhost:9200`, `RAWG_API_KEY`, `ADMIN_API_KEY`, `INTERNAL_API_KEY`, `USERS_SERVICE_URL=http://localhost:3001`, `GROQ_API_KEY` (opcional) |
| API Gateway (:8080) | `cd api-gateway`, `npm install`, `npm start` | `USERS_SERVICE_URL=http://localhost:3001`, `CORE_SERVICE_URL=http://localhost:3002` |
| Frontend (:3000) | `cd frontend`, `npm install`, `npm run dev` | Ninguna: Vite reenvía `/api` al gateway en `http://localhost:8080` |

El Users Service crea las tablas al arrancar (migraciones). El Core crea el índice de Elasticsearch e importa el catálogo inicial si MongoDB está vacío. La aplicación queda en http://localhost:3000.

---

## API

La especificación completa está en [`api-gateway/openapi.yaml`](api-gateway/openapi.yaml) y se sirve en `/api-docs`. Resumen:

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/api/v1/auth/register` · `/login` | — | Registro y login (JWT de 24 h). Límite de intentos por IP |
| GET | `/api/v1/auth/steam` | — | Login social con Steam (OpenID 2.0) |
| GET/PUT | `/api/v1/users/me/preferences` | JWT | País, moneda, presupuesto mensual e idioma |
| GET/POST | `/api/v1/users/me/wishlist` | JWT | Wishlist ordenada, con título, portada y mejor precio actual |
| PATCH | `/api/v1/users/me/wishlist/reorder` | JWT | Cambiar el orden de preferencia |
| DELETE | `/api/v1/users/me/wishlist/{gameId}` | JWT | Quitar un juego |
| GET/POST/DELETE | `/api/v1/users/me/alerts[/{id}]` | JWT | Alertas de precio |
| GET | `/api/v1/users/me/notifications` | JWT | Notificaciones de alertas disparadas |
| GET | `/api/v1/games/search?q=&genre=` | — | Búsqueda difusa (tolera erratas) con filtro por género |
| GET | `/api/v1/games/{gameId}?lang=` | — | Ficha con metadatos de RAWG (sinopsis traducida) |
| GET | `/api/v1/games/{gameId}/prices?country=&currency=&format=` | — | Precio actual por tienda/edición, del más barato al más caro |
| GET | `/api/v1/games/{gameId}/history` | — | Serie temporal para la gráfica |
| GET | `/api/v1/games/upcoming/compare` | — | Próximos lanzamientos con precios de reserva |
| GET | `/api/v1/games/trending` | — | Mayores descuentos recientes |
| POST | `/api/v1/ai/budget-optimizer` | — | Mejor combinación de la wishlist dentro del presupuesto |
| POST | `/api/v1/ai/assistant` | JWT | Asistente de compra con LLM (Groq). Límite de preguntas por usuario |
| POST | `/api/v1/games`, `/games/import`, `/prices`, `/scraper/trigger/{id}` | `X-Admin-Key` | Administración: catálogo, precios manuales (p. ej. tiendas físicas) y scraping bajo demanda |

**Optimizador de presupuesto.** Resuelve el problema de la mochila 0/1 con programación dinámica en céntimos. Cada juego vale más cuanto más arriba está en la wishlist, y el algoritmo maximiza ese valor total sin superar el presupuesto.

**Asistente de compra (LLM).** Es un agente con *tool calling* sobre `openai/gpt-oss-120b`, servido por Groq a través de su API compatible con OpenAI. Se llama con `httpx`, sin SDK ni dependencias nuevas. El modelo no conoce los precios: para responder llama a herramientas que ejecutan el código del Core.

| Herramienta | Qué hace |
|---|---|
| `search_games` | Búsqueda difusa en Elasticsearch, con filtro por género |
| `get_game_prices` | Precios actuales por tienda y edición, en la moneda del usuario |
| `get_price_history` | Mínimo, máximo y fecha de inicio del seguimiento (edición estándar), y si el precio actual es el más bajo visto |
| `get_top_deals` | Mayores descuentos recientes |
| `get_my_wishlist` | Wishlist del usuario, que se pide al Users Service reenviando su JWT |
| `optimize_my_wishlist` | Ejecuta el optimizador sobre la wishlist con el presupuesto indicado o el mensual |

El bucle se repite (pedir herramientas, ejecutarlas, devolver los resultados al modelo) hasta que el modelo responde, con un máximo de `ASSISTANT_MAX_STEPS` rondas. El endpoint exige sesión: el Core valida el token llamando a `GET /api/v1/auth/me`, de modo que el secreto JWT sigue solo en el Users Service.

Medidas de seguridad y coste:
- Límite de preguntas por usuario.
- Mensajes de 2000 caracteres como máximo.
- Las herramientas devuelven solo datos estructurados, sin las descripciones de RAWG, para reducir el riesgo de *prompt injection*.
- El *prompt* de sistema prohíbe dar precios que no vengan de una herramienta.
- La conversación la guarda el cliente, así que el servicio no guarda estado.

---

## Tests y CI

```bash
# Users Service (node:test, sin dependencias extra)
cd users-service && npm install && npm test

# Core Service (pytest)
# El LLM se sustituye por uno falso en los tests: no hace falta GROQ_API_KEY
cd core-service && pip install -r requirements-dev.txt && python -m pytest

# Frontend (build de producción)
cd frontend && npm ci && npm run build
```

El workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) ejecuta los tres pasos, valida `docker-compose.yml` y construye las imágenes en cada push o pull request.

---

## Estructura del repositorio

```
presentation/            Presentación final (PDF y PPTX) y propuesta inicial (PDF)
src/
├── docker-compose.yml   Orquestación (producción) + docker-compose.dev.yml (HMR)
├── api-gateway/         Express: proxy, CORS, Swagger (openapi.yaml)
├── users-service/       Express + PostgreSQL
│   ├── controllers/     auth, users, wishlist, alerts, notifications, internal
│   ├── db/migrations/   esquema SQL versionado
│   ├── middleware/      JWT, clave interna, rate limit
│   ├── services/        Steam OpenID, cliente del Core
│   └── tests/
├── core-service/        FastAPI + MongoDB + Elasticsearch
│   ├── routes/          games, prices, scraper, ai
│   ├── services/        catalog, pricing, currency, optimizer, budget, scheduler, notifier, rawg, translation,
│   │                    llm (cliente Groq), assistant (agente y herramientas), users_client, rate_limit
│   │   └── sources/     steam (scraper HTML), cheapshark
│   └── tests/
└── frontend/            React SPA (pages/, components/, api/, locales/)
```

---

## Diferencias con la presentación y limitaciones conocidas

- **Login social**: está implementado con **Steam** (OpenID 2.0, no requiere registrar la aplicación). Google OAuth2 requiere crear credenciales en Google Cloud y no está incluido. Además, el flujo usa `GET /api/v1/auth/steam` + callback en lugar del `POST /api/v1/auth/social-login` de la presentación, porque OpenID funciona con redirecciones del navegador.
- **Tiendas físicas**: las webs de tiendas físicas probadas cargan los precios con JavaScript o no exponen una búsqueda que se pueda consultar, así que no se scrapean. Los precios en formato *Physical* se pueden registrar con `POST /api/v1/prices` (admin), y el filtro físico/digital funciona sobre ellos.
- **Cobertura de tiendas**: Steam da precios regionales; CheapShark cubre tiendas de PC y sus precios están en USD (se convierten). Las tiendas de consola (PlayStation Store, eShop, Xbox) no tienen una API pública equivalente.
- **IA**: el optimizador es un algoritmo exacto (mochila 0/1). La parte generativa es el asistente con LLM (Groq), que depende de un servicio externo con cuota limitada: en el plan gratuito, unas 30 peticiones por minuto y 1000 al día según la [documentación de Groq](https://console.groq.com/docs/rate-limits). Una pregunta puede consumir varias peticiones, una por cada ronda de herramientas. Las recomendaciones personalizadas por historial y la parte social quedan como trabajo futuro.
- **Bonus de reserva**: `upcoming/compare` compara precios y ediciones, pero ninguna fuente pública da los bonus de reserva.
- **Traducción de sinopsis**: usa servicios gratuitos no oficiales (Google Translate y, como respaldo, MyMemory), que pueden limitar las peticiones. Cada traducción se cachea en MongoDB, y si ambos servicios fallan se muestra el texto en inglés.
- **Despliegue en la nube y monitorización** (AWS/GCP, Grafana/Prometheus): fuera del alcance de esta versión. Los contenedores ya incluyen health checks.
- **Scraping responsable**: se respeta un TTL de 6 h por juego y país, se hace una pausa entre juegos en el refresco periódico y las llamadas a APIs se identifican con su propio User-Agent.
