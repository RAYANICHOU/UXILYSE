import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import type { LookupAddress, LookupOptions } from "node:dns";
import { Agent } from "undici";

const NON_PUBLIC_IPV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  NON_PUBLIC_IPV4.addSubnet(network, prefix, "ipv4");
}

const GLOBAL_IPV6 = new BlockList();
GLOBAL_IPV6.addSubnet("2000::", 3, "ipv6");

const NON_PUBLIC_IPV6 = new BlockList();
NON_PUBLIC_IPV6.addSubnet("2001::", 23, "ipv6");
NON_PUBLIC_IPV6.addSubnet("2001:db8::", 32, "ipv6");
NON_PUBLIC_IPV6.addSubnet("2002::", 16, "ipv6");
NON_PUBLIC_IPV6.addSubnet("3fff::", 20, "ipv6");

export function isPublicIpAddress(address: string) {
  const version = isIP(address);
  if (version === 4) return !NON_PUBLIC_IPV4.check(address, "ipv4");
  if (version === 6) {
    return GLOBAL_IPV6.check(address, "ipv6") && !NON_PUBLIC_IPV6.check(address, "ipv6");
  }
  return false;
}

export function parsePublicHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(hostname) && !isPublicIpAddress(hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

export class NonPublicAddressError extends Error {
  constructor() {
    super("Host must resolve exclusively to public IP addresses.");
    this.name = "NonPublicAddressError";
  }
}

export function assertPublicAddresses(addresses: readonly LookupAddress[]) {
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicIpAddress(address))) {
    throw new NonPublicAddressError();
  }
  return [...addresses];
}

async function resolvePublicAddresses(hostname: string) {
  const normalizedHostname = hostname.replace(/^\[|\]$/g, "");
  const family = isIP(normalizedHostname);
  const addresses = family
    ? [{ address: normalizedHostname, family }]
    : await dnsLookup(normalizedHostname, { all: true, verbatim: true });
  return assertPublicAddresses(addresses);
}

export async function assertPublicHostname(hostname: string) {
  return resolvePublicAddresses(hostname);
}

type SafeLookup = (
  hostname: string,
  options: LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
) => void;

const safeLookup: SafeLookup = (hostname, options, callback) => {
  void resolvePublicAddresses(hostname)
    .then((addresses) => {
      const candidates = options.family
        ? addresses.filter(({ family }) => family === options.family)
        : addresses;
      if (candidates.length === 0) {
        const error = new Error(
          "Host has no address for the requested IP family.",
        ) as NodeJS.ErrnoException;
        error.code = "ENOTFOUND";
        callback(error, "", 0);
        return;
      }

      if (options.all) {
        callback(null, candidates);
        return;
      }

      const selected = candidates.find(({ family }) => family === 4) ?? candidates[0]!;
      callback(null, selected.address, selected.family);
    })
    .catch((cause: unknown) => {
      const error: NodeJS.ErrnoException =
        cause instanceof Error
          ? (cause as NodeJS.ErrnoException)
          : (new Error("DNS lookup failed.") as NodeJS.ErrnoException);
      error.code ||= "EACCES";
      callback(error, "", 0);
    });
};

export function createPublicNetworkAgent() {
  return new Agent({ connect: { lookup: safeLookup } });
}
