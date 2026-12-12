FROM node:20-alpine AS builder

WORKDIR /app

COPY order-service/package*.json ./order-service/
COPY inventory-service/package*.json ./inventory-service/
COPY payment-service/package*.json ./payment-service/

RUN npm --prefix order-service ci \
 && npm --prefix inventory-service ci \
 && npm --prefix payment-service ci

COPY order-service/tsconfig.json ./order-service/
COPY order-service/src ./order-service/src/
COPY inventory-service/tsconfig.json ./inventory-service/
COPY inventory-service/src ./inventory-service/src/
COPY payment-service/tsconfig.json ./payment-service/
COPY payment-service/src ./payment-service/src/

RUN npm --prefix order-service run build \
 && npm --prefix inventory-service run build \
 && npm --prefix payment-service run build

FROM node:20-alpine AS runner

ARG SERVICE=order-service
ENV NODE_ENV=production
ENV SERVICE_NAME=${SERVICE}

WORKDIR /app

COPY --from=builder /app/order-service/package*.json ./order-service/
COPY --from=builder /app/inventory-service/package*.json ./inventory-service/
COPY --from=builder /app/payment-service/package*.json ./payment-service/

RUN npm --prefix order-service ci --omit=dev \
 && npm --prefix inventory-service ci --omit=dev \
 && npm --prefix payment-service ci --omit=dev \
 && npm cache clean --force

COPY --from=builder /app/order-service/dist ./order-service/dist
COPY --from=builder /app/inventory-service/dist ./inventory-service/dist
COPY --from=builder /app/payment-service/dist ./payment-service/dist

EXPOSE 4001 4002 4003

CMD ["sh", "-c", "exec npm --prefix \"${SERVICE_NAME}\" start"]
