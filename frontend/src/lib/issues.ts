import { AlertTriangle, BadgeX, Calculator, CircleHelp, Clock, FileQuestion, ShieldAlert, ShieldOff, Wrench, type LucideIcon } from "lucide-react";

/** Short, scannable titles for issue codes. The full sentence is still shown as detail / tooltip. */
export const ISSUE: Record<string, { title: string; icon: LucideIcon }> = {
  SCOPE_EXCLUDED: { title: "Scope gap", icon: BadgeX },
  SCOPE_UNCLEAR: { title: "Scope unclear", icon: CircleHelp },
  ASSET_COUNT_MISMATCH: { title: "Wrong bus count", icon: AlertTriangle },
  ASSET_COUNT_MISSING: { title: "Bus count missing", icon: CircleHelp },
  WARRANTY_MISSING: { title: "No warranty", icon: ShieldOff },
  WARRANTY_SHORT: { title: "Short warranty", icon: ShieldOff },
  PARTS_WARRANTY_MISSING: { title: "No parts warranty", icon: Wrench },
  RESPONSE_TIME_AMBIGUOUS: { title: "Response time unclear", icon: Clock },
  RESPONSE_TIME_ABOVE_SLA: { title: "Slow response time", icon: Clock },
  VAT_MISMATCH: { title: "VAT doesn't add up", icon: Calculator },
  TOTAL_MISMATCH: { title: "Total doesn't add up", icon: Calculator },
  TOTAL_NOT_SUM_OF_PARTS: { title: "Total doesn't add up", icon: Calculator },
  VAT_RATE_UNEXPECTED: { title: "Unexpected VAT rate", icon: Calculator },
  AMOUNT_MISSING: { title: "Price missing", icon: FileQuestion },
  UNVERIFIED_VALUE: { title: "Couldn't confirm value", icon: FileQuestion },
  EMBEDDED_INSTRUCTIONS: { title: "Hidden instructions", icon: ShieldAlert },
  UNREADABLE_PAGES: { title: "Unreadable pages", icon: FileQuestion },
  MANUAL_REVIEW_REQUIRED: { title: "Needs manual entry", icon: FileQuestion },
  DOCUMENT_UNREADABLE: { title: "Unreadable PDF", icon: FileQuestion },
};
export const issueOf = (code: string) => ISSUE[code] ?? { title: code.replaceAll("_", " ").toLowerCase(), icon: AlertTriangle };

// Supplier "lines", like metro lines.
const AVATAR = ["#e5322d", "#1fa363", "#d9a520", "#2f80ed", "#a259ff", "#00b8d9"];
export const LINE_NAMES = ["Red", "Green", "Gold", "Blue", "Violet", "Cyan"];
export const avatarColor = (i: number) => AVATAR[i % AVATAR.length];
export const initials = (name: string) => name.replace(/\b(LLC|Ltd|Services|Technical|Maintenance|Mobility)\b/g, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
/** "Desert Line Mobility Maintenance LLC" -> "Desert Line" */
export const shortName = (name: string) => name.replace(/\b(LLC|Ltd)\b\.?/g, "").trim().split(/\s+/).slice(0, 2).join(" ");
