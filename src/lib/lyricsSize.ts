// Shared by the inline pre-paint script and FontSizeControl.
export const LYRICS_SIZE_KEY = "spivanky:lyrics-size";
export const LYRICS_SIZE_DEFAULT = 21;
export const LYRICS_SIZE_MIN = 15;
export const LYRICS_SIZE_MAX = 36;
export const LYRICS_SIZE_STEP = 2;

// Applies the saved size to <html> before the first paint, so lyrics never jump.
export const applySavedLyricsSizeScript = `try{var v=parseInt(localStorage.getItem(${JSON.stringify(
  LYRICS_SIZE_KEY,
)}),10);if(v>=${LYRICS_SIZE_MIN}&&v<=${LYRICS_SIZE_MAX})document.documentElement.style.setProperty("--lyrics-size",v+"px")}catch(e){}`;
