export const money = (value) => {
  const text = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? "-" : ""}LKR ${text}`;
};

// Today on the phone's own calendar. toISOString would use UTC, which is still
// yesterday in Sri Lanka until 5:30 in the morning.
export const today = () => {
  const d = new Date();
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

const dateFromText = (text) => {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export const showDate = (text) =>
  dateFromText(text).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const monthName = (month, year, style = "long") =>
  new Date(year, month - 1, 1).toLocaleDateString("en-US", style === "long" ? { month: "long", year: "numeric" } : { month: "short" });

export const isRealDate = (text) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = dateFromText(text);
  return d.getMonth() + 1 === Number(text.slice(5, 7)) && d.getDate() === Number(text.slice(8));
};

// Accepts "1,500.50". Returns NaN for anything that is not a number.
export const parseAmount = (text) => {
  const clean = String(text).replace(/,/g, "").trim();
  return clean === "" ? NaN : Number(clean);
};
