const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const VALHALLA_URL = "https://valhalla1.openstreetmap.de/route";
const GRAPH_PATH = path.join(__dirname, "..", "server", "campus-graph.json");
const GRAPH_PROGRESS_PATH = path.join(__dirname, "..", "server", "campus-graph-progress.json");

const REQUEST_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 30000;

let graphBuildInProgress = false;
let graphProgress = {
    status: "idle",
    processed: 0,
    total: 0,
    successful: 0,
    failed: 0
};

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function saveJson(filePath, data) {
    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(temporaryPath, filePath);
}

function getEdgeKey(from, to) {
    return `${from}-${to}`;
}

function validateLocation(location) {
    const latitude = Number(location.lat);
    const longitude = Number(location.lng ?? location.lon);
    return (
        location.id !== undefined &&
        location.id !== null &&
        String(location.id).trim() !== "" &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}

async function calculateWalkingRoute(origin, destination) {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
        controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(VALHALLA_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
                locations: [
                    {
                        lat: Number(origin.lat),
                        lon: Number(origin.lng ?? origin.lon),
                        type: "break"
                    },
                    {
                        lat: Number(destination.lat),
                        lon: Number(destination.lng ?? destination.lon),
                        type: "break"
                    }
                ],
                costing: "pedestrian",
                units: "kilometers"
            })
        });

        const data = await response.json();

        if (!response.ok || data.trip?.status !== 0) {
            throw new Error(
                data.error ||
                data.trip?.status_message ||
                `Valhalla request failed (${response.status})`
            );
        }

        const summary = data.trip.summary;

        if (
            origin.id !== destination.id &&
            (!summary || summary.length <= 0)
        ) {
            throw new Error(
                `Invalid zero-distance route between ${origin.id} and ${destination.id}`
            )
        }

        if (
            !summary ||
            !Number.isFinite(summary.length) ||
            !Number.isFinite(summary.time)
        ) {
            throw new Error("Valhalla returned an invalid route summary.");
        }

        return {
            distanceMeters: Math.round(summary.length * 1000),
            durationSeconds: summary.time,
            distanceKm: summary.length,
            shape: data.trip.legs?.[0]?.shape || null
        };

    } catch (error) {
        if (error.name === "AbortError") {
            throw new Error("Valhalla request timed out.");
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

app.get("/", (req, res) => {
    res.json({
        message: "Presidency Campus Navigator Backend is running!",
        routingEngine: "OpenStreetMap + Valhalla",
        costing: "pedestrian",
        graphGeneration: graphProgress.status
    });
});

app.post("/api/walking-route", async (req, res) => {
    try {
        const { origin, destination } = req.body;

        if (
            !origin ||
            !destination ||
            !validateLocation({ id: "origin", ...origin }) ||
            !validateLocation({ id: "destination", ...destination })
        ) {
            return res.status(400).json({
                error: "Valid origin and destination coordinates are required."
            });
        }

        const route = await calculateWalkingRoute(origin, destination);
        res.json(route);

    } catch (error) {
        console.error("Walking route error:", error.message);
        res.status(500).json({
            error: error.message || "Failed to calculate walking route."
        });
    }
});

app.post("/api/build-campus-graph", async (req, res) => {
    if (graphBuildInProgress) {
        return res.status(409).json({
            error: "Campus graph generation is already running."
        });
    }

    const { locations } = req.body;

    if (!Array.isArray(locations) || locations.length < 2) {
        return res.status(400).json({
            error: "At least two campus locations are required."
        });
    }

    const validLocations = locations.every(validateLocation);
    if (!validLocations) {
        return res.status(400).json({
            error: "Every location must have a valid ID, latitude and longitude."
        });
    }

    const locationIds = locations.map(location => String(location.id));
    if (new Set(locationIds).size !== locations.length) {
        return res.status(400).json({
            error: "Every campus location must have a unique ID."
        });
    }

    if (process.env.VERCEL === "1") {
        return res.status(403).json({
            error: "Graph generation is disabled on Vercel. The campus graph is pre-generated and deployed with the function. Run graph generation locally during development.",
            hint: "Use the local development server to generate the graph, then commit server/campus-graph.json to the repository."
        });
    }

    graphBuildInProgress = true;

    try {
        const totalPossibleEdges = locations.length * (locations.length - 1) / 2;

        const signature = JSON.stringify(
            locations.map(location => ({
                id: String(location.id),
                lat: Number(location.lat),
                lng: Number(location.lng ?? location.lon)
            }))
        );

        let savedData = null;
        if (fs.existsSync(GRAPH_PROGRESS_PATH)) {
            try {
                const previousData = JSON.parse(fs.readFileSync(GRAPH_PROGRESS_PATH, "utf8"));
                if (previousData.signature === signature && Array.isArray(previousData.edges)) {
                    savedData = previousData;
                }
            } catch (error) {
                console.error("Could not read saved progress:", error.message);
            }
        }

        const edges = savedData?.edges || [];
        const validIds = new Set(locationIds);
        const edgeKeys = new Set();

        const validEdges = edges.filter(edge => {
            const from = String(edge.from);
            const to = String(edge.to);
            const key = getEdgeKey(from, to);
            if (
                !validIds.has(from) ||
                !validIds.has(to) ||
                from === to ||
                edgeKeys.has(key) ||
                !Number.isFinite(Number(edge.distanceMeters)) ||
                Number(edge.distanceMeters) <= 0
            ) {
                return false;
            }
            edgeKeys.add(key);
            return true;
        });

        edges.length = 0;
        edges.push(...validEdges);

        const failedPairs = [];
        let processed = 0;

        graphProgress = {
            status: "running",
            processed: 0,
            total: totalPossibleEdges,
            successful: edges.length,
            failed: 0
        };

        function saveProgress() {
            const progressData = { signature, totalLocations: locations.length, totalPossibleEdges, edges, failedPairs };
            saveJson(GRAPH_PROGRESS_PATH, progressData);
        }

        saveProgress();

        const indoorConnections = [
            { from: "11", to: "13", distanceMeters: 30 },
            { from: "11", to: "29", distanceMeters: 40 },
            { from: "11", to: "30", distanceMeters: 100 },
            { from: "13", to: "29", distanceMeters: 30 },
            { from: "13", to: "30", distanceMeters: 110 },
            { from: "29", to: "30", distanceMeters: 80 }
        ];

        for (const connection of indoorConnections) {
            const key = getEdgeKey(connection.from, connection.to);
            if (edgeKeys.has(key)) continue;
            edges.push({
                from: connection.from,
                to: connection.to,
                distanceMeters: connection.distanceMeters,
                shape: null,
                source: "manually-verified-indoor"
            });
            edgeKeys.add(key);
        }

        saveProgress();
        console.log(`Added indoor connections. Total edges: ${edges.length}`);
        console.log("\nCampus graph generation started.");
        console.log(`Locations: ${locations.length}`);
        console.log(`Possible connections: ${totalPossibleEdges}`);
        console.log(`Previously saved connections: ${edges.length}`);

        for (let i = 0; i < locations.length - 1; i++) {
            const origin = locations[i];
            for (let j = i + 1; j < locations.length; j++) {
                const destination = locations[j];
                const key = getEdgeKey(String(origin.id), String(destination.id));

                if (edgeKeys.has(key)) {
                    processed++;
                    graphProgress = { status: "running", processed, total: totalPossibleEdges, successful: edges.length, failed: failedPairs.length };
                    continue;
                }

                try {
                    const route = await calculateWalkingRoute(origin, destination);
                    const edge = {
                        from: String(origin.id),
                        to: String(destination.id),
                        distanceMeters: route.distanceMeters,
                        durationSeconds: route.durationSeconds,
                        shape: route.shape
                    };
                    edges.push(edge);
                    edgeKeys.add(key);
                } catch (error) {
                    const failedPair = {
                        from: String(origin.id),
                        to: String(destination.id),
                        fromName: origin.name || String(origin.id),
                        toName: destination.name || String(destination.id),
                        reason: error.message
                    };
                    failedPairs.push(failedPair);
                    console.error(`Failed: ${origin.name || origin.id} → ${destination.name || destination.id}: ${error.message}`);
                }

                processed++;
                graphProgress = { status: "running", processed, total: totalPossibleEdges, successful: edges.length, failed: failedPairs.length };
                saveProgress();
                console.log(`Progress: ${processed}/${totalPossibleEdges} | Successful: ${edges.length} | Failed: ${failedPairs.length}`);
                await delay(REQUEST_DELAY_MS);
            }
        }

        const graph = {
            totalLocations: locations.length,
            totalPossibleEdges,
            successfulEdges: edges.length,
            failedEdges: failedPairs.length,
            edges,
            failedPairs
        };

        saveJson(GRAPH_PATH, graph);

        graphProgress = {
            status: "complete",
            processed: totalPossibleEdges,
            total: totalPossibleEdges,
            successful: edges.length,
            failed: failedPairs.length
        };

        console.log("\nCampus graph generation finished.");
        console.log(`Successful connections: ${edges.length}`);
        console.log(`Failed connections: ${failedPairs.length}`);

        res.json({
            message: "Campus graph generation completed.",
            ...graphProgress,
            totalLocations: graph.totalLocations,
            totalPossibleEdges: graph.totalPossibleEdges,
            successfulEdges: graph.successfulEdges,
            failedEdges: graph.failedEdges,
            savedTo: "server/campus-graph.json"
        });

    } catch (error) {
        console.error("Graph generation error:", error);
        graphProgress = { ...graphProgress, status: "error" };
        res.status(500).json({
            error: error.message || "Failed to generate campus graph.",
            progress: graphProgress
        });
    } finally {
        graphBuildInProgress = false;
    }
});

app.get("/api/build-campus-graph/progress", (req, res) => {
    res.json(graphProgress);
});

app.get("/api/campus-graph", (req, res) => {
    try {
        if (!fs.existsSync(GRAPH_PATH)) {
            return res.status(404).json({
                error: "Campus graph has not been generated yet."
            });
        }
        const graphData = JSON.parse(fs.readFileSync(GRAPH_PATH, "utf8"));
        res.json(graphData);
    } catch (error) {
        console.error("Loading campus graph error:", error.message);
        res.status(500).json({
            error: "Unable to load campus graph."
        });
    }
});

module.exports = app;