// The icons and title used by the seasonal card (Home) and tips (Safety).
import { Bus, Car, Flame, HeartPulse, House, Map as MapIcon, Moon, Phone, ShieldAlert, Users, Waves, Wind, Zap } from "lucide-react";
import { tr } from "../i18n";

export const TIP_ICONS = { car: Car, bus: Bus, phone: Phone, flame: Flame, house: House, shield: ShieldAlert, zap: Zap, users: Users, waves: Waves, moon: Moon, wind: Wind, heart: HeartPulse, map: MapIcon };
export const seasonTitle = (s) => (s.title ? tr(s.title) : tr("{0} is on. Enjoy it safely.", tr(s.name)));
