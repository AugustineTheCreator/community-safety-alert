// True while a text box is focused on a touch screen, when the phone's keyboard is open.
// The tab bar hides then: iPhones otherwise leave it floating in the middle of the page.
import { useEffect, useState } from "react";

const isText = (el) => Boolean(el?.matches?.('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"])'));

export function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;
    let timer;
    const on = (e) => {
      if (!isText(e.target)) return;
      clearTimeout(timer);
      setTyping(true);
    };
    const off = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (isText(document.activeElement)) return;
        setTyping(false);
        window.scrollTo(window.scrollX, window.scrollY); // makes iPhones put fixed bars back in place
      }, 150);
    };
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", on);
      document.removeEventListener("focusout", off);
    };
  }, []);
  return typing;
}
