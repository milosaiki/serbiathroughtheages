const TITLE_WORDS = new Set(["Кнез", "Кнегиња", "Свети"]);
const ROMAN_NUMERAL = /^[IVX]+$/;

export function cyrillicInitials(nameCyr: string): string {
  const words = nameCyr.split(/\s+/).filter((w) => w && !TITLE_WORDS.has(w) && !ROMAN_NUMERAL.test(w));
  if (words.length === 0) {
    return nameCyr.charAt(0);
  }
  if (words.length === 1) {
    return words[0].charAt(0);
  }
  return words[0].charAt(0) + words[words.length - 1].charAt(0);
}

export function roman(n: number): string {
  const table: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let rest = n;
  let out = "";
  for (const [value, symbol] of table) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

export function reignNumber(index: number): string {
  return "№ " + String(index + 1).padStart(2, "0");
}
