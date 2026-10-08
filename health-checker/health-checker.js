const Docker = require("dockerode");

const docker = new Docker({
    socketPath: "/var/run/docker.sock"
});

const NETWORK = "minipaas-network";
const CHECK_INTERVAL = 5000;

async function checkContainer(containerInfo) {

    const containerName =
        containerInfo.Names[0].replace("/", "");

    try {

        const container =
            docker.getContainer(containerInfo.Id);

        const result = await container.inspect();

        const networks =
            result.NetworkSettings.Networks;

        if (!networks[NETWORK]) {
            return;
        }

        const response = await fetch(
            `http://${containerName}:3000/health`
        );

        const data = await response.json();

        if (response.ok) {

            console.log(
                `[HEALTHY] ${containerName}`,
                data
            );

        } else {

            console.log(
                `[UNHEALTHY] ${containerName}`,
                data
            );
        }

    } catch (error) {

        console.log(
            `[DOWN] ${containerName}:`,
            error.message
        );
    }
}

async function checkHealth() {

    try {

        const containers =
            await docker.listContainers({
                all: false
            });

        const apps =
            containers.filter(container =>
                container.Names[0].includes("minipaas-app-")
            );

        console.log(
            `[HEALTH CHECK] Found ${apps.length} app instance(s)`
        );

        for (const app of apps) {

            await checkContainer(app);

        }

    } catch (error) {

        console.error(
            "[HEALTH CHECKER ERROR]",
            error.message
        );
    }
}

console.log("MiniPaaS Dynamic Health Checker started");

checkHealth();

setInterval(
    checkHealth,
    CHECK_INTERVAL
);