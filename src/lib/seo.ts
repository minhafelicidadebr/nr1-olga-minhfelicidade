export const PUBLIC_ORIGIN = "https://nr1-ia.lovable.app";

export function absoluteUrl(pathname: string): string {
  if (typeof pathname !== "string" || pathname.includes("\\")) {
    throw new TypeError("Canonical pathname inválido");
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(pathname) || pathname.startsWith("//")) {
    throw new TypeError("Canonical não aceita origem externa");
  }

  const withoutQuery = pathname.split(/[?#]/, 1)[0] || "/";
  const normalized = `/${withoutQuery.replace(/^\/+/, "")}`;
  return `${PUBLIC_ORIGIN}${normalized === "/" ? "/" : normalized}`;
}
