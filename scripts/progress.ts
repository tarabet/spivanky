// Live "what is the script doing right now" line for the fetch script.
// On a terminal the line is redrawn every second with the elapsed time;
// when output is piped to a file, each step is printed once as a plain line.

export type Step = (message: string) => void;

export function createStatus() {
  const tty = !!process.stdout.isTTY;
  let text = "";
  let since = 0;
  let timer: NodeJS.Timeout | null = null;

  const render = () => {
    const secs = Math.floor((Date.now() - since) / 1000);
    process.stdout.write(`\r\x1b[2K    … ${text} ${secs}s`);
  };

  const step: Step = (message) => {
    text = message;
    since = Date.now();
    if (!tty) {
      console.log(`    … ${message}`);
      return;
    }
    render();
    timer ??= setInterval(render, 1000);
  };

  /** Remove the live line before printing the result. */
  const clear = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (tty && text) process.stdout.write("\r\x1b[2K");
    text = "";
  };

  return { step, clear };
}
