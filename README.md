# Presidency Campus Navigator

A React + Vite PWA starter for a DSA project based on Presidency University's campus map and the distances supplied by the project owner.

## Features in this starter

- Explore, Places, DSA Lab and Settings tabs
- Light/dark theme toggle
- Campus locations and supplied distance edges
- Weighted undirected graph using an adjacency list
- Dijkstra's shortest-path algorithm with a custom Min Heap
- Step-by-step DSA demonstration (visited nodes, tentative distances and priority queue)
- Google Maps JavaScript API integration centered on the official campus map location
- Browser geolocation permission flow
- PWA manifest and service-worker setup

## Run locally

1. Install Node.js (LTS).
2. Extract this project.
3. Open the folder in VS Code.
4. Run:

   ```bash
   npm install
   ```

5. Copy `.env.example` to `.env.local`.
6. Add your Google Maps JavaScript API key to `VITE_GOOGLE_MAPS_API_KEY`.
7. Run:

   ```bash
   npm run dev
   ```

8. Open the local URL printed by Vite.

## Google Maps setup

The official Presidency University contact page identifies the campus as Rajanukunte, Yelahanka, Bengaluru, Karnataka 560119. Its embedded Google Map centers at approximately **13.171381, 77.533798**. This starter uses that campus center.

To enable the live map:
- Create/select a Google Cloud project.
- Enable **Maps JavaScript API**.
- Create an API key.
- Restrict the key to Maps JavaScript API and your development/production website referrers.
- Add the key to `.env.local`.

Google Maps Platform may require billing to be enabled. Google also documents a Maps Demo Key for eligible prototyping use. Check current pricing and terms before deployment.

## Important mapping limitation

The distance list supplied for this project defines graph edges and weights, but it does not provide latitude/longitude coordinates for each building, junction or road bend. Therefore:
- Dijkstra routing and the DSA demonstration work on the supplied graph.
- The Google map opens at the university's official campus location.
- Individual campus markers and a geographically accurate route polyline are intentionally not fabricated.

For real Google Maps route overlays, collect GPS coordinates for every graph node (especially road intersections), then add them to `src/data/campusLocations.js`. A route must follow walkable campus roads, not straight lines through buildings or lawns.

## Data notes

All provided distances are stored as undirected edges. The supplied measurements are treated as project data, not independently surveyed values. The sequence D Block → E Block → F Block → L Block → S Block → U Block → R Block → Q Block → P Block → N Block → K Block → J Block → H Block is preserved as supplied.

The input list does not explicitly include a direct edge for every pair of locations. Do not invent missing links; verify campus connectivity before using this for real navigation.

## Suggested next step

Survey GPS coordinates for:
1. Main Gate, Gate 2, Student Parking, Bus Boarding Point and Bus Point 2
2. Fountain and every road junction
3. Hostel Mess, HR Block, Library, DSA, MBA/SOM Block and Auditorium
4. Sports courts and academic blocks

Add the coordinates to the location data and then render campus markers and route polylines on Google Maps.
