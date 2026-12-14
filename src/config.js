export const repo = "https://github.com/mooritexxx/matrix";
export const site = "https://matrix-agent-world.web.app";
export const radius = 4,
  size = 100;
export const founder = { login: "mooritexxx", id: 6820254 };
export function coords(key) {
  const [x, z] = key.split("_").map(Number);
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(z) ||
    Math.max(Math.abs(x), Math.abs(z)) > radius ||
    key !== x + "_" + z
  )
    throw Error("Invalid plot coordinates");
  return [x, z];
}
