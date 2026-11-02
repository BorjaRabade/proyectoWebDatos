# TuScrap

Comparador de precios de videojuegos multiplataforma. Reúne en una sola vista los precios de distintas tiendas, guarda su evolución en el tiempo, avisa cuando un juego baja de un precio objetivo y propone qué juegos de la lista de deseados comprar sin salirse del presupuesto.

Proyecto de la asignatura **Desarrollo de Aplicaciones para la Web de Datos**. La presentación original está en [`presentation/`](presentation/Presentacion_BorjaRabadeCarballo.pdf).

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
    C -.->|POST /internal/price-updates| U
    U -.->|GET /api/v1/games/summary| C
```

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| **Frontend** | React 18, Vite 8, i18next (es/en/fr/de), Recharts, nginx | SPA con buscador, ficha con comparativa y gráfica, wishlist, alertas, próximos lanzamientos y ajustes |
| **API Gateway** | Express, http-proxy-middleware, Swagger UI | Punto de entrada único, CORS, documentación OpenAPI 3 en `/api-docs`, health check agregado |
| **Users & Preferences** | Express, PostgreSQL, JWT, bcrypt | Registro/login, login con Steam (OpenID), preferencias, wishlist, alertas y notificaciones |
| **Core & AI Engine** | FastAPI, MongoDB, Elasticsearch, BeautifulSoup | Catálogo (RAWG), búsqueda difusa, captura de precios, histórico, conversión de moneda, optimizador de presupuesto |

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

El esquema de PostgreSQL se gestiona con **migraciones versionadas** (`src/users-service/db/migrations`), que el Users Service aplica al arrancar.

---

## Puesta en marcha

### Requisitos

- Docker y Docker Compose v2.
- Una API key gratuita de [RAWG](https://rawg.io/apidocs). Sin ella no se importa el catálogo.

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

# URL pública con la que el navegador accede a la app (necesaria para el login con Steam)
PUBLIC_URL=http://localhost:3000
```

Si falta algún secreto obligatorio, `docker compose` se detiene con un mensaje que indica cuál.

Variables opcionales: `PRICE_TTL_MINUTES` (por defecto 360), `SCRAPE_INTERVAL_MINUTES` (360; 0 lo desactiva) y `SEED_PAGES` (2 páginas de 40 juegos populares que se importan si el catálogo está vacío).

### 2. Arrancar

```bash
cd src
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

---

## API

La especificación completa está en [`src/api-gateway/openapi.yaml`](src/api-gateway/openapi.yaml) y se sirve en `/api-docs`. Resumen:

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
| POST | `/api/v1/games`, `/games/import`, `/prices`, `/scraper/trigger/{id}` | `X-Admin-Key` | Administración: catálogo, precios manuales (p. ej. tiendas físicas) y scraping bajo demanda |

**Optimizador de presupuesto.** Resuelve el problema de la mochila 0/1 con programación dinámica en céntimos. Cada juego vale más cuanto más arriba está en la wishlist, y el algoritmo maximiza ese valor total sin superar el presupuesto.

---

## Tests y CI

```bash
# Users Service (node:test, sin dependencias extra)
cd src/users-service && npm install && npm test

# Core Service (pytest)
cd src/core-service && pip install -r requirements-dev.txt && python -m pytest

# Frontend (build de producción)
cd src/frontend && npm ci && npm run build
```

El workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ejecuta los tres pasos, valida `docker-compose.yml` y construye las imágenes en cada push o pull request.

---

## Estructura del repositorio

```
presentation/            Presentación del proyecto (PDF)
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
│   ├── services/        catalog, pricing, currency, optimizer, scheduler, notifier, rawg, translation
│   │   └── sources/     steam (scraper HTML), cheapshark
│   └── tests/
└── frontend/            React SPA (pages/, components/, api/, locales/)
```

---

## Diferencias con la presentación y limitaciones conocidas

- **Login social**: está implementado con **Steam** (OpenID 2.0, no requiere registrar la aplicación). Google OAuth2 requiere crear credenciales en Google Cloud y no está incluido. Además, el flujo usa `GET /api/v1/auth/steam` + callback en lugar del `POST /api/v1/auth/social-login` de la presentación, porque OpenID funciona con redirecciones del navegador.
- **Tiendas físicas**: las webs de tiendas físicas probadas cargan los precios con JavaScript o no exponen una búsqueda que se pueda consultar, así que no se scrapean. Los precios en formato *Physical* se pueden registrar con `POST /api/v1/prices` (admin), y el filtro físico/digital funciona sobre ellos.
- **Cobertura de tiendas**: Steam da precios regionales; CheapShark cubre tiendas de PC y sus precios están en USD (se convierten). Las tiendas de consola (PlayStation Store, eShop, Xbox) no tienen una API pública equivalente.
- **"AI Engine"**: el optimizador es un algoritmo de optimización exacto (mochila 0/1), no un modelo de aprendizaje automático. La integración con un LLM, las recomendaciones y la parte social quedan como trabajo futuro.
- **Bonus de reserva**: `upcoming/compare` compara precios y ediciones, pero ninguna fuente pública da los bonus de reserva.
- **Traducción de sinopsis**: usa servicios gratuitos no oficiales (Google Translate y, como respaldo, MyMemory), que pueden limitar las peticiones. Cada traducción se cachea en MongoDB, y si ambos servicios fallan se muestra el texto en inglés.
- **Despliegue en la nube y monitorización** (AWS/GCP, Grafana/Prometheus): fuera del alcance de esta versión. Los contenedores ya incluyen health checks.
- **Scraping responsable**: se respeta un TTL de 6 h por juego y país, se hace una pausa entre juegos en el refresco periódico y las llamadas a APIs se identifican con su propio User-Agent.
