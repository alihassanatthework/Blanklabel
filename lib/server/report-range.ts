import { one, type SP } from "./kit";

export function range(sp: SP) {
  const preset = one(sp.range) || "30";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.to)) ? new Date(one(sp.to) + "T00:00:00") : new Date(new Date().toDateString());
  to.setDate(to.getDate() + (preset === "custom" || preset === "month" || preset === "year" ? 1 : 1));
  let from: Date;
  if (preset === "custom" && /^\d{4}-\d{2}-\d{2}$/.test(one(sp.from))) from = new Date(one(sp.from) + "T00:00:00");
  else if (preset === "month") { from = new Date(); from.setDate(1); from.setHours(0, 0, 0, 0); }
  else if (preset === "year") { from = new Date(new Date().getFullYear(), 0, 1); }
  else { from = new Date(to); from.setDate(from.getDate() - (Number(preset) || 30)); }
  return { from, to, preset };
}
