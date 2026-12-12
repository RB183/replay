FROM node:20-alpine AS deps

WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:20-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_ORDER_SERVICE_URL=http://localhost:4001
ARG NEXT_PUBLIC_INVENTORY_SERVICE_URL=http://localhost:4002
ARG NEXT_PUBLIC_PAYMENT_SERVICE_URL=http://localhost:4003

ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_ORDER_SERVICE_URL=${NEXT_PUBLIC_ORDER_SERVICE_URL}
ENV NEXT_PUBLIC_INVENTORY_SERVICE_URL=${NEXT_PUBLIC_INVENTORY_SERVICE_URL}
ENV NEXT_PUBLIC_PAYMENT_SERVICE_URL=${NEXT_PUBLIC_PAYMENT_SERVICE_URL}

RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/next.config.js ./
COPY --from=builder /app/.next ./.next

EXPOSE 3000

CMD ["npm", "start"]
