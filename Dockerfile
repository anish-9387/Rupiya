FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/frontend/out ./frontend/out
COPY package.json tsconfig.json ./
COPY backend ./backend
COPY shared ./shared
COPY database ./database
USER node
COPY .env.example ./
CMD ["npm", "start"]
