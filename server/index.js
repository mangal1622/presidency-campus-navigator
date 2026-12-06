
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const PORT = process.env.PORT || 5000;

const VALHALLA_URL =
    "https://valhalla1.openstreetmap.de/route";

const GRAPH_PATH = path.join(
    __dirname,
    "campus-graph.json"
);

const GRAPH_PROGRESS_PATH = path.join(
    __dirname,
    "campus-graph-progress.json"
);

const REQUEST_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 30000;

// --------------------------------------------------
// GRAPH GENERATION STATE
// --------------------------------------------------

let graphBuildInProgress = false;

let graphProgress = {
    status: "idle",
    processed: 0,
    total: 0,
    successful: 0,
    failed: 0
};

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Save JSON safely using a temporary file.
// This reduces the risk of losing the progress file
// if the server stops while writing.

function saveJson(filePath, data) {
    const temporaryPath = `${filePath}.tmp`;

    fs.writeFileSync(
        temporaryPath,
        JSON.stringify(data, null, 2),
        "utf8"
    );

    fs.renameSync(temporaryPath, filePath);
}

// Generate a consistent identifier for an edge.

function getEdgeKey(from, to) {
    return `${from}-${to}`;
}

// Validate campus coordinates.

function validateLocation(location) {
    const latitude = Number(location.lat);
    const longitude = Number(
        location.lng ?? location.lon
    );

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

// Export the Express app for Vercel
module.exports = app;

// --------------------------------------------------
// VALHALLA WALKING ROUTE
// --------------------------------------------------

async function calculateWalkingRoute(origin, destination) {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(VALHALLA_URL, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            signal: controller.signal,

            body: JSON.stringify({
                locations: [
                    {
                        lat: Number(origin.lat),
                        lon: Number(
                            origin.lng ?? origin.lon
                        ),
                        type: "break"
                    },
                    {
                        lat: Number(destination.lat),
                        lon: Number(
                            destination.lng ?? destination.lon
                        ),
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

        // Reject invalid zero-distance routes between distinct locations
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
            throw new Error(
                "Valhalla returned an invalid route summary."
            );
        }

        return {
            distanceMeters: Math.round(
                summary.length * 1000
            ),

            durationSeconds: summary.time,

            distanceKm: summary.length,

            shape: data.trip.legs?.[0]?.shape || null
        };

    } catch (error) {
        if (error.name === "AbortError") {
            throw new Error(
                "Valhalla request timed out."
            );
        }

        throw error;

    } finally {
        clearTimeout(timeout);
    }
}

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get("/", (req, res) => {
    res.json({
        message:
            "Presidency Campus Navigator Backend is running!",

        routingEngine: "OpenStreetMap + Valhalla",

        costing: "pedestrian",

        graphGeneration: graphProgress.status
    });
});

// --------------------------------------------------
// SINGLE WALKING ROUTE API
// --------------------------------------------------

app.post("/api/walking-route", async (req, res) => {
    try {
        const { origin, destination } = req.body;

        if (
            !origin ||
            !destination ||
            !validateLocation({
                id: "origin",
                ...origin
            }) ||
            !validateLocation({
                id: "destination",
                ...destination
            })
        ) {
            return res.status(400).json({
                error:
                    "Valid origin and destination coordinates are required."
            });
        }

        const route = await calculateWalkingRoute(
            origin,
            destination
        );

        res.json(route);

    } catch (error) {
        console.error(
            "Walking route error:",
            error.message
        );

        res.status(500).json({
            error:
                error.message ||
                "Failed to calculate walking route."
        });
    }
});

// --------------------------------------------------
// BUILD COMPLETE CAMPUS GRAPH
// --------------------------------------------------

app.post("/api/build-campus-graph", async (req, res) => {

    // Prevent simultaneous graph generation.

    if (graphBuildInProgress) {
        return res.status(409).json({
            error:
                "Campus graph generation is already running."
        });
    }

    const { locations } = req.body;

    // Validate input.

    if (
        !Array.isArray(locations) ||
        locations.length < 2
    ) {
        return res.status(400).json({
            error:
                "At least two campus locations are required."
        });
    }

    const validLocations = locations.every(
        validateLocation
    );

    if (!validLocations) {
        return res.status(400).json({
            error:
                "Every location must have a valid ID, latitude and longitude."
        });
    }

    const locationIds = locations.map(
        location => String(location.id)
    );

    if (
        new Set(locationIds).size !== locations.length
    ) {
        return res.status(400).json({
            error:
                "Every campus location must have a unique ID."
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
        // Total unique connections in an undirected graph:
        // n * (n - 1) / 2

        const totalPossibleEdges =
            locations.length *
            (locations.length - 1) / 2;

        // Create a signature for this exact location set.

        const signature = JSON.stringify(
            locations.map(location => ({
                id: String(location.id),
                lat: Number(location.lat),
                lng: Number(
                    location.lng ?? location.lon
                )
            }))
        );

        // --------------------------------------------------
        // LOAD PREVIOUSLY SAVED PROGRESS
        // --------------------------------------------------

        let savedData = null;

        if (fs.existsSync(GRAPH_PROGRESS_PATH)) {
            try {
                const previousData = JSON.parse(
                    fs.readFileSync(
                        GRAPH_PROGRESS_PATH,
                        "utf8"
                    )
                );

                if (
                    previousData.signature === signature &&
                    Array.isArray(previousData.edges)
                ) {
                    savedData = previousData;
                }

            } catch (error) {
                console.error(
                    "Could not read saved progress:",
                    error.message
                );
            }
        }

        // Reuse previously successful connections.

        const edges = savedData?.edges || [];

        // Only keep edges that belong to this location set
        // and have valid, unique endpoint pairs.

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

        // Failed connections from this run.
        // Missing edges are attempted again automatically.

        const failedPairs = [];

        let processed = 0;

        graphProgress = {
            status: "running",
            processed: 0,
            total: totalPossibleEdges,
            successful: edges.length,
            failed: 0
        };

        // --------------------------------------------------
        // SAVE PROGRESS
        // --------------------------------------------------

        function saveProgress() {
            const progressData = {
                signature,

                totalLocations: locations.length,

                totalPossibleEdges,

                edges,

                failedPairs
            };

            saveJson(
                GRAPH_PROGRESS_PATH,
                progressData
            );
        }

        // Save existing successful routes immediately.

        saveProgress();

        // --------------------------------------------------
        // ADD MANUALLY VERIFIED INDOOR CONNECTIONS
        // --------------------------------------------------

        const indoorConnections = [
            { from: "11", to: "13", distanceMeters: 30 },
            { from: "11", to: "29", distanceMeters: 40 },
            { from: "11", to: "30", distanceMeters: 100 },
            { from: "13", to: "29", distanceMeters: 30 },
            { from: "13", to: "30", distanceMeters: 110 },
            { from: "29", to: "30", distanceMeters: 80 }
        ];

        for (const connection of indoorConnections) {
            const key = getEdgeKey(
                connection.from,
                connection.to
            );

            // Avoid duplicate connections.
            if (edgeKeys.has(key)) {
                continue;
            }

            edges.push({
                from: connection.from,
                to: connection.to,
                distanceMeters: connection.distanceMeters,
                shape: null,
                source: "manually-verified-indoor"
            });

            edgeKeys.add(key);
        }

        // Save graph progress with indoor connections included.
        saveProgress();

        console.log(
            `Added indoor connections. Total edges: ${edges.length}`
        );

        console.log("\nCampus graph generation started.");

        console.log(
            `Locations: ${locations.length}`
        );

        console.log(
            `Possible connections: ${totalPossibleEdges}`
        );

        console.log(
            `Previously saved connections: ${edges.length}`
        );

        // --------------------------------------------------
        // CALCULATE ALL UNIQUE PAIRS
        // --------------------------------------------------

        for (
            let i = 0;
            i < locations.length - 1;
            i++
        ) {
            const origin = locations[i];

            for (
                let j = i + 1;
                j < locations.length;
                j++
            ) {
                const destination = locations[j];

                const key = getEdgeKey(
                    String(origin.id),
                    String(destination.id)
                );

                // ------------------------------------------
                // REUSE EXISTING SUCCESSFUL ROUTES
                // ------------------------------------------

                if (edgeKeys.has(key)) {
                    processed++;

                    graphProgress = {
                        status: "running",
                        processed,
                        total: totalPossibleEdges,
                        successful: edges.length,
                        failed: failedPairs.length
                    };

                    continue;
                }

                // ------------------------------------------
                // REQUEST NEW WALKING ROUTE
                // ------------------------------------------

                try {
                    const route = await calculateWalkingRoute(
                        origin,
                        destination
                    );

                    const edge = {
                        from: String(origin.id),

                        to: String(destination.id),

                        distanceMeters:
                            route.distanceMeters,

                        durationSeconds:
                            route.durationSeconds,

                        shape: route.shape
                    };

                    edges.push(edge);

                    edgeKeys.add(key);

                } catch (error) {
                    const failedPair = {
                        from: String(origin.id),
                        to: String(destination.id),

                        fromName:
                            origin.name || String(origin.id),

                        toName:
                            destination.name || String(destination.id),

                        reason: error.message
                    };

                    failedPairs.push(failedPair);

                    console.error(
                        `Failed: ${origin.name || origin.id} → ` +
                        `${destination.name || destination.id}: ` +
                        error.message
                    );
                }

                processed++;

                // ------------------------------------------
                // UPDATE PROGRESS
                // ------------------------------------------

                graphProgress = {
                    status: "running",
                    processed,
                    total: totalPossibleEdges,
                    successful: edges.length,
                    failed: failedPairs.length
                };

                // Save after every attempted connection.

                saveProgress();

                console.log(
                    `Progress: ${processed}/${totalPossibleEdges} | ` +
                    `Successful: ${edges.length} | ` +
                    `Failed: ${failedPairs.length}`
                );

                // Be considerate of the public Valhalla server.

                await delay(REQUEST_DELAY_MS);
            }
        }

        // --------------------------------------------------
        // SAVE FINAL CAMPUS GRAPH
        // --------------------------------------------------

        const graph = {
            totalLocations: locations.length,

            totalPossibleEdges,

            successfulEdges: edges.length,

            failedEdges: failedPairs.length,

            edges,

            failedPairs
        };

        saveJson(GRAPH_PATH, graph);

        // --------------------------------------------------
        // FINAL PROGRESS
        // --------------------------------------------------

        graphProgress = {
            status: "complete",

            processed: totalPossibleEdges,

            total: totalPossibleEdges,

            successful: edges.length,

            failed: failedPairs.length
        };

        console.log("\nCampus graph generation finished.");

        console.log(
            `Successful connections: ${edges.length}`
        );

        console.log(
            `Failed connections: ${failedPairs.length}`
        );

        // --------------------------------------------------
        // SEND RESPONSE
        // --------------------------------------------------

        res.json({
            message:
                "Campus graph generation completed.",

            ...graphProgress,

            totalLocations: graph.totalLocations,

            totalPossibleEdges:
                graph.totalPossibleEdges,

            successfulEdges:
                graph.successfulEdges,

            failedEdges:
                graph.failedEdges,

            savedTo: "server/campus-graph.json"
        });

    } catch (error) {
        console.error(
            "Graph generation error:",
            error
        );

        graphProgress = {
            ...graphProgress,
            status: "error"
        };

        res.status(500).json({
            error:
                error.message ||
                "Failed to generate campus graph.",

            progress: graphProgress
        });

    } finally {
        graphBuildInProgress = false;
    }
});

// --------------------------------------------------
// GRAPH GENERATION PROGRESS API
// --------------------------------------------------

app.get(
    "/api/build-campus-graph/progress",
    (req, res) => {
        res.json(graphProgress);
    }
);

// --------------------------------------------------
// LOAD GENERATED CAMPUS GRAPH
// --------------------------------------------------

app.get("/api/campus-graph", (req, res) => {
    try {
        if (!fs.existsSync(GRAPH_PATH)) {
            return res.status(404).json({
                error:
                    "Campus graph has not been generated yet."
            });
        }

        const graphData = JSON.parse(
            fs.readFileSync(GRAPH_PATH, "utf8")
        );

        res.json(graphData);

    } catch (error) {
        console.error(
            "Loading campus graph error:",
            error.message
        );

        res.status(500).json({
            error:
                "Unable to load campus graph."
        });
    }
});

// --------------------------------------------------
// START SERVER (local development only)
// --------------------------------------------------

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(
            `Campus Navigator server running on port ${PORT}`
        );

        console.log(
            "Routing engine: OpenStreetMap + Valhalla"
        );

        console.log(
            "Routing mode: Pedestrian"
        );
    });
}
