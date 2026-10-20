FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci --omit=dev --workspace @raktsetu/server
COPY server/src ./server/src
EXPOSE 5000
CMD ["node", "server/src/index.js"]
