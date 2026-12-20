export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getModel } = await import("./lib/model");
    getModel();
  }
}
