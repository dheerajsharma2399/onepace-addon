FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/

EXPOSE 7000

ENV NODE_ENV=production
ENV PORT=7000

CMD ["node", "src/server.js"]
