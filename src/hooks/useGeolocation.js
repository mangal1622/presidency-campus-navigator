import { useState, useRef, useCallback, useEffect } from 'react'

function isSecureContext() {
  if (typeof window === 'undefined') return true
  return window.isSecureContext
}

function getGeolocationErrorMessage(err) {
  if (!isSecureContext()) {
    return 'GPS requires a secure context (HTTPS). Mobile browsers block geolocation on HTTP. Use localhost or enable HTTPS.'
  }

  switch (err.code) {
    case 1:
      return 'Location permission was denied. Please allow location access in your browser settings.'
    case 2:
      return 'Location unavailable. Please check GPS is enabled and try again outdoors.'
    case 3:
      return 'Location request timed out. Please try again.'
    default:
      return 'Could not get your location. Try again outdoors.'
  }
}

export function useGeolocation() {
  const [position, setPosition] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [watching, setWatching] = useState(false)
  const watchIdRef = useRef(null)

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
      setWatching(false)
    }
  }, [])

  const startWatch = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.')
      return
    }

    if (!isSecureContext()) {
      const message = getGeolocationErrorMessage({ code: 1 })
      setError(message)
      return
    }

    if (watchIdRef.current !== null) {
      return
    }

    setLoading(true)
    setError('')

    watchIdRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setPosition({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          heading: coords.heading,
          speed: coords.speed,
          timestamp: coords.timestamp
        })
        setLoading(false)
        setError('')
      },
      (err) => {
        const message = getGeolocationErrorMessage(err)
        setError(message)
        setLoading(false)
        setWatching(false)
        watchIdRef.current = null
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )

    setWatching(true)
  }, [])

  const getCurrentPosition = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.')
      return Promise.reject(new Error('Geolocation not supported'))
    }

    if (!isSecureContext()) {
      const message = getGeolocationErrorMessage({ code: 1 })
      setError(message)
      return Promise.reject(new Error(message))
    }

    setLoading(true)
    setError('')

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          const pos = {
            lat: coords.latitude,
            lng: coords.longitude,
            accuracy: coords.accuracy,
            heading: coords.heading,
            speed: coords.speed,
            timestamp: coords.timestamp
          }
          setPosition(pos)
          setLoading(false)
          resolve(pos)
        },
        (err) => {
          const message = getGeolocationErrorMessage(err)
          setError(message)
          setLoading(false)
          reject(new Error(message))
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      )
    })
  }, [])

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
    }
  }, [])

  return {
    position,
    error,
    loading,
    watching,
    getCurrentPosition,
    startWatch,
    stopWatch: clearWatch
  }
}