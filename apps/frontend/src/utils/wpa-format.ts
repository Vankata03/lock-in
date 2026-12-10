/** WPA is already in percentage points; shown like +1.04. */
export function formatWpa(wpa: number) {
    return `${wpa > 0 ? "+" : ""}${wpa.toFixed(2)}`;
}

export function formatCount(n: number) {
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K`;
    return String(n);
}

export function wpaTextClass(wpa: number) {
    return wpa > 0
        ? "text-emerald-400"
        : wpa < 0
          ? "text-rose-400"
          : "text-neutral-300";
}
