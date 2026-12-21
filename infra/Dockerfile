FROM node:24-alpine AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY materials/order.json materials/invoice-demo.pdf /app/materials/
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY infra/nginx/routes/ /etc/nginx/plazma/
COPY --chmod=755 infra/configure-mode.sh /docker-entrypoint.d/40-configure-mode.sh
