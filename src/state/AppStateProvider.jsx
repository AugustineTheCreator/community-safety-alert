import { useCallback, useMemo, useState } from "react";
import { getSavedArea, saveArea } from "../lib/area";
import { AppStateContext } from "./appState";
import SignInSheet from "../components/shell/SignInSheet";
import AreaSheet from "../components/shell/AreaSheet";

export default function AppStateProvider({ children }) {
  const [area, setAreaState] = useState(getSavedArea);
  const [signIn, setSignIn] = useState(null); // { reason, next } while the panel is open
  const [pickingArea, setPickingArea] = useState(false);

  const setArea = useCallback((a) => {
    saveArea(a);
    setAreaState(a);
  }, []);

  const value = useMemo(
    () => ({
      area,
      setArea,
      // reason: "report" | "confirm" | "update" | "account"; next: where to go after signing in
      openSignIn: (reason = "account", next = null) => setSignIn({ reason, next }),
      openAreaPicker: () => setPickingArea(true),
    }),
    [area, setArea]
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}
      {signIn && <SignInSheet reason={signIn.reason} next={signIn.next} onClose={() => setSignIn(null)} />}
      {pickingArea && (
        <AreaSheet
          onClose={() => setPickingArea(false)}
          onChoose={(a) => {
            setArea(a);
            setPickingArea(false);
          }}
        />
      )}
    </AppStateContext.Provider>
  );
}
