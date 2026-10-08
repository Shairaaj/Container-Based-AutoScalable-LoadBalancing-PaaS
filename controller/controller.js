const express = require("express");
const axios = require("axios");
const Docker = require("dockerode");

const app = express();

app.use(express.json());

const PORT = 4000;

const PROMETHEUS_URL = "http://minipaas-prometheus:9090";

const docker = new Docker({
    socketPath: "/var/run/docker.sock"
});

const COOLDOWN_MS = 30000;
let lastScaleTime = 0;
const APP_IMAGE = "minipaas-app:v2";
const NETWORK = "minipaas-network";

const MIN_INSTANCES = 1;
const MAX_INSTANCES = 3;

async function updateNginx() {

    const containers = await docker.listContainers({
        all: false
    });

    const apps = containers.filter(container =>
        container.Names[0].includes("minipaas-app")
    );

    let upstreamServers = "";

    apps.forEach(container => {

        const containerName = container.Names[0].replace("/", "");

        upstreamServers +=
            `        server ${containerName}:3000;\n`;
    });

    const nginxConfig = `
events {}

http {

    upstream minipaas_apps {
${upstreamServers}
    }

    server {

        listen 80;

        location / {

            proxy_pass http://minipaas_apps;

            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;

        }
    }
}
`;

    const fs = require("fs");

    fs.writeFileSync(
        "/nginx/nginx.conf",
        nginxConfig
    );

    console.log("Nginx configuration updated");

    const nginxContainer = docker.getContainer(
        "minipaas-nginx"
    );

    await nginxContainer.kill({
        signal: "SIGHUP"
    });

    console.log("Nginx reloaded");
}

async function getAverageCPU() {
    const containers = await docker.listContainers({
        all: false
    });

    const appContainers = containers.filter(container =>
        container.Names[0].includes("minipaas-app-")
    );

    if (appContainers.length === 0) {
        return 0;
    }

    let totalCPU = 0;

    for (const containerInfo of appContainers) {

        const container = docker.getContainer(containerInfo.Id);

        const stats = await container.stats({
            stream: false
        });

        const cpuDelta =
            stats.cpu_stats.cpu_usage.total_usage -
            stats.precpu_stats.cpu_usage.total_usage;

        const systemDelta =
            stats.cpu_stats.system_cpu_usage -
            stats.precpu_stats.system_cpu_usage;

        const onlineCPUs =
            stats.cpu_stats.online_cpus || 1;

        let cpuPercent = 0;

        if (systemDelta > 0 && cpuDelta > 0) {
            cpuPercent =
                (cpuDelta / systemDelta) *
                onlineCPUs *
                100;
        }

        console.log(
            `${containerInfo.Names[0]} CPU: ${cpuPercent.toFixed(2)}%`
        );

        totalCPU += cpuPercent;
    }

    return totalCPU / appContainers.length;
}

let scalingInProgress = false;

async function autoScale() {
    if (scalingInProgress) {
        return;
    }

    try {
        const cpu = await getAverageCPU();

        const containers = await docker.listContainers({
            all: false
        });

        const apps = containers.filter(container =>
            container.Names[0].includes("minipaas-app-")
        );

        const instanceCount = apps.length;
        const now = Date.now();

        if (now - lastScaleTime < COOLDOWN_MS) {
            console.log("[AUTO-SCALER] Cooldown active.");
            return;
        }

        console.log(
            `[AUTO-SCALER] CPU: ${cpu.toFixed(2)}% | Instances: ${instanceCount}`
        );

        // Scale UP
        if (cpu > 70 && instanceCount < MAX_INSTANCES) {

            console.log("[AUTO-SCALER] High CPU detected. Scaling UP...");

            scalingInProgress = true;

            await scaleUp();
            lastScaleTime = Date.now();

            scalingInProgress = false;
        }

        // Scale DOWN
        else if (cpu < 20 && instanceCount > MIN_INSTANCES) {

            console.log("[AUTO-SCALER] Low CPU detected. Scaling DOWN...");

            scalingInProgress = true;

            await scaleDown();
            lastScaleTime = Date.now();
            
            scalingInProgress = false;
        }

    } catch (error) {
        scalingInProgress = false;

        console.error(
            "[AUTO-SCALER ERROR]",
            error.message
        );
    }
}

