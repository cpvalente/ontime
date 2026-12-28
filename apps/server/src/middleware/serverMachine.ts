import type { NextFunction, Request, Response } from 'express';

function isLoopback(address: string | undefined): boolean {
  if (!address) return false;
  const host = address.replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
  return host === 'localhost' || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host);
}

function isLoopbackUrl(url: string): boolean {
  return URL.canParse(url) && isLoopback(new URL(url).hostname);
}

/**
 * Only lets through requests made on the machine running Ontime, from a page of that machine
 * The address alone is not enough: a proxy on this machine forwards requests of others (Host),
 * and any website open in a browser here can send requests to localhost (Origin)
 */
export function onlyServerMachine(req: Request, res: Response, next: NextFunction) {
  const { host, origin } = req.headers;
  const isLocalPage = origin === undefined || isLoopbackUrl(origin);
  if (isLoopback(req.socket.remoteAddress) && isLoopbackUrl(`http://${host}`) && isLocalPage) {
    return next();
  }
  res.status(403).json({ message: 'Only available from the machine running Ontime' });
}
