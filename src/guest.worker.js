import { sandbox } from "./runtime";
let app;
self.onmessage = async ({ data }) => {
  try {
    if (data.start) {
      const [core, source] = await Promise.all(
        [data.core, data.program].map(async (url) => {
          const r = await fetch(url);
          if (!r.ok) throw Error("Missing guest file");
          return r.text();
        }),
      );
      app = await sandbox(core, source);
      postMessage(app.initial.frame);
    } else postMessage(app.tick(data.t, data.d, data.click));
  } catch {
    postMessage(null);
  }
};
