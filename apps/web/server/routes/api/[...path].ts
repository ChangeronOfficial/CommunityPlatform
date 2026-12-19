import { getRequestURL, proxyRequest } from "h3";

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event);
  const incoming = getRequestURL(event);
  const upstream = new URL(`${incoming.pathname}${incoming.search}`, config.apiServerBase);
  return proxyRequest(event, upstream.toString());
});
