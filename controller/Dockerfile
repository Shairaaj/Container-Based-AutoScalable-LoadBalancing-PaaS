FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY controller.js .

EXPOSE 4000

CMD ["node", "controller.js"]
