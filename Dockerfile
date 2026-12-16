FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src/ ./src/
COPY public/ ./public/
USER node
CMD ["node", "src/worker.js"]
