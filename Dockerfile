FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY shared ./shared
COPY src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4173
ENV DB_PATH=/data/praman.sqlite
RUN mkdir -p /data
COPY package.json ./
COPY server ./server
COPY shared ./shared
COPY dist ./dist
EXPOSE 4173
CMD ["node", "server/index.mjs"]
