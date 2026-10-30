# MiniPaaS — Scalable Application Deployment and Auto-Scaling Simulation

A lightweight, locally hosted **Platform as a Service (PaaS) simulation** built using Docker, Node.js, Nginx, and Prometheus. MiniPaaS demonstrates how application containers can be monitored, scaled automatically based on CPU utilization, and load-balanced without relying on a cloud provider.

The project simulates selected capabilities of platforms such as Microsoft Azure App Service using a local development machine.

## Overview

Traditional application deployment often requires developers to manage application instances, monitor resource usage, and distribute incoming requests. Cloud platforms automate many of these tasks.

**MiniPaaS demonstrates these concepts locally** through containerization, CPU-based auto-scaling, reverse-proxy load balancing, and health monitoring.

The system runs on a local machine using Docker and WSL Ubuntu, making it suitable for learning, experimentation, and demonstration.

## Features

- **Containerized Applications:** Package and run Node.js applications using Docker.
- **Automatic Scaling:** Automatically create or remove application containers according to average application-container CPU utilization.
- **Load Balancing:** Distribute incoming HTTP requests across running application instances using Nginx.
- **Dynamic Nginx Configuration:** Update the Nginx upstream configuration when application instances are added or removed.
- **CPU Monitoring:** Retrieve application-container CPU utilization using the Docker API.
- **Prometheus Monitoring:** Expose application metrics and collect them using Prometheus.
- **Health Monitoring:** Periodically discover running application containers and check their `/health` endpoints.
- **Controlled Load Testing:** Generate CPU load through a dedicated endpoint to demonstrate automatic scaling.

## Technology Stack

| Component | Technology |
|---|---|
| Application Backend | Node.js, Express.js |
| Containerization | Docker |
| Container Management | Docker Engine API, Dockerode |
| Load Balancer | Nginx |
| Monitoring | Prometheus |
| Application Metrics | prom-client |
| Health Monitoring | Node.js, Dockerode |
| Development Environment | WSL Ubuntu, Visual Studio Code |

## Architecture

```text
                  ┌───────────────────┐
                  │       Client      │
                  └─────────┬─────────┘
                            │
                            ▼
                  ┌───────────────────┐
                  │       Nginx       │
                  │   Load Balancer   │
                  └─────────┬─────────┘
                            │
                   ┌────────┴────────┐
                   ▼                 ▼
          ┌────────────────┐ ┌────────────────┐
          │  Application 1 │ │  Application 2 │
          │   Node.js      │ │   Node.js      │
          │   Docker       │ │   Docker       │
          └────────┬───────┘ └───────┬────────┘
                   └────────┬────────┘
                            │
                   ┌────────▼────────┐
                   │   Docker Engine │
                   └────────┬────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
    ┌───────────────────┐       ┌───────────────────┐
    │  Node.js          │       │  Prometheus       │
    │  Auto-Scaler      │       │  Metrics          │
    │                   │       │  Collection       │
    └───────────────────┘       └───────────────────┘

              ┌───────────────────────┐
              │  Dynamic Health       │
              │  Checker              │
              └───────────────────────┘
```

All application containers run on the same underlying Docker host. This project demonstrates container-level scaling, not distribution across multiple physical machines or cloud instances.

## How It Works

### 1. Application Deployment

The Node.js application is packaged into a Docker image and launched as a container.

Each instance exposes endpoints for application responses, health checks, metrics, and controlled CPU load testing.

### 2. CPU Monitoring

The Node.js controller communicates with Docker through Dockerode and the Docker Engine API.

It retrieves CPU statistics for running application containers and calculates their average CPU utilization.

### 3. Automatic Scaling

The auto-scaler periodically evaluates average CPU utilization and the number of running application instances.

| Condition | Action |
|---|---|
| Average CPU utilization exceeds 70% | Scale up |
| Average CPU utilization falls below 20% | Scale down |
| Maximum instance count reached | Prevent further scale-up |
| Minimum instance count reached | Prevent further scale-down |

The current configuration maintains a minimum of one instance and a maximum of three instances.

A cooldown period helps prevent immediate scale-down following scale-up.

**Note:** Scaling decisions use average CPU utilization across the application containers, rather than selecting a separate physical machine based on its available resources.

### 4. Load Balancing

Nginx acts as a reverse proxy and distributes incoming requests across the running application instances.

When the auto-scaler creates or removes an instance, the controller updates the Nginx upstream configuration and reloads Nginx.

This allows Nginx to route requests to the currently configured application instances.

### 5. Health Monitoring

The health checker periodically discovers running application containers and sends requests to their `/health` endpoints.

It reports the discovered instance count and the health status of each reachable application.

### 6. Prometheus Monitoring

The application exposes metrics through the `/metrics` endpoint using `prom-client`.

Prometheus periodically scrapes the configured application metrics endpoint for monitoring and analysis.

## Project Structure

```text
MiniPaaS/
├── app/
│   ├── server.js
│   ├── package.json
│   ├── package-lock.json
│   ├── Dockerfile
│   └── .dockerignore
│
├── controller/
│   ├── controller.js
│   ├── package.json
│   ├── package-lock.json
│   └── Dockerfile
│
├── health-checker/
│   ├── health-checker.js
│   ├── package.json
│   ├── package-lock.json
│   └── Dockerfile
│
├── nginx/
│   └── nginx.conf
│
├── prometheus/
│   └── prometheus.yml
│
└── README.md
```

## Setup and Execution

### Prerequisites

