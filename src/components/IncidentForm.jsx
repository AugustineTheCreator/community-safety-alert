import { useState } from "react";
import { db } from "../firebase";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { CATEGORIES, getCategory } from "../constants/categories";
import { reverseGeocode } from "../lib/geocode";
import { MAX_DESCRIPTION, MAX_LOCATION } from "../lib/reports";
import { useAuth } from "../auth/authContext";
import { Message } from "./ui";

export default function IncidentForm() {
  const { user, ready: authReady, isGuest } = useAuth();
  const [typeValue, setTypeValue] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [locationName, setLocationName] = useState("");
  const [coords, setCoords] = useState(null); // only ever set from GPS
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null); // { kind, text }

  const navigate = useNavigate();

  // Handle "Use My Location"
  const handleUseLocation = () => {
    setMessage(null);

    if (!navigator.geolocation) {
      setMessage({ kind: "error", text: "Your browser doesn't support location. Please type the address instead." });
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        try {
          const result = await reverseGeocode(lat, lng);
          setLocation(result.address);
          setLocationName(result.locationName);
          setCoords({ lat, lng });
          setMessage({ kind: "info", text: "📍 Location found. Check the address and edit it if needed." });
        } catch (err) {
          console.error("Reverse geocoding failed:", err);
          // Keep the GPS point so the report still lands on the map,
          // but never put raw coordinates in the address box.
          setCoords({ lat, lng });
          setLocation("");
          setLocationName("");
          setMessage({
            kind: "error",
            text: "We got your GPS position but couldn't look up the street address. Please type a nearby address or landmark — your GPS point will still be saved.",
          });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        console.error(err);
        const text =
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access in your browser, or type the address instead."
            : "We couldn't get your location. Please try again or type the address instead.";
        setMessage({ kind: "error", text });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // Editing the address keeps the GPS point (people often refine the looked-up
  // address), but the short place name is re-derived from what they typed.
  // The "Remove GPS point" link lets them detach GPS if they're reporting elsewhere.
  const handleLocationChange = (e) => {
    setLocation(e.target.value);
    setLocationName("");
  };

  const clearGps = () => {
    setCoords(null);
    setLocationName("");
  };

  // Submit form
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return; // prevent duplicate submissions

    const desc = description.trim();
    const loc = location.trim();

    if (!typeValue || !desc || !loc) {
      setMessage({ kind: "error", text: "Please choose a category, describe the incident and give a location." });
      return;
    }

    if (!user) {
      setMessage({
        kind: "error",
        text: authReady
          ? "Reporting is temporarily unavailable (couldn't start a guest session). Please refresh and try again."
          : "Still connecting… please try again in a moment.",
      });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const category = getCategory(typeValue);
      await addDoc(collection(db, "incidents"), {
        typeValue: category.value,
        type: category.label,
        description: desc,
        location: loc,
        locationName: locationName || loc,
        coords: coords ? { lat: coords.lat, lng: coords.lng } : null,
        userId: user.uid,
        status: "unverified",
        hidden: false,
        createdAt: serverTimestamp(),
      });

      navigate("/dashboard", { state: { submitted: true } });
    } catch (err) {
      console.error("Error saving incident:", err);
      setMessage({
        kind: "error",
        text:
          err.code === "permission-denied"
            ? "The report was rejected by the server. Please check the details and try again."
            : "Failed to submit the report. Check your connection and try again.",
      });
      setSubmitting(false);
    }
  };

  const busy = submitting || locating;

  return (
    <div className="max-w-2xl mx-auto px-2 sm:px-0">
      <h2 className="text-2xl sm:text-3xl font-bold mb-2 text-gray-800">🚨 Report an Incident</h2>
      <p className="text-gray-600 mb-6 text-sm sm:text-base">
        Your report appears on the community dashboard immediately. In a life-threatening emergency, call
        emergency services first.
      </p>
      {isGuest && (
        <p className="text-xs text-gray-500 -mt-4 mb-6">
          You're reporting as a guest — you can edit your reports from <b>Account</b> on this device.
          Sign in to manage them anywhere.
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 bg-white shadow-lg rounded-2xl p-4 sm:p-6 border border-gray-100"
        noValidate
      >
        {message && (
          <Message kind={message.kind} onClose={() => setMessage(null)}>
            {message.text}
          </Message>
        )}

        {/* Incident Type */}
        <div>
          <label htmlFor="incident-type" className="block font-semibold text-gray-700 mb-1">
            Incident Type <span className="text-red-500">*</span>
          </label>
          <select
            id="incident-type"
            value={typeValue}
            onChange={(e) => setTypeValue(e.target.value)}
            className="w-full border border-gray-300 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
            disabled={submitting}
          >
            <option value="">-- Select a category --</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">Choose the category that best fits the incident.</p>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="incident-description" className="block font-semibold text-gray-700 mb-1">
            Description <span className="text-red-500">*</span>
          </label>
          <textarea
            id="incident-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            maxLength={MAX_DESCRIPTION}
            placeholder="Describe what happened..."
            className="w-full border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
            disabled={submitting}
          />
          <div className="flex justify-between gap-2 mt-1">
            <p className="text-xs text-gray-500">Briefly explain the situation so others can understand.</p>
            <span className="text-xs text-gray-400 shrink-0">
              {description.length}/{MAX_DESCRIPTION}
            </span>
          </div>
        </div>

        {/* Location */}
        <div>
          <label htmlFor="incident-location" className="block font-semibold text-gray-700 mb-1">
            Location <span className="text-red-500">*</span>
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="incident-location"
              type="text"
              value={location}
              onChange={handleLocationChange}
              maxLength={MAX_LOCATION}
              placeholder="Enter address or use GPS"
              className="flex-1 border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              disabled={submitting}
            />
            <button
              type="button"
              onClick={handleUseLocation}
              className="px-4 py-3 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              disabled={busy}
            >
              {locating ? "Locating…" : "📍 Use My Location"}
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-1">Provide the exact address or use your GPS for accuracy.</p>
          {coords && (
            <p className="text-xs text-green-700 mt-1 flex flex-wrap items-center gap-2">
              ✓ GPS point attached — this report will appear on the map.
              <button type="button" onClick={clearGps} className="underline text-gray-500 hover:text-gray-700">
                Remove GPS point
              </button>
            </p>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={busy}
          className="w-full py-3 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? "Submitting…" : "Submit Report"}
        </button>
      </form>
    </div>
  );
}
