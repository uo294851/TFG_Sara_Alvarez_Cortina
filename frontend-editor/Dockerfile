FROM node:20-slim AS builder

RUN useradd -m -u 10001 appuser
ENV HOME=/home/appuser
ENV NPM_CONFIG_CACHE=/home/appuser/.npm
RUN mkdir -p /app /home/appuser/.npm && chown -R appuser:appuser /app /home/appuser
USER appuser

WORKDIR /app

COPY --chown=appuser:appuser package.json package-lock.json ./
RUN npm ci

COPY --chown=appuser:appuser . .

ARG VITE_BACKEND_URL=""
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL
ENV NODE_OPTIONS="--max-old-space-size=4096"

RUN npm run build
 
# ---

FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx-main.conf /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx

USER nginx

EXPOSE 8080
