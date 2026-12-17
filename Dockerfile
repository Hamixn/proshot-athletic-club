FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN npm run build \
  && mkdir -p dist/assets \
  && cp -r assets/* dist/assets/ \
  && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["node", "--experimental-strip-types", "server/index.ts"]
