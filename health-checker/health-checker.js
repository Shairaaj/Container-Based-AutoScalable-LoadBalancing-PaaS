const http = require("http");

const APP_HOST = "minipaas-app-1";
const APP_PORT = 3000;

function checkHealth() {
    const url = `http://${APP_HOST}:${APP_PORT}/health`;

    fetch(url)
        .then(async (response) => {
            const data = await response.json();

            if (response.ok) {
                console.log(
                    `[HEALTHY] ${APP_HOST}:${APP_PORT}`,
                    data
                );
            } else {
                console.log(
                    `[UNHEALTHY] ${APP_HOST}:${APP_PORT}`,
                    data
                );
            }
        })
        .catch((error) => {
            console.log(
                `[DOWN] ${APP_HOST}:${APP_PORT}`,
                error.message
            );
        });
}

console.log("MiniPaaS Health Checker started");

checkHealth();

setInterval(checkHealth, 5000);