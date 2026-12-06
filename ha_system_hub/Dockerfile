ARG BUILD_ARCH=amd64
ARG BUILD_FROM=ghcr.io/home-assistant/${BUILD_ARCH}-base:3.20
FROM ${BUILD_FROM}

RUN apk add --no-cache nodejs npm git

WORKDIR /app

COPY app/package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY app/server.mjs ./server.mjs
COPY app/dist ./dist
COPY app/ha-system-hub ./ha-system-hub
COPY run.sh /

RUN chmod a+x /run.sh

CMD ["/run.sh"]
