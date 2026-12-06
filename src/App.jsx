
import { useEffect, useMemo, useState, useRef } from 'react'
import {
  MapPin,
  Navigation,
  Search,
  Sun,
  Moon,
  Compass,
  Map as MapIcon,
  GitBranch,
  Settings,
  LocateFixed,
  ArrowUpDown,
  Clock3,
  Route,
  ChevronRight,
  Building2,
  Utensils,
  Dumbbell,
  BookOpen,
  CarFront,
  BusFront,
  ChevronUp,
  ChevronDown
} from 'lucide-react'

import LeafletCampusMap from './components/LeafletCampusMap'
import DSALab from './components/DSALab'
import CustomDropdown from './components/CustomDropdown'
import { useGeolocation } from './hooks/useGeolocation'
import { locations, campusLocations } from './data/campusLocations'
import { Graph } from './algorithms/Graph'
import {
  dijkstra,
  alternativeDijkstra
} from './algorithms/dijkstra'

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const isProduction = import.meta.env.PROD
const API_BASE_URL = isProduction ? '' : (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000')

const tabs = [
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'places', label: 'Places', icon: MapIcon },
  { id: 'dsa', label: 'DSA Lab', icon: GitBranch },
  { id: 'settings', label: 'Settings', icon: Settings }
]

const startOptions = [
  { value: 'My Current Location', label: 'My Current Location' },
  ...locations.map(l => ({ value: l.name, label: l.name }))
]

const endOptions = locations.map(l => ({ value: l.name, label: l.name }))

// --------------------------------------------------
// APP COMPONENT
// --------------------------------------------------


// Decode Valhalla's encoded polyline (precision 6)
function decodeValhallaPolyline(encoded) {
  if (!encoded) return []

  const coordinates = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let result = 0
    let shift = 0
    let byte

    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const deltaLat =
      result & 1 ? ~(result >> 1) : result >> 1

    lat += deltaLat

    result = 0
    shift = 0

    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const deltaLng =
      result & 1 ? ~(result >> 1) : result >> 1

    lng += deltaLng

    coordinates.push({
      lat: lat / 1e6,
      lng: lng / 1e6
    })
  }

  return coordinates
}


