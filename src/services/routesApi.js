
const isProduction = import.meta.env.PROD;
const API_BASE_URL = isProduction ? "" : (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000");

export async function getWalkingRoute(origin, destination) {
  const response = await fetch(`${API_BASE_URL}/api/walking-route`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      origin,
      destination,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Unable to calculate walking route");
  }

  return data;
}

export async function buildCampusGraph(locations) {
  const response = await fetch(
    `${API_BASE_URL}/api/build-campus-graph`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ locations }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to build campus graph");
  }

  return data;
}

export async function getCampusGraph() {
  const response = await fetch(`${API_BASE_URL}/api/campus-graph`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to load campus graph");
  }

  return data;
}

