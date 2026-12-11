FROM node:22-slim
WORKDIR /app/api
COPY api/package*.json ./
RUN npm ci --omit=dev
COPY api/src ./src
COPY web /app/web
USER node
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["node", "src/server.js"]