- Windows with WSL2 and Ubuntu, or a compatible Linux environment
- Docker Engine access through Docker Desktop or a native Docker installation
- Node.js and npm
- Basic familiarity with Docker containers and networking

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd MiniPaaS
```

Replace `<YOUR_GITHUB_REPOSITORY_URL>` with your repository URL.

### 2. Create the Docker Network

```bash
docker network create minipaas-network
```

If the network already exists, this step can be skipped.

### 3. Build the Application Image

```bash
cd app
docker build -t minipaas-app:v3 .
```

Return to the project root:

```bash
cd ..
```

### 4. Start the First Application Instance

```bash
docker run -d \
  --name minipaas-app-1 \
  --network minipaas-network \
  -p 3000:3000 \
  -e INSTANCE_ID=app-1 \
  minipaas-app:v3
```

### 5. Start Nginx

From the `nginx` directory, run:

```bash
docker run -d \
  --name minipaas-nginx \
  --network minipaas-network \
  -p 80:80 \
  -v "$(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro" \
  nginx:alpine
```

Ensure the Nginx configuration references the application container by its Docker network name.

### 6. Start Prometheus

From the `prometheus` directory:

```bash
docker run -d \
  --name minipaas-prometheus \
  --network minipaas-network \
  -p 9090:9090 \
  -v "$(pwd)/prometheus.yml:/etc/prometheus/prometheus.yml:ro" \
  prom/prometheus
```

### 7. Start the Controller

Build the controller image from the `controller` directory:

```bash
docker build -t minipaas-controller:v9 .
```

Start the controller from the project root:

```bash
docker run -d \
  --name minipaas-controller \
  --network minipaas-network \
  -p 4000:4000 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$(pwd)/nginx:/nginx" \
  minipaas-controller:v9
```

The Docker socket gives the controller access to Docker container-management operations. **Only run this controller in a trusted local development environment**, because access to the Docker socket grants substantial control over the host's containers.

### 8. Start the Health Checker

Build and start the health checker from its directory:

```bash
cd health-checker
docker build -t minipaas-health-checker:v2 .
```

```bash
docker run -d \
  --name minipaas-health-checker \
  --network minipaas-network \
  -v /var/run/docker.sock:/var/run/docker.sock \
  minipaas-health-checker:v2
```

Return to the project root:

```bash
cd ..
```

**Important:** The commands above describe the current project configuration and image tags. If you have changed the image versions or configuration files, use the corresponding versions from your working environment.

## Testing and Demonstration

### Test 1: Application Health

```bash
curl http://localhost:3000/health
```

Example response:

```json
{
  "status": "healthy",
  "instance": "app-1"
}
```

### Test 2: Access Through Nginx

```bash
curl http://localhost
```

The response identifies the application instance that handled the request.

### Test 3: Monitor CPU Utilization

```bash
curl http://localhost:4000/cpu
```

The controller returns its calculated average application-container CPU utilization.

### Test 4: Trigger Automatic Scaling

```bash
curl "http://localhost:3000/cpu-test?ms=10000"
```

This endpoint generates CPU load for up to ten seconds, allowing the controller to evaluate whether scale-up is required.

Monitor the controller logs:

```bash
docker logs -f minipaas-controller
```

Example output:

```text
[AUTO-SCALER] CPU: 103.94% | Instances: 1
[AUTO-SCALER] High CPU detected. Scaling UP...
[AUTO-SCALER] Creating minipaas-app-2
[AUTO-SCALER] minipaas-app-2 started
Nginx configuration updated
Nginx reloaded
```

Actual CPU readings and scaling decisions depend on the machine and workload.

### Test 5: Verify Load Balancing

```bash
for i in {1..10}; do
  curl -s http://localhost
  echo
done
```

When both application instances are running and registered in Nginx, responses should identify both `app-1` and `app-2`.

### Test 6: Inspect Running Containers

```bash
docker ps
```

This displays the currently running application instances and supporting services.

## Mapping to Cloud Platform Concepts

MiniPaaS is an educational simulation of selected cloud platform capabilities.

| Cloud Platform Concept | MiniPaaS Implementation |
|---|---|
| Application hosting | Docker containers |
| Application instances | Node.js containers |
| Load balancing | Nginx |
| Automatic scaling | Node.js controller |
| Container management | Docker Engine API |
| Application metrics | `prom-client` |
| Metrics collection | Prometheus |
| Health checks | Node.js health checker |
| Infrastructure | Local machine running Docker |

## Limitations

MiniPaaS focuses on demonstrating core PaaS concepts in a local environment.

- All application containers run on one underlying machine.
- Scaling decisions use average application-container CPU utilization.
- CPU utilization and performance depend on the local machine and its available resources.
- The health checker monitors running instances but does not provide complete automatic recovery of failed containers.
- Prometheus uses the currently configured scrape targets; dynamic discovery of all application instances is not implemented.
- A graphical React dashboard and a user-facing deployment interface are not included.
- The system is an educational prototype, not a production-ready cloud hosting platform.

These limitations define the scope of the project rather than preventing it from demonstrating its implemented features.

## Learning Outcomes

This project provides practical experience with:

- Containerization and Docker networking
- Reverse proxies and load balancing
- CPU-based scaling decisions
- Docker Engine API integration using Node.js
- Dynamic Nginx configuration
- Application health endpoints
- Prometheus metrics collection
- Cloud platform architecture and infrastructure automation

## Conclusion

MiniPaaS demonstrates how core application-hosting capabilities can be implemented using open-source technologies on a local machine.

By combining Docker, Node.js, Nginx, and Prometheus, the project provides a working simulation of application container management, CPU-based auto-scaling, dynamic load balancing, and health monitoring.

It serves as a practical foundation for understanding the architecture and operational principles behind modern Platform as a Service solutions.

---

**Project:** MiniPaaS — Scalable Application Deployment and Auto-Scaling Simulation  
**Category:** Cloud Computing / Platform as a Service  
**Environment:** Local machine with Docker and WSL Ubuntu
