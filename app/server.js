const express = require("express");
const os = require("os");

const app = express();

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

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});