FROM node:22-alpine
WORKDIR /app
# No PORT here: Railway injects its own PORT at runtime; without one the server uses 5173 (docker compose).
ENV NODE_ENV=production HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.mjs ./
COPY public ./public
USER node
EXPOSE 5173
CMD ["node", "server.mjs"]