function App() {

  // ----------------------------------------------
  // APPLICATION STATE
  // ----------------------------------------------

  const [tab, setTab] = useState('explore')
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme')
      if (saved === 'dark' || saved === 'light') return saved
    }
    return 'light'
  })

  const [start, setStart] = useState('Main Gate')
  const [end, setEnd] = useState('Library')

  const [route, setRoute] = useState(null)
  const [routeCoordinates, setRouteCoordinates] = useState([])
  const [routeRequested, setRouteRequested] = useState(false)
  const [alternateRouteCoordinates, setAlternateRouteCoordinates] = useState([])

  const [campusGraph, setCampusGraph] = useState(null)
  const [campusEdges, setCampusEdges] = useState([])
  const [graphSummary, setGraphSummary] = useState(null)

  const [query, setQuery] = useState('')

  const [navigating, setNavigating] = useState(false)
  const [followUser, setFollowUser] = useState(true)
  const [currentLocationId, setCurrentLocationId] = useState(null)

  const geo = useGeolocation()

  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false)
  const mobileMapRef = useRef(null)
  const desktopMapRef = useRef(null)

  const panelMode = routeRequested || navigating ? (isPanelCollapsed ? 'collapsed' : 'compact') : 'expanded'

  useEffect(() => {
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    if (navigating) {
      geo.startWatch()
    } else {
      geo.stopWatch()
    }
    return () => geo.stopWatch()
  }, [navigating, geo])

  useEffect(() => {
    const timer = setTimeout(() => {
      mobileMapRef.current?.invalidateSize()
      desktopMapRef.current?.invalidateSize()
    }, 300)
    return () => clearTimeout(timer)
  }, [panelMode, isPanelCollapsed])

  // ----------------------------------------------
  // SEARCH AND DIRECTORY
  // ----------------------------------------------

  const filteredPlaces = useMemo(
    () =>
      locations.filter(
        l =>
          l.name.toLowerCase().includes(query.toLowerCase()) ||
          (l.category?.toLowerCase().includes(query.toLowerCase()) ?? false)
      ),
    [query]
  )

  const grouped = useMemo(
    () =>
      filteredPlaces.reduce((acc, item) => {
        acc[item.category] ??= []
        acc[item.category].push(item)
        return acc
      }, {}),
    [filteredPlaces]
  )

  // ----------------------------------------------
  // FIND SHORTEST ROUTE
  // ----------------------------------------------

  function findNearestCampusLocation(lat, lng) {
    if (!lat || !lng) return null
    let nearest = null
    let minDist = Infinity
    for (const loc of locations) {
      const dLat = loc.lat - lat
      const dLng = loc.lng - lng
      const dist = dLat * dLat + dLng * dLng
      if (dist < minDist) {
        minDist = dist
        nearest = loc.name
      }
    }
    return nearest
  }

  async function calculateRoute(startName, endName) {
    setRouteRequested(false)

    console.log('[Route] campusGraph state:', campusGraph ? 'populated' : 'NULL', 'vertices:', campusGraph?.vertices?.()?.length ?? 'N/A')
    console.log('[Route] window.isSecureContext:', typeof window !== 'undefined' ? window.isSecureContext : 'N/A')
    console.log('[Route] location.href:', typeof window !== 'undefined' ? window.location.href : 'N/A')
    if (!campusGraph) {
      alert('Please generate the campus graph first.')
      return
    }

    let effectiveStart = startName

    if (startName === 'My Current Location') {
      let currentPos = geo.position

      if (!currentPos) {
        try {
          currentPos = await geo.getCurrentPosition()
        } catch (err) {
          alert(err.message || 'Failed to get current location. Please enable GPS and try again.')
          return
        }
      }

      effectiveStart = findNearestCampusLocation(currentPos.lat, currentPos.lng)
      if (!effectiveStart) {
        alert('Could not determine nearest campus location.')
        return
      }
      setCurrentLocationId(effectiveStart)
    } else {
      setCurrentLocationId(null)
    }

    if (effectiveStart === endName) {
      alert('Starting point and destination cannot be the same.')
      return
    }

    const result = dijkstra(campusGraph, effectiveStart, endName)
    const alternativeCandidates = alternativeDijkstra(
      campusGraph,
      effectiveStart,
      endName,
      20
    )

    setRoute(result)
    setRouteCoordinates([])
    setAlternateRouteCoordinates([])

    if (!result || !result.path || !Number.isFinite(result.distance)) {
      return
    }

    setRouteRequested(true)

    // Convert a graph path into actual Valhalla route coordinates
    function buildRouteCoordinates(path) {
      const fullPath = []

      for (let i = 0; i < path.length - 1; i++) {
        const from = locations.find(
          location => location.name === path[i]
        )

        const to = locations.find(
          location => location.name === path[i + 1]
        )

        if (!from || !to) continue

        const edge = campusEdges.find(edge =>
          (
            String(edge.from) === String(from.id) &&
            String(edge.to) === String(to.id)
          ) ||
          (
            String(edge.from) === String(to.id) &&
            String(edge.to) === String(from.id)
          )
        )

        const isIndoorConnection =
          edge?.source === 'manually-verified-indoor' && edge.shape === null

        if (isIndoorConnection) {
          let segment = [
            { lat: from.lat, lng: from.lng },
            { lat: to.lat, lng: to.lng }
          ]

          if (String(edge.from) !== String(from.id)) {
            segment.reverse()
          }

          if (fullPath.length > 0 && segment.length > 0) {
            segment.shift()
          }

          fullPath.push(...segment)
        } else if (edge?.shape) {
          let segment = decodeValhallaPolyline(edge.shape)

          if (String(edge.from) !== String(from.id)) {
            segment.reverse()
          }

          if (fullPath.length > 0 && segment.length > 0) {
            segment.shift()
          }

          fullPath.push(...segment)
        } else {
          console.warn(
            `Walking geometry missing for ${from.name} → ${to.name}`
          )
          continue
        }
      }

      if (fullPath.length > 0) {
        const startLocation = locations.find(
          location => location.name === path[0]
        )

        const endLocation = locations.find(
          location => location.name === path[path.length - 1]
        )

        if (startLocation) {
          fullPath.unshift({
            lat: startLocation.lat,
            lng: startLocation.lng
          })
        }

        if (endLocation) {
          fullPath.push({
            lat: endLocation.lat,
            lng: endLocation.lng
          })
        }
      }

      return fullPath
    }

    // Calculate distance from a coordinate to a route segment.
    // A local metre-based projection is sufficient for this small campus area.
    const pointToSegmentDistance = (point, segmentStart, segmentEnd) => {
      const latScale = 111320
      const lngScale = 111320 * Math.cos(
        (point.lat * Math.PI) / 180
      )

      const px = point.lng * lngScale
      const py = point.lat * latScale
      const ax = segmentStart.lng * lngScale
      const ay = segmentStart.lat * latScale
      const bx = segmentEnd.lng * lngScale
      const by = segmentEnd.lat * latScale

      const dx = bx - ax
      const dy = by - ay
      const lengthSquared = dx * dx + dy * dy

      if (lengthSquared === 0) {
        return Math.hypot(px - ax, py - ay)
      }

      const t = Math.max(
        0,
        Math.min(
          1,
          ((px - ax) * dx + (py - ay) * dy) / lengthSquared
        )
      )

      return Math.hypot(
        px - (ax + t * dx),
        py - (ay + t * dy)
      )
    }

    // Measure the proportion of candidate points more than 8 metres
    // away from every segment of the main route.
    const getRouteDifference = (mainPath, candidatePath) => {
      if (mainPath.length < 2 || candidatePath.length < 2) {
        return 0
      }

      const differentPoints = candidatePath.filter(point => {
        let nearestDistance = Infinity

        for (let i = 0; i < mainPath.length - 1; i++) {
          const distance = pointToSegmentDistance(
            point,
            mainPath[i],
            mainPath[i + 1]
          )

          nearestDistance = Math.min(nearestDistance, distance)
        }

        return nearestDistance > 8
      })

      return differentPoints.length / candidatePath.length
    }

    // Main shortest route
    const mainCoordinates = buildRouteCoordinates(result.path)
    setRouteCoordinates(mainCoordinates)

    // Second-shortest alternative route
    // Find an alternative route that uses different walking geometry
    let selectedAlternative = null

    for (const candidate of alternativeCandidates) {
      const candidateCoordinates = buildRouteCoordinates(candidate.path)

      const difference = getRouteDifference(
        mainCoordinates,
        candidateCoordinates
      )

      console.log('Alternative candidate:', candidate.path)
      console.log('Candidate distance:', candidate.distance)
      const edgeBreakdown = candidate.path.slice(0, -1).map((node, index) => {
        const nextNode = candidate.path[index + 1]

        const edge = campusGraph.neighbors(node).find(
          item => item.node === nextNode
        )

        return {
          from: node,
          to: nextNode,
          distance: edge?.weight
        }
      })

      console.log('Candidate edge breakdown:', edgeBreakdown)
      console.log('Geometry difference:', difference)

      // Require at least 20% of points to differ by more than 8 metres
      if (difference >= 0.2) {
        selectedAlternative = {
          ...candidate,
          coordinates: candidateCoordinates
        }
        break
      }
    }

    if (selectedAlternative) {
      setAlternateRouteCoordinates(selectedAlternative.coordinates)

      console.log('Selected alternative:', selectedAlternative.path)
      console.log('Selected alternative distance:', selectedAlternative.distance)
    } else {
      setAlternateRouteCoordinates([])
      console.log('No sufficiently different alternative route found.')
    }

    console.log('Shortest route:', result.path, result.distance)
    console.log('Alternative candidates checked:', alternativeCandidates.length)
    console.log('Selected alternative route:', selectedAlternative?.path ?? null)
  

  }

  function findRoute() {
    setIsPanelCollapsed(false)
    calculateRoute(start, end)
  }

  // ----------------------------------------------
  // SWAP START AND DESTINATION
  // ----------------------------------------------

  function swap() {
    if (start === 'My Current Location' || end === 'My Current Location') {
      return
    }
    setStart(end)
    setEnd(start)
    setRouteRequested(false)
    setRoute(null)
    setRouteCoordinates([])
    setAlternateRouteCoordinates([])
    setIsPanelCollapsed(false)
  }

  function clearRoute() {
    setRouteRequested(false)
    setRoute(null)
    setRouteCoordinates([])
    setAlternateRouteCoordinates([])
    setIsPanelCollapsed(false)
    setNavigating(false)
    setFollowUser(true)
    setCurrentLocationId(null)
  }

  function editRoute() {
    setRouteRequested(false)
    setIsPanelCollapsed(false)
    setNavigating(false)
    setFollowUser(true)
  }

  // ----------------------------------------------
  // LOCATION CATEGORY ICONS
  // ----------------------------------------------

  const iconFor = category => {
    if (category === 'Food') return Utensils
    if (category === 'Sports') return Dumbbell
    if (category === 'Facilities') return BookOpen
    if (category === 'Parking') return CarFront
    if (category === 'Entry & Transport') return BusFront

    return Building2
  }

  // ----------------------------------------------
  // LOAD GENERATED GRAPH INTO REACT
  // ----------------------------------------------

  async function loadCampusGraph() {

    const url = `${API_BASE_URL}/api/campus-graph`
    console.log('[Graph] Loading from:', url)
    console.log('[Graph] API_BASE_URL:', API_BASE_URL)

    const graphResponse = await fetch(url)

    console.log('[Graph] Response status:', graphResponse.status)

    if (!graphResponse.ok) {
      const errorText = await graphResponse.text()
      console.error('[Graph] Response error:', errorText)
      throw new Error('Unable to load the generated campus graph.')
    }

    const graphData = await graphResponse.json()

    console.log('[Graph] Locations received:', graphData.totalLocations)
    console.log('[Graph] Edges received:', graphData.edges?.length ?? 0)

    const newGraph = new Graph()

    setCampusEdges(graphData.edges)

    // Add all campus locations as vertices.

    locations.forEach(location => {
      newGraph.addVertex(location.name)
    })

    // Add successful Valhalla routes as weighted edges.

    let addedEdges = 0
    graphData.edges.forEach(edge => {

      const from = locations.find(
        location => String(location.id) === String(edge.from)
      )

      const to = locations.find(
        location => String(location.id) === String(edge.to)
      )

      if (from && to) {
        newGraph.addEdge(
          from.name,
          to.name,
          edge.distanceMeters
        )
        addedEdges++
      } else {
        console.warn('[Graph] Edge skipped - missing location:', edge.from, '->', edge.to)
      }
    })

    setCampusGraph(newGraph)

    setGraphSummary({
      totalLocations: graphData.totalLocations,
      totalPossibleEdges: graphData.totalPossibleEdges,
      successfulEdges: graphData.successfulEdges,
      failedEdges: graphData.failedEdges
    })

    setRoute(null)

    console.log('[Graph] Campus graph loaded successfully!')
    console.log('[Graph] Total vertices in Graph:', newGraph.vertices().length)
    console.log('[Graph] Edges added to Graph:', addedEdges)
    console.log('[Graph] campusGraph state set:', !!newGraph)

    return graphData
  }

  // ----------------------------------------------
  // LOAD SAVED GRAPH WHEN APP STARTS
  // ----------------------------------------------

  useEffect(() => {
    async function initializeCampusGraph() {
      try {
        await loadCampusGraph()
        console.log('Saved campus graph loaded on startup.')
      } catch (error) {
        console.log(
          'No saved campus graph found. Generate it once from Explore.',
          error.message
        )
      }
    }

    initializeCampusGraph()
  }, [])

  // ----------------------------------------------
  // USER INTERFACE
  // ----------------------------------------------

  return (
    <div className={`app ${theme} ${isPanelCollapsed ? 'panel-collapsed' : ''}`}>

      {/* ==========================================
          UPPER PANEL - Collapsible (Header + Route Controls)
      ========================================== */}
      <div className="upper-panel">

        {/* ==========================================
            DESKTOP TOP NAVIGATION
        ========================================== */}

        <header className="top-nav">
        <div className="top-nav-left">
          <div className="brand">
            <div className="brand-mark">
              <Navigation size={21} />
            </div>
            <div>
              <strong>Presidency</strong>
              <span>CAMPUS NAVIGATOR</span>
            </div>
          </div>

          <nav className="top-nav-tabs" role="tablist">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={`top-nav-tab ${tab === id ? 'active' : ''}`}
                onClick={() => setTab(id)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {id === 'dsa' && <span className="nav-tag">LAB</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="top-nav-right">
          <button
            className="theme-toggle"
            onClick={() =>
              setTheme(t =>
                t === 'light' ? 'dark' : 'light'
              )
            }
          >
            <span>
              {theme === 'light'
                ? <Moon size={17} />
                : <Sun size={17} />
              }
              {theme === 'light'
                ? 'Dark appearance'
                : 'Light appearance'
              }
            </span>
            <span className="toggle-track">
              <i />
            </span>
          </button>
        </div>
      </header>

{/* ==========================================
      MOBILE TOP CONTROLS - Explore Tab (Location Fields Only)
========================================== */}

      {tab === 'explore' && (
        <div className={`mobile-explore-controls ${panelMode}`} role="region" aria-label="Route controls">
          <div className="mobile-explore-content">
            <div className="mobile-location-fields">
              <div className="mobile-location-field">
                <span className="field-dot start-dot" />
                <CustomDropdown
                  value={start}
                  onChange={value => {
                    setStart(value)
                    setRouteRequested(false)
                    setRoute(null)
                    setRouteCoordinates([])
                    setAlternateRouteCoordinates([])
                  }}
                  options={startOptions}
                  label="STARTING POINT"
                  ariaLabel="Select starting point"
                  disabled={false}
                  className="mobile-dropdown"
                />
              </div>

              <button
                className="swap-btn"
                onClick={swap}
                aria-label="Swap start and destination"
                disabled={start === 'My Current Location' || end === 'My Current Location'}
                style={{ opacity: start === 'My Current Location' || end === 'My Current Location' ? 0.4 : 1, cursor: start === 'My Current Location' || end === 'My Current Location' ? 'not-allowed' : 'pointer' }}
              >
                <ArrowUpDown size={17} />
              </button>

              <div className="mobile-location-field">
                <span className="field-dot end-dot" />
                <CustomDropdown
                  value={end}
                  onChange={value => {
                    setEnd(value)
                    setRouteRequested(false)
                    setRoute(null)
                    setRouteCoordinates([])
                    setAlternateRouteCoordinates([])
                  }}
                  options={endOptions}
                  label="DESTINATION"
                  ariaLabel="Select destination"
                  disabled={false}
                  className="mobile-dropdown"
                />
              </div>
            </div>

            <div className="mobile-action-buttons">
              <button
                className="btn btn-primary find-btn mobile-find-btn"
                onClick={findRoute}
              >
                <Route size={16} />
                Find shortest route
              </button>

              {navigating && geo.position && (
                <div className="mobile-nav-controls">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setFollowUser(!followUser)}
                  >
                    {followUser ? <Navigation size={14} /> : <Navigation size={14} />}
                    {followUser ? 'Stop Following' : 'Follow Me'}
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={() => { setNavigating(false); setIsPanelCollapsed(false); }}
                  >
                    <Navigation size={14} />
                    Stop Navigation
                  </button>
                </div>
              )}

            </div>

            {routeRequested && route && (
              <div className="mobile-route-summary">
                <div className="route-summary-top">
                  <div>
                    <span className="eyebrow">ACTIVE ROUTE</span>
                    <div className="route-distance">
                      {Math.round(route.distance)} <small>metres</small>
                    </div>
                  </div>
                  <div className="route-badge"><Route size={16} /></div>
                </div>
                <div className="route-estimate-compact">
                  <Clock3 size={12} />
                  Approx. {Math.max(1, Math.ceil(route.distance / 80))} min walk
                </div>
                <div className="mobile-route-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={editRoute}
                    aria-label="Edit route"
                  >
                    <Route size={14} />
                    Edit Route
                  </button>
                  {!navigating && (
                    <button
                      className="btn btn-primary mobile-nav-start"
                      onClick={async () => {
                        if (geo.position) {
                          setNavigating(true)
                        } else {
                          try {
                            await geo.getCurrentPosition()
                            setNavigating(true)
                          } catch (err) {
                            // Error is already set in geo hook
                          }
                        }
                      }}
                    >
                      <Navigation size={14} />
                      Start Navigation
                    </button>
                  )}
                </div>
              </div>
            )}

            {geo.error && !geo.loading && !geo.watching && (
              <div className="geo-error">{geo.error}</div>
            )}
          </div>
        </div>
      )}
      </div>
      {/* ==========================================
          END UPPER PANEL
      ========================================== */}

      {/* ==========================================
          PANEL TOGGLE BUTTON - Outside upper panel, repositioned by state
      ========================================== */}
      <button
        className={`panel-toggle-btn ${isPanelCollapsed ? 'collapsed' : ''}`}
        onClick={() => setIsPanelCollapsed(prev => !prev)}
        aria-label={isPanelCollapsed ? 'Expand route panel' : 'Collapse route panel'}
        aria-pressed={isPanelCollapsed}
      >
        {isPanelCollapsed ? (
          <>
            <ChevronDown size={12} className="toggle-icon" />
            <span className="toggle-text">Show panel</span>
          </>
        ) : (
          <>
            <ChevronUp size={12} className="toggle-icon" />
            <span className="toggle-text">Hide panel</span>
          </>
        )}
      </button>

      {/* ==========================================
          MAIN CONTENT
      ========================================== */}

      <main className="main">

        {/* ========================================
            EXPLORE TAB
        ======================================== */}

        {tab === 'explore' && (

          <div className="explore-layout">

            {/* DESKTOP SIDEBAR PANEL */}
            <section className="explore-panel desktop-only">

              <div className="page-heading compact">

                <div>
                  <div className="eyebrow">
                    YOUR UNIVERSITY, YOUR MAP
                  </div>

                  <h1>Where to next?</h1>

                  <p>
                    Find the shortest way around campus.
                  </p>
                </div>

              </div>

              {/* ROUTE SEARCH */}

              <div className="search-card">

                <div className="location-field">

                  <span className="field-dot start-dot" />

                  <CustomDropdown
                    value={start}
                    onChange={value => {
                      setStart(value)
                      setRouteRequested(false)
                      setRoute(null)
                      setRouteCoordinates([])
                      setAlternateRouteCoordinates([])
                    }}
                    options={startOptions}
                    label="STARTING POINT"
                    ariaLabel="Select starting point"
                    className="desktop-dropdown"
                  />

                </div>

                <button
                  className="swap-btn"
                  onClick={swap}
                  aria-label="Swap start and destination"
                  disabled={start === 'My Current Location' || end === 'My Current Location'}
                  style={{ opacity: start === 'My Current Location' || end === 'My Current Location' ? 0.4 : 1, cursor: start === 'My Current Location' || end === 'My Current Location' ? 'not-allowed' : 'pointer' }}
                >
                  <ArrowUpDown size={17} />
                </button>

                <div className="location-field">

                  <span className="field-dot end-dot" />

                  <CustomDropdown
                    value={end}
                    onChange={value => {
                      setEnd(value)
                      setRouteRequested(false)
                      setRoute(null)
                      setRouteCoordinates([])
                      setAlternateRouteCoordinates([])
                    }}
                    options={endOptions}
                    label="DESTINATION"
                    ariaLabel="Select destination"
                    className="desktop-dropdown"
                  />

                </div>

                <div className="desktop-action-buttons">

                  <button
                    className="btn btn-primary find-btn"
                    onClick={findRoute}
                  >
                    <Route size={17} />
                    Find shortest route
                  </button>

                  {navigating && geo.position && (
                    <div className="desktop-nav-controls">
                      <button
                        className="btn btn-secondary"
                        onClick={() => setFollowUser(!followUser)}
                      >
                        <Navigation size={14} />
                        {followUser ? 'Stop Following' : 'Follow Me'}
                      </button>

                      <button
                        className="btn btn-danger"
                        onClick={() => {
                          setNavigating(false)
                          setIsPanelCollapsed(false)
                        }}
                      >
                        <Navigation size={14} />
                        Stop Navigation
                      </button>
                    </div>
                  )}

                  {!navigating && routeRequested && route && (
                    <button
                      className="btn btn-primary desktop-nav-start"
                      onClick={async () => {
                        if (geo.position) {
                          setNavigating(true)
                        } else {
                          try {
                            await geo.getCurrentPosition()
                            setNavigating(true)
                          } catch (err) {
                            // Error is already set in geo hook
                          }
                        }
                      }}
                    >
                      <Navigation size={14} />
                      Start Navigation
                    </button>
                  )}

                </div>

                {geo.error && !geo.loading && !geo.watching && (
                  <div className="geo-error">{geo.error}</div>
                )}

              </div>

              {/* ROUTE RESULT */}

              {route && (

                <div className="route-result panel">

                  {Number.isFinite(route.distance) ? (

                    <>

                      <div className="route-result-top">

                        <div>

                          <span className="eyebrow">
                            SHORTEST WALKING ROUTE
                          </span>

                          <h2>
                            {Math.round(route.distance)}
                            {' '}
                            <small>metres</small>
                          </h2>

                        </div>

                        <div className="route-badge">
                          <Route size={18} />
                        </div>

                      </div>

                      <div className="route-path">

                        {route.path.map((name, i) => (

                          <div
                            className="path-stop"
                            key={`${name}-${i}`}
                          >

                            <span
                              className={`path-marker ${
                                i === 0
                                  ? 'first'
                                  : i === route.path.length - 1
                                    ? 'last'
                                    : ''
                              }`}
                            />

                            <span>{name}</span>

                            {i < route.path.length - 1 && (
                              <small>↓</small>
                            )}

                          </div>

                        ))}

                      </div>

                      <div className="estimate">

                        <Clock3 size={15} />

                        Approx. {Math.max(
                          1,
                          Math.ceil(route.distance / 80)
                        )} min walk

                        <span>·</span>

                        {route.path.length - 1} graph segments

</div>

                      <div className="desktop-route-actions">
                        <button
                          className="btn btn-secondary"
                          onClick={editRoute}
                          aria-label="Edit route"
                        >
                          <Route size={14} />
                          Edit Route
                        </button>
                      </div>

                    </>

                    ) : (

                      <p className="muted">
                        No route found in the current campus graph.
                      </p>

                    )}

                  </div>

                )}

              {/* POPULAR PLACES */}

              <div className="quick-section">

                <div className="section-head">

                  <h3>Popular places</h3>

                  <button onClick={() => setTab('places')}>
                    View all <ChevronRight size={14} />
                  </button>

                </div>

                <div className="quick-grid">

                  {[
                    'Library',
                    'Fountain',
                    'Hostel Mess',
                    'Auditorium'
                  ].map(name => {

                    const loc = locations.find(
                      l => l.name === name
                    )

                    if (!loc) return null

                    const Icon = iconFor(loc.category)

                    return (

                      <button
                        className="quick-place"
                        key={name}
                        onClick={() => {
                          if (!start) {
                            alert('Please select a starting point first.')
                            return
                          }
                          setEnd(name)
                          setRouteRequested(false)
                          setRoute(null)
                          setRouteCoordinates([])
                          setAlternateRouteCoordinates([])
                          calculateRoute(start, name)
                        }}
                      >

                        <span className="quick-icon">
                          <Icon size={17} />
                        </span>

                        <span>{name}</span>

                        <ChevronRight size={14} />

                      </button>

                    )

                  })}

                </div>

              </div>

            </section>

            {/* MOBILE MAP ONLY PANEL */}
            <section className={`map-section mobile-only ${isPanelCollapsed ? 'panel-collapsed' : ''}`}>
              <div className="map-shell">
                <LeafletCampusMap
                  ref={mobileMapRef}
                  position={geo.position}
                  routeCoordinates={routeCoordinates}
                  alternateRouteCoordinates={alternateRouteCoordinates}
                  startLocation={routeRequested ? locations.find(location => location.name === start) : null}
                  endLocation={routeRequested ? locations.find(location => location.name === end) : null}
                  navigating={navigating}
                  followUser={followUser}
                />
              </div>
            </section>

            {/* DESKTOP MAP SECTION */}
            <section className="map-section desktop-only">

              <div className="map-toolbar">

                <div>
                  <strong>Campus map</strong>
                  <span>Rajanukunte · Yelahanka</span>
                </div>

                <a
                  href="https://www.openstreetmap.org/search?query=Presidency%20University%20Rajanukunte%20Bengaluru"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in OpenStreetMap
                  <ChevronRight size={14} />
                </a>

              </div>

              <LeafletCampusMap
                ref={desktopMapRef}
                position={geo.position}
                routeCoordinates={routeCoordinates}
                alternateRouteCoordinates={alternateRouteCoordinates}
                startLocation={routeRequested ? locations.find(location => location.name === start) : null}
                endLocation={routeRequested ? locations.find(location => location.name === end) : null}
                navigating={navigating}
                followUser={followUser}
              />

              <div className="map-legend">

                <span>
                  <i className="legend-blue" />
                  Your location
                </span>

                <span>
                  <i className="legend-red" />
                  Campus destination
                </span>

                <span className="map-legend-note">
                  Building pins appear after GPS survey
                </span>

              </div>

            </section>

          </div>

        )}

        {/* ========================================
            PLACES TAB
        ======================================== */}

        {tab === 'places' && (
          <>
            {/* MOBILE: Simple card list with search */}
            <div className="mobile-only places-mobile">
              <div className="mobile-places-controls">
                <div className="mobile-search-bar">
                  <Search size={18} />
                  <input
                    placeholder="Search places or categories…"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="places-mobile-grid">
                {filteredPlaces.map(item => {
                  const Icon = iconFor(item.category)
                  return (
                    <button
                      className="directory-item places-mobile-item"
                      key={item.id}
                      onClick={() => {
                        if (!start) {
                          alert('Please select a starting point first.')
                          return
                        }
                        setEnd(item.name)
                        setTab('explore')
                        setRouteRequested(false)
                        setRoute(null)
                        setRouteCoordinates([])
                        setAlternateRouteCoordinates([])
                        calculateRoute(start, item.name)
                      }}
                    >
                      <span className="directory-icon">
                        <Icon size={18} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>{item.category}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )
                })}
                {filteredPlaces.length === 0 && (
                  <div className="no-results">No places found</div>
                )}
              </div>
            </div>

            {/* DESKTOP: Full-width responsive grid with search */}
            <div className="desktop-only places-desktop">
              <div className="places-desktop-search">
                <div className="directory-search">
                  <Search size={18} />
                  <input
                    placeholder="Search places or categories…"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="places-desktop-grid">
                {filteredPlaces.map(item => {
                  const Icon = iconFor(item.category)
                  return (
                    <button
                      className="directory-item places-desktop-item"
                      key={item.id}
                      onClick={() => {
                        if (!start) {
                          alert('Please select a starting point first.')
                          return
                        }
                        setEnd(item.name)
                        setTab('explore')
                        setRouteRequested(false)
                        setRoute(null)
                        setRouteCoordinates([])
                        setAlternateRouteCoordinates([])
                        calculateRoute(start, item.name)
                      }}
                    >
                      <span className="directory-icon">
                        <Icon size={18} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>{item.category}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )
                })}
                {filteredPlaces.length === 0 && (
                  <div className="no-results">No places found</div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ========================================
            DSA LAB TAB
        ======================================== */}

        {tab === 'dsa' && (
          <div className="dsa-lab-container">
            <div className="desktop-only dsa-desktop">
              <DSALab />
            </div>
            <div className="mobile-only dsa-mobile">
              <DSALab />
            </div>
          </div>
        )}

        {/* ========================================
            SETTINGS TAB
        ======================================== */}

        {tab === 'settings' && (
          <>
            {/* MOBILE: Stack panels vertically */}
            <div className="mobile-only settings-mobile">
              <div className="page-content settings-mobile-content">

                <div className="page-heading">

                  <div>

                    <div className="eyebrow">
                      PREFERENCES
                    </div>

                    <h1>Settings</h1>

                    <p>
                      Manage your campus navigation experience.
                    </p>

                  </div>

                  <div className="heading-icon">
                    <Settings size={22} />
                  </div>

                </div>

                {/* APPEARANCE */}

                <section className="panel settings-row">

                  <div>
                    <strong>Appearance</strong>
                    <p>Choose the interface theme.</p>
                  </div>

                  <button
                    className="btn btn-secondary"
                    onClick={() =>
                      setTheme(t =>
                        t === 'light' ? 'dark' : 'light'
                      )
                    }
                  >

                    {theme === 'light'
                      ? <Moon size={16} />
                      : <Sun size={16} />
                    }

                    Switch to {theme === 'light'
                      ? 'dark'
                      : 'light'
                    }

                  </button>

                </section>

                {/* GPS PERMISSION */}

                <section className="panel settings-row">

                  <div>

                    <strong>Location permission</strong>

                    <p>
                      {geo.position
                        ? 'Location has been received for this session.'
                        : 'Location is requested only when you tap Locate me.'
                      }
                    </p>

                  </div>

                  <button
                    className="btn btn-secondary"
                    onClick={geo.locate}
                    disabled={geo.loading}
                  >

                    <LocateFixed size={16} />

                    {geo.loading
                      ? 'Locating…'
                      : 'Test GPS'
                    }

                  </button>

                </section>

                {/* PROJECT INFORMATION */}

                <section className="panel">

                  <div className="panel-title">
                    About this project
                  </div>

                  <p className="muted">
                    Presidency Campus Navigator is a DSA learning project. It models campus locations as vertices and real pedestrian walking distances as weighted, undirected edges. Dijkstra's algorithm with a Min Heap finds the shortest route in the generated campus graph.
                  </p>

                  <div className="about-stats">

                    <span>
                      <strong>{locations.length}</strong>
                      <small>LOCATIONS</small>
                    </span>

                    <span>
                      <strong>
                        {graphSummary
                          ? graphSummary.successfulEdges
                          : '—'
                        }
                      </strong>
                      <small>ROUTES</small>
                    </span>

                    <span>
                      <strong>Dijkstra</strong>
                      <small>ALGORITHM</small>
                    </span>

                  </div>

                </section>

                {/* GRAPH STATUS */}

                <section className="panel">

                  <div className="panel-title">
                    Campus graph status
                  </div>

                  <p className="muted">

                    {campusGraph
                      ? 'The generated campus graph is loaded and ready for shortest-path calculations.'
                      : 'The campus graph has not been loaded yet. Generate it from the Explore tab.'
                    }

                  </p>

                  {graphSummary && (

                    <div className="about-stats">

                      <span>
                        <strong>
                          {graphSummary.totalPossibleEdges}
                        </strong>
                        <small>POSSIBLE EDGES</small>
                      </span>

                      <span>
                        <strong>
                          {graphSummary.successfulEdges}
                        </strong>
                        <small>SUCCESSFUL</small>
                      </span>

                      <span>
                        <strong>
                          {graphSummary.failedEdges}
                        </strong>
                        <small>FAILED</small>
                      </span>

                    </div>

                  )}

                </section>

              </div>
            </div>

            {/* DESKTOP: Full-width two-column layout */}
            <div className="desktop-only settings-desktop">
              <div className="page-content settings-desktop-content">

                <div className="page-heading">

                  <div>

                    <div className="eyebrow">
                      PREFERENCES
                    </div>

                    <h1>Settings</h1>

                    <p>
                      Manage your campus navigation experience.
                    </p>

                  </div>

                  <div className="heading-icon">
                    <Settings size={22} />
                  </div>

                </div>

                <div className="settings-desktop-grid">

                  {/* APPEARANCE */}

                  <section className="panel settings-row">

                    <div>
                      <strong>Appearance</strong>
                      <p>Choose the interface theme.</p>
                    </div>

                    <button
                      className="btn btn-secondary"
                      onClick={() =>
                        setTheme(t =>
                          t === 'light' ? 'dark' : 'light'
                        )
                      }
                    >

                      {theme === 'light'
                        ? <Moon size={16} />
                        : <Sun size={16} />
                      }

                      Switch to {theme === 'light'
                        ? 'dark'
                        : 'light'
                      }

                    </button>

                  </section>

                  {/* GPS PERMISSION */}

                  <section className="panel settings-row">

                    <div>

                      <strong>Location permission</strong>

                      <p>
                        {geo.position
                          ? 'Location has been received for this session.'
                          : 'Location is requested only when you tap Locate me.'
                        }
                      </p>

                    </div>

                    <button
                      className="btn btn-secondary"
                      onClick={geo.locate}
                      disabled={geo.loading}
                    >

                      <LocateFixed size={16} />

                      {geo.loading
                        ? 'Locating…'
                        : 'Test GPS'
                      }

                    </button>

                  </section>

                  {/* PROJECT INFORMATION */}

                  <section className="panel">

                    <div className="panel-title">
                      About this project
                    </div>

                    <p className="muted">
                      Presidency Campus Navigator is a DSA learning project. It models campus locations as vertices and real pedestrian walking distances as weighted, undirected edges. Dijkstra's algorithm with a Min Heap finds the shortest route in the generated campus graph.
                    </p>

                    <div className="about-stats">

                      <span>
                        <strong>{locations.length}</strong>
                        <small>LOCATIONS</small>
                      </span>

                      <span>
                        <strong>
                          {graphSummary
                            ? graphSummary.successfulEdges
                            : '—'
                          }
                        </strong>
                        <small>ROUTES</small>
                      </span>

                      <span>
                        <strong>Dijkstra</strong>
                        <small>ALGORITHM</small>
                      </span>

                    </div>

                  </section>

                  {/* GRAPH STATUS */}

                  <section className="panel">

                    <div className="panel-title">
                      Campus graph status
                    </div>

                    <p className="muted">

                      {campusGraph
                        ? 'The generated campus graph is loaded and ready for shortest-path calculations.'
                        : 'The campus graph has not been loaded yet. Generate it from the Explore tab.'
                      }

                    </p>

                    {graphSummary && (

                      <div className="about-stats">

                        <span>
                          <strong>
                            {graphSummary.totalPossibleEdges}
                          </strong>
                          <small>POSSIBLE EDGES</small>
                        </span>

                        <span>
                          <strong>
                            {graphSummary.successfulEdges}
                          </strong>
                          <small>SUCCESSFUL</small>
                        </span>

                        <span>
                          <strong>
                            {graphSummary.failedEdges}
                          </strong>
                          <small>FAILED</small>
                        </span>

                      </div>

                    )}

                  </section>

                </div>

              </div>
            </div>
          </>
        )}

      </main>

      {/* ==========================================
          MOBILE BOTTOM NAVIGATION
      ========================================== */}

      <nav className="mobile-bottom-nav">

        {tabs.map(({ id, label, icon: Icon }) => (

          <button
            key={id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >

            <Icon size={19} />

            <span>{label}</span>

          </button>

        ))}

      </nav>

    </div>
  )
}

export default App
