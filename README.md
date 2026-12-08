# TuScrap

Comparador de precios de videojuegos multiplataforma. Reúne en una sola vista los precios de distintas tiendas, guarda su evolución en el tiempo, avisa cuando un juego baja de un precio objetivo, propone qué juegos de la lista de deseados comprar sin salirse del presupuesto e incluye un **asistente con LLM** que responde preguntas en lenguaje natural usando los datos reales de la aplicación.

Proyecto de la asignatura **Desarrollo de Aplicaciones para la Web de Datos**.

| Carpeta | Contenido |
|---|---|
| [`src/`](src/) | Código fuente completo. **Instalación, ejecución, API y arquitectura en [`src/README.md`](src/README.md)** |
| [`presentation/`](presentation/) | [Presentación final](presentation/Presentacion_Final_BorjaRabadeCarballo.pdf) (PDF y PPTX) y [propuesta inicial](presentation/Propuesta_BorjaRabadeCarballo.pdf) |

## Inicio rápido

Requisitos: Docker y Docker Compose v2. Crea `src/.env` con los secretos indicados en [`src/README.md`](src/README.md#1-configurar-los-secretos) y ejecuta:

```bash
cd src
docker compose up -d --build
```

| URL | Servicio |
|---|---|
| http://localhost:3000 | Aplicación web |
| http://localhost:8080/api-docs | Documentación OpenAPI (Swagger UI) |
| http://localhost:8080/health | Estado del gateway y de los microservicios |

## Tecnologías

- **Microservicios:** dos, en dos lenguajes. Users & Preferences con Node.js + Express + PostgreSQL, y Core & AI Engine con Python + FastAPI + MongoDB + Elasticsearch.
- **Entrada y cliente:** API Gateway con Express y una SPA en React servida por nginx.
- **Despliegue:** Docker Compose.
- **Autenticación:** JWT y login con Steam (OpenID).
- **Fuentes externas:** RAWG, Steam, CheapShark y BCE.
- **LLM:** Groq con `openai/gpt-oss-120b`.
- **CI:** GitHub Actions.
