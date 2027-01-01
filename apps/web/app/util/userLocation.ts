// "Your location" for Browse jobs (docs/job-search-filters.md): asks the browser for the
// position, then our API turns it into the nearest US city ("Miami, FL"). The coordinates are
// only sent to our API for that lookup; they are not stored.
// Author: Ryan Naidji
import { API_URL } from "./apiUrl";

export async function locateUser(): Promise<string> {
  if (typeof navigator === "undefined" || !navigator.geolocation) throw new Error("Your browser cannot share its location. Type a city instead.");
  const position = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 })
  ).catch((err: GeolocationPositionError) => {
    throw new Error(err?.code === 1 ? "Location access is blocked. Allow it in your browser, or type a city." : "We could not find your location. Type a city instead.");
  });
  const { latitude, longitude } = position.coords;
  const res = await fetch(`${API_URL}/api/v1/public/locations/nearest?lat=${latitude.toFixed(3)}&lng=${longitude.toFixed(3)}`);
  const data = (await res.json().catch(() => ({}))) as { location?: { label: string } | null };
  if (!res.ok || !data.location) throw new Error("We could not match your location to a US city. Type a city instead.");
  return data.location.label;
}