// Home
app.get("/", (req, res) => {
    res.json({
        service: "MiniPaaS Auto-Scaler",
        status: "running"
    });
});

app.get("/cpu", async (req, res) => {

    try {

        const cpu = await getAverageCPU();

        res.json({
            cpu: cpu,
            percentage: (cpu * 100).toFixed(2) + "%"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Test Docker connection
app.get("/docker-test", async (req, res) => {

    try {

        const containers = await docker.listContainers({
            all: false
        });

        const apps = containers
            .filter(container =>
                container.Names[0].includes("minipaas-app")
            )
            .map(container => ({
                name: container.Names[0],
                image: container.Image,
                status: container.Status
            }));

        res.json({
            success: true,
            runningApps: apps.length,
            containers: apps
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.post("/update-nginx", async (req, res) => {
    try {
        await updateNginx();

        res.json({
            success: true,
            message: "Nginx updated successfully"
        });

    } catch (error) {
        console.error("Nginx update error:", error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Scale DOWN - Function to remove the highest-numbered application instance
async function scaleDown() {

    const containers = await docker.listContainers({
        all: false
    });

    const apps = containers.filter(container =>
        container.Names[0].includes("minipaas-app-")
    );

    if (apps.length <= MIN_INSTANCES) {
        console.log("[AUTO-SCALER] Minimum instances reached.");
        return;
    }

    // Remove the highest-numbered instance first
    apps.sort((a, b) => {
        const aNum = parseInt(
            a.Names[0].match(/minipaas-app-(\d+)/)[1]
        );

        const bNum = parseInt(
            b.Names[0].match(/minipaas-app-(\d+)/)[1]
        );

        return bNum - aNum;
    });

    const containerName =
        apps[0].Names[0].replace("/", "");

    console.log(
        `[AUTO-SCALER] Removing ${containerName}`
    );

    const container =
        docker.getContainer(containerName);

    await container.stop();

    await container.remove();

    console.log(
        `[AUTO-SCALER] ${containerName} removed`
    );

    await updateNginx();
}

// Scale UP - Function to create a new application instance
async function scaleUp() {

    const containers = await docker.listContainers({
        all: false
    });

    const apps = containers.filter(container =>
        container.Names[0].includes("minipaas-app-")
    );

    const instanceCount = apps.length;

    if (instanceCount >= MAX_INSTANCES) {
        console.log("[AUTO-SCALER] Maximum instances reached.");
        return;
    }

    const nextInstance = instanceCount + 1;

    const containerName = `minipaas-app-${nextInstance}`;

    console.log(
        `[AUTO-SCALER] Creating ${containerName}`
    );

    const container = await docker.createContainer({
        name: containerName,

        Image: APP_IMAGE,

        Env: [
            `INSTANCE_ID=app-${nextInstance}`
        ],

        ExposedPorts: {
            "3000/tcp": {}
        },

        HostConfig: {
            NetworkMode: NETWORK
        },

        NetworkingConfig: {
            EndpointsConfig: {
                [NETWORK]: {}
            }
        }
    });

    await container.start();

    console.log(
        `[AUTO-SCALER] ${containerName} started`
    );

    await updateNginx();
}

// Scale UP - Route to manually scale up the application instances
app.post("/scale-up", async (req, res) => {

    try {

        await scaleUp();

        res.json({
            success: true,
            message: "Scale-up completed"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Scale DOWN - Route to manually scale down the application instances
app.post("/scale-down", async (req, res) => {

    try {

        await scaleDown();

        res.json({
            success: true,
            message: "Scale-down completed"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

setInterval(autoScale, 10000);

app.listen(PORT, "0.0.0.0", () => {

    console.log(`Auto-Scaler running on port ${PORT}`);

});