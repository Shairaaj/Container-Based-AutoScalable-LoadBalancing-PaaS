FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

COPY health-checker.js .

CMD ["node", "health-checker.js"]