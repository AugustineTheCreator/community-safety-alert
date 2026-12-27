import { Building2, Church, GraduationCap, MoonStar, Store, UsersRound } from "lucide-react";
const ICONS = { estate: Building2, school: GraduationCap, church: Church, mosque: MoonStar, market: Store };
export const groupIcon = (kind) => ICONS[kind] || UsersRound;
