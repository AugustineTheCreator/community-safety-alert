// New versions of the app install by themselves, without asking. Switching to one reloads the
// page, so it waits for a moment when nothing can be lost:
//   - right after opening the app, before the person has touched anything
//   - when they move to another page
//   - when they come back after being away for a minute or more
// and never while something is being written, a sheet is open, or sign-in is under way, here or
// in another tab (switching reloads every open tab).
// A small note says it's updating, and after the reload another says the app is up to date
// (components/UpdateNote.jsx).
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useRegisterSW } from "virtual:pwa-register/react";
import { hasBeenWelcomed } from "./area";
import { APP_VERSION } from "./activity";

// The version this tab was on before it reloaded itself, read once.
const FROM_KEY = "csa.updatedFrom";
function readUpdatedFrom() {
  try {
    const v = sessionStorage.getItem(FROM_KEY);
    sessionStorage.removeItem(FROM_KEY);
    return v;
  } catch {
    return null;
  }
}
const updatedFrom = readUpdatedFrom();
// This page load is the first on a new version.
export const justUpdated = Boolean(updatedFrom) && updatedFrom !== APP_VERSION;
const NOTE_MS = 1200; // long enough to read "updating" before the page reloads
const GIVE_UP_MS = 10 * 1000;

const JUST_OPENED_MS = 10 * 1000;
const AWAY_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const BUSY_PAGES = /\/(new|quick|signin|account)\/?$/;
const NOT_TEXT = ["checkbox", "radio", "hidden", "search", "button", "submit", "range"];

export function isBusy() {
  if (BUSY_PAGES.test(window.location.pathname) || !hasBeenWelcomed()) return true;
  if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return true;
  if (document.activeElement?.matches?.("input, textarea, select")) return true;
  return [...document.querySelectorAll("input, textarea")].some((el) => !NOT_TEXT.includes(el.type) && el.value.trim() !== "");
}

// Asks the app's other open tabs whether any of them is in the middle of something.
function otherTabsBusy(channel) {
  if (!channel) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (busy) => {
      clearTimeout(timer);
      channel.removeEventListener("message", onReply);
      resolve(busy);
    };
    const onReply = (e) => e.data === "busy" && done(true);
    const timer = setTimeout(() => done(false), 400);
    channel.addEventListener("message", onReply);
    channel.postMessage("busy?");
  });
}

export function useAutoUpdate() {
  const { pathname } = useLocation();
  const registration = useRef(null);
  const channel = useRef(null);
  const switching = useRef(false);
  const [updating, setUpdating] = useState(false);
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      registration.current = reg || null;
    },
  });
  const readyRef = useRef(false);
  readyRef.current = ready;

  const tryUpdate = useCallback(async () => {
    if (!readyRef.current || switching.current || isBusy()) return;
    switching.current = true;
    // Checked again after asking the other tabs: the person may have started something meanwhile.
    if ((await otherTabsBusy(channel.current)) || isBusy()) {
      switching.current = false;
      return;
    }
    setUpdating(true);
    await new Promise((r) => setTimeout(r, NOTE_MS));
    const stop = () => {
      switching.current = false;
      setUpdating(false);
    };
    if (isBusy()) return stop();
    try {
      sessionStorage.setItem(FROM_KEY, APP_VERSION);
    } catch {
      /* no storage: the "up to date" note just won't show */
    }
    updateServiceWorker(true);
    // The page normally reloads within a moment. If it doesn't, carry on as before.
    setTimeout(stop, GIVE_UP_MS);
  }, [updateServiceWorker]);

  // Answer other tabs that want to switch.
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const c = new BroadcastChannel("csa.update");
    const answer = (e) => e.data === "busy?" && isBusy() && c.postMessage("busy");
    c.addEventListener("message", answer);
    channel.current = c;
    return () => {
      channel.current = null;
      c.close();
    };
  }, []);

  // Just opened and untouched: switch straight away.
  const touched = useRef(false);
  useEffect(() => {
    const touch = () => (touched.current = true);
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach((n) => window.addEventListener(n, touch, { passive: true, capture: true }));
    return () => events.forEach((n) => window.removeEventListener(n, touch, { capture: true }));
  }, []);
  useEffect(() => {
    if (ready && !touched.current && performance.now() < JUST_OPENED_MS) tryUpdate();
  }, [ready, tryUpdate]);

  // Moved to another page.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    tryUpdate();
  }, [pathname, tryUpdate]);

  // Came back to the app: switch if a new version is waiting, otherwise look for one.
  useEffect(() => {
    let leftAt = 0;
    const look = () => registration.current?.update().catch(() => {});
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        leftAt = Date.now();
        return;
      }
      if (!leftAt || Date.now() - leftAt < AWAY_MS) return;
      if (readyRef.current) tryUpdate();
      else look();
    };
    const timer = setInterval(look, HOUR_MS);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [tryUpdate]);

  return updating;
}
