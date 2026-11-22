export const servedPath = (baseUrl, pageUrl) => new URL(baseUrl + pageUrl).pathname;

export const landedOn = (baseUrl, pageUrl, landedUrl) =>
  new URL(landedUrl).pathname === servedPath(baseUrl, pageUrl);
