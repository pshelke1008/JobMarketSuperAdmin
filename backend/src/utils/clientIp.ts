/**
 * How many proxies sit in front of the app. On AWS there are two: CloudFront, then the load balancer.
 * Anything a visitor writes into X-Forwarded-For sits before the entries those two add, so an exact
 * count means a visitor can never choose the address we see.
 */
export const getTrustedProxyCount = (): number => {
  const configured = (process.env.TRUST_PROXY_HOPS || '').trim();
  if (/^\d+$/.test(configured)) return Number(configured);
  return process.env.NODE_ENV === 'production' ? 2 : 0;
};

const cleanIp = (ip: string): string => {
  const value = ip.trim();
  if (value === '::1') return '127.0.0.1';
  return value.toLowerCase().startsWith('::ffff:') ? value.slice(7) : value;
};

/**
 * The visitor's real address. CLIENT_IP_HEADER names a header that our own CDN sets on every request,
 * replacing whatever the visitor sent. Leave it unset wherever the app can be reached without the CDN.
 */
export const getClientIp = (req: any): string => {
  const headerName = (process.env.CLIENT_IP_HEADER || '').trim().toLowerCase();
  const fromCdn = headerName ? req.headers?.[headerName] : undefined;
  if (typeof fromCdn === 'string' && fromCdn.trim() && !fromCdn.includes(',')) return cleanIp(fromCdn);
  return cleanIp(req.ip || req.socket?.remoteAddress || '127.0.0.1');
};

/** Rate limits treat a whole IPv6 /64 as one visitor, because one connection can use any address in it. */
export const getClientNetwork = (req: any): string => {
  const ip = getClientIp(req);
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(':') : [];
    while (groups.length + tailGroups.length < 8) groups.push('0');
    groups.push(...tailGroups);
  }
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '').toLowerCase()).join(':')}::/64`;
};
