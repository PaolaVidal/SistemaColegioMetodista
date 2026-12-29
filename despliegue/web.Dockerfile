# Imagen de producción del sitio: interfaz compilada, servida por Caddy (HTTPS automático).
FROM node:20.19-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Sin VITE_API_URL: la interfaz llama a la API en su mismo dominio.
RUN npm run build

FROM caddy:2-alpine
COPY --from=build /app/dist /srv
