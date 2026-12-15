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
      app = await sandbox(
        core,
        data.program.endsWith(".json") ? JSON.parse(source) : source,
      );
      postMessage(app.initial.frame);
    } else
      postMessage(
        app.tick(
          data.t,
          data.d,
          data.click,
          data.keys,
          data.player,
          data.visiting,
        ),
      );
  } catch {
    postMessage(null);
  }
};
