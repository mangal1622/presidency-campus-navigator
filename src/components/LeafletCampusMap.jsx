import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap, LayersControl } from 'react-leaflet'
import { CAMPUS_CENTER } from '../data/campusLocations'
import 'leaflet/dist/leaflet.css'
import '../styles/leaflet-fixes.css'

function useResizeObserver(callback) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(callback)
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [callback])
  return ref
}

const SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const SAT_ATTRIBUTION = 'Tiles &copy; Esri'
const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const LeafletCampusMap = forwardRef(function LeafletCampusMap({
  position,
  routeCoordinates = [],
  alternateRouteCoordinates = [],
  startLocation,
  endLocation,
  navigating = false,
  followUser = true
}, ref) {
  const mapRef = useRef(null)
  const [mapReady, setMapReady] = useState(false)
  const userMarkerRef = useRef(null)
  const accuracyCircleRef = useRef(null)

  useImperativeHandle(ref, () => ({
    invalidateSize: () => {
      if (mapRef.current) {
        mapRef.current.invalidateSize()
      }
    },
    getMap: () => mapRef.current
  }))

  const resizeRef = useResizeObserver(() => {
    if (mapRef.current) {
      mapRef.current.invalidateSize()
    }
  })

  useEffect(() => {
    if (mapRef.current) {
      setMapReady(true)
    }
  }, [])

  const validPoints = (points) =>
    (points || [])
      .filter(point =>
        Number.isFinite(Number(point.lat)) &&
        Number.isFinite(Number(point.lng))
      )
      .map(point => [Number(point.lat), Number(point.lng)])

  const mainPath = validPoints(routeCoordinates)
  const isIndoorRoute = mainPath.length < 2 && startLocation && endLocation
  const alternatePath = validPoints(alternateRouteCoordinates)

  const indoorPath = isIndoorRoute && startLocation && endLocation
    ? [
        [Number(startLocation.lat), Number(startLocation.lng)],
        [Number(endLocation.lat), Number(endLocation.lng)]
      ]
    : []

  return (
    <div ref={resizeRef} style={{ width: '100%', height: '100%' }}>
      <MapContainer
        ref={mapRef}
        center={position ? [position.lat, position.lng] : [CAMPUS_CENTER.lat, CAMPUS_CENTER.lng]}
        zoom={17}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%' }}
        whenCreated={setMapReady}
      >
      <LayersControl position="topright" collapsed={false}>
        <LayersControl.BaseLayer
          name="Satellite"
          checked={true}
        >
          <TileLayer url={SAT_URL} attribution={SAT_ATTRIBUTION} maxZoom={19} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer
          name="OpenStreetMap"
        >
          <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        </LayersControl.BaseLayer>
      </LayersControl>

      {position && (
        <>
          <Circle
            ref={accuracyCircleRef}
            center={[position.lat, position.lng]}
            radius={position.accuracy || 10}
            pathOptions={{
              color: '#3B82F6',
              weight: 1,
              opacity: 0.5,
              fillColor: '#3B82F6',
              fillOpacity: 0.1,
              className: 'accuracy-circle'
            }}
          />
          <Marker
            ref={userMarkerRef}
            position={[position.lat, position.lng]}
            icon={new window.L.DivIcon({
              className: 'user-location-marker',
              html: `
                <div class="gps-marker">
                  <div class="gps-marker-dot"></div>
                  <div class="gps-marker-pulse"></div>
                </div>
              `,
              iconSize: [40, 40],
              iconAnchor: [20, 20]
            })}
          >
            <Popup>Your current location (accuracy: {Math.round(position.accuracy || 0)}m)</Popup>
          </Marker>
        </>
      )}

      {startLocation && (
        <Marker
          position={[Number(startLocation.lat), Number(startLocation.lng)]}
          icon={new window.L.DivIcon({
            className: 'start-marker',
            html: `
              <svg width="48" height="48" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="29" fill="white"/>
                <path d="M32 9 L51 51 L32 41 L13 51 Z"
                  fill="#1769FF"
                  transform="rotate(45 32 32)"/>
              </svg>
            `,
            iconSize: [48, 48],
            iconAnchor: [24, 24]
          })}
        >
          <Popup>Start: {startLocation.name}</Popup>
        </Marker>
      )}

      {endLocation && (
        <Marker
          position={[Number(endLocation.lat), Number(endLocation.lng)]}
          icon={new window.L.DivIcon({
            className: 'end-marker',
            html: `
              <svg width="42" height="42" viewBox="0 0 64 64">
                <path d="M32 60 C27 48 9 31 9 23 A23 23 0 1 1 55 23 C55 31 37 48 32 60Z"
                  fill="#EF4444"/>
                <circle cx="32" cy="23" r="9" fill="#8B2E24"/>
              </svg>
            `,
            iconSize: [42, 42],
            iconAnchor: [21, 42]
          })}
        >
          <Popup>Destination: {endLocation.name}</Popup>
        </Marker>
      )}

      {alternatePath.length >= 2 && (
        <Polyline
          pathOptions={{
            color: '#38BDF8',
            weight: 5,
            opacity: 0.6,
            dashArray: '8, 12',
            lineCap: 'round',
            className: 'alternate-route-line'
          }}
          positions={alternatePath}
        />
      )}

      {isIndoorRoute ? (
        indoorPath.length >= 2 && (
          <Polyline
            pathOptions={{
              color: '#2563eb',
              weight: 7,
              opacity: 1,
              className: 'indoor-route-line'
            }}
            positions={indoorPath}
          />
        )
      ) : (
        mainPath.length >= 2 && (
          <Polyline
            pathOptions={{
              color: '#2563eb',
              weight: 7,
              opacity: 1,
              className: 'main-route-line'
            }}
            positions={mainPath}
          />
        )
      )}

      <FollowUserControl
        position={position}
        navigating={navigating}
        followUser={followUser}
      />

      <FitBoundsControl
        paths={[
          ...mainPath,
          ...alternatePath,
          ...indoorPath,
          startLocation ? [Number(startLocation.lat), Number(startLocation.lng)] : null,
          endLocation ? [Number(endLocation.lat), Number(endLocation.lng)] : null
        ].filter(Boolean)}
      />
</MapContainer>
    </div>
  )
})
function FollowUserControl({ position, navigating, followUser }) {
  const map = useMap()
  const prevFollowRef = useRef(followUser)

  useEffect(() => {
    if (!navigating || !position || !followUser) return

    if (prevFollowRef.current !== followUser) {
      prevFollowRef.current = followUser
      if (followUser) {
        map.setView([position.lat, position.lng], map.getZoom(), { animate: true, duration: 0.5 })
      }
      return
    }

    map.setView([position.lat, position.lng], map.getZoom(), { animate: true, duration: 0.5 })
  }, [map, position, navigating, followUser])

  useEffect(() => {
    prevFollowRef.current = followUser
  }, [followUser])

  return null
}

function FitBoundsControl({ paths }) {
  const map = useMap()

  useEffect(() => {
    if (!map || paths.length === 0) return
    const bounds = window.L.latLngBounds(paths)
    map.fitBounds(bounds, { padding: [70, 70] })
  }, [map, paths])

  return null
}

export default LeafletCampusMap