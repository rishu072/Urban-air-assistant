FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production TRUST_PROXY=1
USER node
EXPOSE 8080
CMD ["node", "server.js"]
