FROM node:18-bullseye-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install && touch node_modules/.install-stamp

COPY . .
RUN chmod +x docker-entrypoint.sh

ENV EXPO_NO_TELEMETRY=1

EXPOSE 19000 19001 19002 8081

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npx", "expo", "start", "--lan", "--port", "8081"]
