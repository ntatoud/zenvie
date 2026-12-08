import type { LookupAddress, LookupOptions } from "node:dns";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const NOT_PUBLIC_IPV4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
] as const;

const NOT_PUBLIC_IPV6 = [
  "::/96",
  "::ffff:0:0/96",
  "64:ff9b::/96",
  "64:ff9b:1::/48",
  "100::/64",
  "2001::/23",
  "2001:db8::/32",
  "2002::/16",
  "fc00::/7",
  "fe80::/10",
  "ff00::/8",
] as const;

const blockListOf = (cidrs: readonly string[], type: "ipv4" | "ipv6") => {
  const list = new BlockList();

  for (const cidr of cidrs) {
    const [network = "", prefix = ""] = cidr.split("/");

    list.addSubnet(network, Number(prefix), type);
  }

  return list;
};

// WARNING: one BlockList holding `::ffff:0:0/96` matches every IPv4 address checked against it.
const notPublicIpv4 = blockListOf(NOT_PUBLIC_IPV4, "ipv4");

const notPublicIpv6 = blockListOf(NOT_PUBLIC_IPV6, "ipv6");

const IPV4 = 4;

/**
 * Whether `address`, an IP address, reaches the public internet: not private,
 * loopback, link-local, shared, reserved or multicast, nor an IPv6 form of an
 * IPv4 address (mapped, NAT64, 6to4), which could carry a private one.
 */
export const isPublicAddress = (address: string) => {
  const family = isIP(address);

  if (family === 0) {
    return false;
  }

  return family === IPV4
    ? !notPublicIpv4.check(address, "ipv4")
    : !notPublicIpv6.check(address, "ipv6");
};

/** The host of `url` as an IP address, without an IPv6 address's brackets. */
export const literalAddressOf = (url: URL) => {
  const host = url.hostname.replace(/^\[(?<address>.*)\]$/u, "$<address>");

  return isIP(host) === 0 ? null : host;
};

class NotPublicAddressError extends Error {
  readonly code = "ENOTPUBLIC";

  override readonly name = "NotPublicAddressError";
}

type LookupReply = (
  error: NodeJS.ErrnoException | null,
  address: LookupAddress[] | string,
  family?: number
) => void;

const publicAddressesOf = async (hostname: string, options: LookupOptions) => {
  const addresses = await lookup(hostname, { ...options, all: true });

  if (
    addresses.length === 0 ||
    addresses.some(({ address }) => !isPublicAddress(address))
  ) {
    throw new NotPublicAddressError(hostname);
  }

  return addresses;
};

const replyWith = async (
  hostname: string,
  options: LookupOptions,
  reply: LookupReply
) => {
  try {
    const addresses = await publicAddressesOf(hostname, options);
    const [first] = addresses;

    if (options.all === true || first === undefined) {
      reply(null, addresses);

      return;
    }

    reply(null, first.address, first.family);
  } catch (error) {
    reply(error instanceof Error ? error : new Error(String(error)), []);
  }
};

/**
 * A `lookup` for `http.request` that resolves a host and refuses it when any
 * of its addresses is not public, so the connection goes only to an address
 * checked: a host cannot pass the check and then resolve elsewhere.
 */
export const publicLookup = (
  hostname: string,
  options: LookupOptions,
  reply: LookupReply
) => {
  void replyWith(hostname, options, reply);
};
