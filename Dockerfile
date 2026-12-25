FROM node:26-slim AS cliente
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 ya trae su binario; sin scripts npm no intenta recompilarlo.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:26-slim AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production RUTA_DB=/data/sazon.db PUERTO=3080 ANFITRION=0.0.0.0
COPY --from=dependencias /app/node_modules ./node_modules
COPY --from=cliente /app/dist ./dist
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
COPY datos ./datos
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3080
CMD ["node", "src/servidor/index.ts"]
