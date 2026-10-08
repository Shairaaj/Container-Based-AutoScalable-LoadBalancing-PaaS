const express = require("express");
const os = require("os");
const client = require("prom-client");

const app = express();

const register = new client.Registry();

client.collectDefaultMetrics({
    register: register
});

const PORT = 3000;
const INSTANCE_ID = process.env.INSTANCE_ID || "unknown";

app.get("/", (req, res) => {
    res.json({
        message: "Hello from MiniPaaS!",
        instance: INSTANCE_ID,
        hostname: os.hostname(),
        timestamp: new Date().toISOString()
    });
});

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "healthy",
        instance: INSTANCE_ID
    });
});

app.get("/metrics", async (req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
});

app.get("/cpu-test", (req, res) => {
    const duration = Math.min(
        parseInt(req.query.ms) || 5000,
        10000
    );

    const start = Date.now();

    while (Date.now() - start < duration) {
        // Busy wait to simulate CPU load
    }

    res.json({
        message: "CPU test completed",
        duration: duration,
        instance: INSTANCE_ID
    });
});

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});