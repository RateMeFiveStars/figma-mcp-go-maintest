type FontResolution = {
  requested: FontName;
  fontName: FontName;
  fallbackUsed: boolean;
  message?: string;
};

const styleAliases: Record<string, string[]> = {
  semibold: ["Semi Bold", "SemiBold", "Demi Bold", "Medium"],
  extrabold: ["Extra Bold", "ExtraBold", "Black", "Bold"],
  ultrabold: ["Ultra Bold", "UltraBold", "Extra Bold", "Bold"],
  extralight: ["Extra Light", "ExtraLight", "Light"],
  ultralight: ["Ultra Light", "UltraLight", "Light"],
  regular: ["Regular"],
  normal: ["Regular"],
  medium: ["Medium", "Regular"],
  bold: ["Bold", "Semi Bold", "Medium"],
  light: ["Light", "Regular"],
  italic: ["Italic", "Regular"],
};

let availableFontsPromise: Promise<FontName[] | null> | null = null;

const normalizeStyleKey = (style: string) =>
  style.toLowerCase().replace(/[^a-z0-9]/g, "");

const fontKey = (font: FontName) => `${font.family}\n${font.style}`;

const pushUnique = (fonts: FontName[], seen: Set<string>, font: FontName) => {
  const key = fontKey(font);
  if (seen.has(key)) return;
  seen.add(key);
  fonts.push(font);
};

const fontStyleCandidates = (style: string) => {
  const key = normalizeStyleKey(style || "Regular");
  const aliases = styleAliases[key] ?? [];
  return [style || "Regular", ...aliases].filter(
    (value, index, all) => value && all.indexOf(value) === index,
  );
};

const getAvailableFonts = async () => {
  if (availableFontsPromise) return availableFontsPromise;
  availableFontsPromise = (async () => {
    const api = (figma as any).listAvailableFontsAsync;
    if (typeof api !== "function") return null;
    try {
      const fonts = await api.call(figma);
      return fonts.map((entry: { fontName: FontName }) => entry.fontName);
    } catch {
      return null;
    }
  })();
  return availableFontsPromise;
};

const buildCandidates = async (family: string, style: string) => {
  const requestedFamily = family || "Inter";
  const requestedStyle = style || "Regular";
  const candidates: FontName[] = [];
  const seen = new Set<string>();
  const styleOptions = fontStyleCandidates(requestedStyle);

  for (const styleOption of styleOptions) {
    pushUnique(candidates, seen, { family: requestedFamily, style: styleOption });
  }

  const available = await getAvailableFonts();
  if (available) {
    for (const styleOption of styleOptions) {
      const exact = available.find(
        (font) => font.family === requestedFamily && font.style === styleOption,
      );
      if (exact) pushUnique(candidates, seen, exact);
    }

    const normalizedRequested = normalizeStyleKey(requestedStyle);
    for (const font of available) {
      if (font.family === requestedFamily && normalizeStyleKey(font.style) === normalizedRequested) {
        pushUnique(candidates, seen, font);
      }
    }

    const interRegular = available.find(
      (font) => font.family === "Inter" && font.style === "Regular",
    );
    if (interRegular) pushUnique(candidates, seen, interRegular);
    if (available[0]) pushUnique(candidates, seen, available[0]);
  }

  pushUnique(candidates, seen, { family: "Inter", style: "Regular" });
  return candidates;
};

export const loadFontWithFallback = async (
  family = "Inter",
  style = "Regular",
): Promise<FontResolution> => {
  const requested = { family: family || "Inter", style: style || "Regular" };
  const candidates = await buildCandidates(requested.family, requested.style);
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      await figma.loadFontAsync(candidate);
      const fallbackUsed = fontKey(candidate) !== fontKey(requested);
      return {
        requested,
        fontName: candidate,
        fallbackUsed,
        message: fallbackUsed
          ? `Font fallback used: ${requested.family} ${requested.style} -> ${candidate.family} ${candidate.style}`
          : undefined,
      };
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(
    `Unable to load font ${requested.family} ${requested.style}: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
};
