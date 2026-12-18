# Imagen de producción de la aplicación de gestión de reclamos.
# Construcción en dos etapas: la primera instala las dependencias de
# producción y la segunda arma la imagen final con el código fuente.

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:20-alpine AS app
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY src ./src
COPY src/db/schema.sql ./src/db/schema.sql
EXPOSE 3000
# El esquema se aplica antes de aceptar solicitudes para que la aplicación
# arranque siempre con la base de datos migrada.
CMD ["sh", "-c", "npm run migrate && node src/server.js"]
