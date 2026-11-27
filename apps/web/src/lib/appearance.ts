import { useEffect, useState } from "react";

/** Paridade de IDs e cores com Desktop Personal v0.45.0 (App.css). */
export const THEMES = [
  ["light","Upex Claro"],["github-light","GitHub Light"],["dark","Upex Escuro"],
  ["github-dark","GitHub Dark"],["one-dark","One Dark"],["tokyo-night","Tokyo Night"],
  ["catppuccin","Catppuccin Mocha"],["rose-pine","Rosé Pine"],
  ["monokai-pro","Monokai Pro"],["nord","Nord"],["grafite","Grafite"],["oled","Preto OLED"]
] as const;
export type Theme = (typeof THEMES)[number][0];
export type Density = "compact" | "comfortable";
const themeIds = new Set<string>(THEMES.map(([id]) => id));

export function useAppearance() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("upexnote-web:theme");
    // O login Personal v0.45 fornecido como referência usa a paleta Nord.
    // Uma preferência anterior do navegador continua sempre a prevalecer.
    return saved && themeIds.has(saved) ? saved as Theme : "nord";
  });
  const [density, setDensity] = useState<Density>(
    () => localStorage.getItem("upexnote-web:density") === "comfortable" ? "comfortable" : "compact"
  );
  const [font, setFont] = useState<"segoe"|"inter">(() => localStorage.getItem("upexnote-web:font")==="inter"?"inter":"segoe");
  const [weight, setWeight] = useState(() => {
    const n=Number(localStorage.getItem("upexnote-web:weight"));
    return Number.isFinite(n)&&n>=300&&n<=600?n:400;
  });
  const [scale, setScale] = useState(() => {
    const n = Number(localStorage.getItem("upexnote-web:scale"));
    return n >= 0.9 && n <= 1.15 ? n : 1;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.density = density;
    document.documentElement.style.setProperty("--font-scale", String(scale));
    document.documentElement.style.setProperty("--fw-base", String(weight));
    document.documentElement.style.setProperty("--font-sans", font==="inter"
      ? "'Inter Variable', 'Segoe UI', sans-serif"
      : "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif");
    localStorage.setItem("upexnote-web:theme", theme);
    localStorage.setItem("upexnote-web:density", density);
    localStorage.setItem("upexnote-web:scale", String(scale));
    localStorage.setItem("upexnote-web:font",font);
    localStorage.setItem("upexnote-web:weight",String(weight));
  }, [theme,density,scale,font,weight]);
  return { theme,setTheme,density,setDensity,scale,setScale,font,setFont,weight,setWeight };
}
