import type { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";
import type { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";

export type SeedHandle = (typeof DEV_USERS)[number]["handle"];

export interface SeedWish {
  readonly title: string;
  readonly url?: string;
  readonly imageUrl?: string;
  readonly price?: number;
  readonly note?: string;
  readonly archived?: typeof ArchiveReason.Type;
  readonly reservedBy?: SeedHandle;
  readonly comment?: string;
}

interface SeedSecretWish extends SeedWish {
  readonly addedBy: SeedHandle;
}

export type SeedAudience =
  | { readonly kind: "all-friends" }
  | { readonly kind: "only-me" }
  | {
      readonly kind: "some";
      readonly circles?: readonly string[];
      readonly friends?: readonly SeedHandle[];
    };

export interface SeedWishlist {
  readonly owner: SeedHandle;
  /** Unique per Owner: the seed skips a Wishlist whose Owner holds the name. */
  readonly name: string;
  readonly eventInDays?: number;
  readonly audience: SeedAudience;
  readonly wishes: readonly SeedWish[];
  readonly secretWishes?: readonly SeedSecretWish[];
}

interface SeedCircle {
  readonly owner: SeedHandle;
  readonly name: string;
  readonly members: readonly SeedHandle[];
}

export const FRIENDSHIPS: readonly (readonly [SeedHandle, SeedHandle])[] = [
  ["user", "friend"],
  ["user", "admin"],
  ["user", "alice"],
  ["user", "bastien"],
  ["user", "chloe"],
  ["user", "david"],
  ["user", "emma"],
  ["friend", "alice"],
  ["friend", "bastien"],
  ["alice", "bastien"],
  ["alice", "chloe"],
  ["alice", "emma"],
  ["chloe", "david"],
  ["emma", "felix"],
  ["felix", "gabrielle"],
];

interface SeedNotification {
  readonly user: SeedHandle;
  readonly friend: SeedHandle;
  readonly hoursAgo: number;
  readonly read?: boolean;
}

export const NOTIFICATIONS: readonly SeedNotification[] = [
  { friend: "emma", hoursAgo: 2, user: "user" },
  { friend: "chloe", hoursAgo: 26, user: "user" },
  { friend: "david", hoursAgo: 120, read: true, user: "user" },
  { friend: "bastien", hoursAgo: 5, user: "friend" },
  { friend: "alice", hoursAgo: 72, read: true, user: "friend" },
  { friend: "user", hoursAgo: 30, user: "admin" },
];

export const CIRCLES: readonly SeedCircle[] = [
  { members: ["alice", "chloe"], name: "Family", owner: "user" },
  { members: ["bastien", "david"], name: "Work", owner: "user" },
  {
    members: ["friend", "alice", "emma"],
    name: "Close friends",
    owner: "user",
  },
  { members: ["alice", "bastien"], name: "Climbing", owner: "friend" },
  {
    members: ["bastien", "chloe", "emma"],
    name: "Book club",
    owner: "alice",
  },
  { members: ["felix"], name: "Flatmates", owner: "emma" },
];

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=800&h=800&fit=crop&q=80`;

const userWishlists: readonly SeedWishlist[] = [
  {
    audience: { kind: "all-friends" },
    eventInDays: 45,
    name: "Birthday",
    owner: "user",
    secretWishes: [
      {
        addedBy: "alice",
        comment: "Splitting it with Alice",
        note: "Two seats, for the one in March",
        price: 11_000,
        reservedBy: "bastien",
        title: "Concert tickets",
      },
      { addedBy: "friend", price: 3500, title: "A plant for the balcony" },
    ],
    wishes: [
      {
        note: "Any colour but beige",
        price: 4500,
        reservedBy: "alice",
        title: "Wool scarf",
        url: "https://example.com/scarf",
      },
      {
        price: 2490,
        title: "The Left Hand of Darkness",
        url: "https://example.com/book",
      },
      { note: "Surprise me", title: "A board game" },
      {
        comment: "Got the white one",
        imageUrl: photo("1526170375885-4d8ecf77b99f"),
        price: 8990,
        reservedBy: "chloe",
        title: "Instant camera",
        url: "https://example.com/camera",
      },
      {
        archived: "Received",
        imageUrl: photo("1514228742587-6b1558fcca3d"),
        price: 1800,
        reservedBy: "friend",
        title: "Ceramic mug",
      },
    ],
  },
  {
    audience: { circles: ["Family"], friends: ["emma"], kind: "some" },
    eventInDays: 120,
    name: "Christmas",
    owner: "user",
    secretWishes: [
      { addedBy: "chloe", note: "Train included", title: "A weekend in Lyon" },
    ],
    wishes: [
      { price: 3200, title: "Italian cookbook" },
      { price: 1500, reservedBy: "chloe", title: "Wool socks" },
      {
        imageUrl: photo("1495474472287-4d71bcdd2085"),
        note: "One that grinds its own beans",
        price: 34_900,
        title: "Espresso machine",
        url: "https://example.com/espresso",
      },
    ],
  },
  {
    audience: { kind: "only-me" },
    name: "Ideas for later",
    owner: "user",
    wishes: [
      { price: 64_900, title: "Inflatable kayak" },
      { note: "Evening classes", title: "Japanese course" },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 30,
    name: "New flat",
    owner: "user",
    wishes: [
      {
        imageUrl: photo("1555041469-a586c61ea9bc"),
        note: "Green velvet, three seats. It has to go up four floors without a lift, so nothing over 2 metres long.",
        price: 89_900,
        title: "Sofa",
        url: "https://example.com/sofa",
      },
      {
        imageUrl: photo("1503602642458-232111445657"),
        note: "Two of them, for the kitchen counter",
        price: 12_000,
        reservedBy: "alice",
        title: "Bar stools",
      },
      {
        imageUrl: photo("1485955900006-10f4d324d411"),
        note: "Anything hard to kill",
        title: "A few plants",
      },
      {
        imageUrl: photo("1512820790803-83ca734da794"),
        price: 4500,
        title: "Books for the coffee table",
        url: "https://example.com/books",
      },
      { price: 3900, title: "Doormat" },
    ],
  },
  {
    audience: { circles: ["Close friends"], kind: "some" },
    eventInDays: 90,
    name: "Summer trip",
    owner: "user",
    wishes: [
      {
        imageUrl: photo("1572635196237-14b3f281503f"),
        price: 12_900,
        reservedBy: "emma",
        title: "Sunglasses",
        url: "https://example.com/sunglasses",
      },
      {
        imageUrl: photo("1520975916090-3105956dac38"),
        note: "Canvas, big enough for a towel and a book",
        price: 2500,
        title: "Beach tote",
      },
      { price: 1900, title: "Waterproof phone pouch" },
    ],
  },
];

const friendWishlists: readonly SeedWishlist[] = [
  {
    audience: { kind: "all-friends" },
    eventInDays: 22,
    name: "Christmas",
    owner: "friend",
    secretWishes: [
      {
        addedBy: "user",
        price: 4500,
        reservedBy: "bastien",
        title: "Climbing gym pass",
      },
    ],
    wishes: [
      {
        imageUrl: photo("1505740420928-5e560c06d30e"),
        price: 12_900,
        reservedBy: "user",
        title: "Headphones",
        url: "https://example.com/headphones",
      },
      {
        note: "Size 42",
        price: 8000,
        title: "Running shoes",
        url: "https://example.com/shoes",
      },
      { price: 2500, reservedBy: "alice", title: "Chalk bag" },
    ],
  },
  {
    audience: { circles: ["Climbing"], kind: "some" },
    eventInDays: -10,
    name: "Housewarming",
    owner: "friend",
    wishes: [
      { archived: "Received", price: 2900, title: "Doormat" },
      { price: 4000, reservedBy: "alice", title: "Olive tree" },
      {
        archived: "NoLongerWanted",
        imageUrl: photo("1503602642458-232111445657"),
        title: "Bar stools",
      },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 70,
    name: "Birthday",
    owner: "friend",
    wishes: [
      {
        imageUrl: photo("1546868871-7041f2a55e12"),
        note: "To track my runs, nothing fancier",
        price: 24_900,
        title: "Smartwatch",
        url: "https://example.com/watch",
      },
      {
        imageUrl: photo("1601925260368-ae2f83cf8b7f"),
        price: 4500,
        reservedBy: "bastien",
        title: "Yoga mat",
      },
      {
        imageUrl: photo("1484704849700-f032a568e944"),
        note: "Wired is fine",
        price: 7900,
        title: "Headphones for the office",
      },
      { note: "Anywhere with a view", title: "A day of climbing outdoors" },
    ],
  },
];

const aliceWishlists: readonly SeedWishlist[] = [
  {
    audience: { kind: "all-friends" },
    eventInDays: 200,
    name: "Wedding registry",
    owner: "alice",
    secretWishes: [
      { addedBy: "user", title: "A framed photo of the two of you" },
    ],
    wishes: [
      {
        comment: "The orange one, as on the list",
        price: 27_900,
        reservedBy: "user",
        title: "Dutch oven",
        url: "https://example.com/dutch-oven",
      },
      { note: "King size", price: 18_000, title: "Linen sheets" },
      { note: "Any amount helps", title: "Honeymoon fund" },
      { price: 15_900, reservedBy: "bastien", title: "Knife set" },
    ],
  },
  {
    audience: { circles: ["Book club"], kind: "some" },
    eventInDays: 75,
    name: "Birthday",
    owner: "alice",
    wishes: [
      { price: 6500, title: "Fountain pen" },
      { price: 2200, reservedBy: "chloe", title: "Poetry anthology" },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 15,
    name: "Housewarming",
    owner: "alice",
    wishes: [
      {
        comment: "Found them at the market",
        imageUrl: photo("1509042239860-f550ce710b93"),
        price: 6000,
        reservedBy: "emma",
        title: "Coffee cups, a set of four",
      },
      {
        imageUrl: photo("1459411552884-841db9b3cc2a"),
        note: "For the windowsill in the kitchen",
        price: 1500,
        title: "A small cactus",
      },
      {
        imageUrl: photo("1544787219-7f47ccb76574"),
        price: 3200,
        title: "Tea for two",
        url: "https://example.com/tea",
      },
    ],
  },
];

const otherWishlists: readonly SeedWishlist[] = [
  {
    audience: { kind: "all-friends" },
    eventInDays: 12,
    name: "Birthday",
    owner: "bastien",
    wishes: [
      {
        note: "Brown switches",
        price: 13_900,
        reservedBy: "user",
        title: "Mechanical keyboard",
      },
      { price: 3990, title: "Cascadia" },
      { archived: "AlreadyHave", price: 2500, title: "Bike lights" },
    ],
  },
  {
    audience: { friends: ["user", "alice"], kind: "some" },
    eventInDays: 30,
    name: "Baby shower",
    owner: "chloe",
    secretWishes: [
      {
        addedBy: "user",
        reservedBy: "alice",
        title: "Three evenings of babysitting",
      },
    ],
    wishes: [
      { price: 11_900, reservedBy: "alice", title: "Baby carrier" },
      { price: 2900, title: "Night light" },
      { note: "Picture books, in French", title: "Books for the little one" },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 22,
    name: "Christmas",
    owner: "david",
    wishes: [
      {
        imageUrl: photo("1603048588665-791ca8aea617"),
        note: "Jazz, anything from the 60s",
        title: "Vinyl records",
      },
      { price: 8900, reservedBy: "chloe", title: "Coffee grinder" },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 60,
    name: "Graduation",
    owner: "emma",
    wishes: [
      { price: 3500, title: "Laptop sleeve" },
      {
        imageUrl: photo("1553062407-98eeb64c6a62"),
        price: 9900,
        reservedBy: "felix",
        title: "Travel backpack",
      },
      { archived: "NoLongerWanted", price: 19_900, title: "Earbuds" },
    ],
  },
  {
    audience: { circles: ["Flatmates"], kind: "some" },
    name: "Moving out",
    owner: "emma",
    wishes: [
      {
        imageUrl: photo("1519710164239-da123dc03ef4"),
        price: 7900,
        title: "Standing lamp",
      },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 5,
    name: "Birthday",
    owner: "felix",
    wishes: [
      { price: 9500, reservedBy: "gabrielle", title: "Skateboard" },
      { price: 1500, title: "Sketchbook" },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 22,
    name: "Christmas",
    owner: "gabrielle",
    wishes: [
      {
        imageUrl: photo("1544787219-7f47ccb76574"),
        price: 4200,
        title: "Tea set",
      },
    ],
  },
  {
    audience: { kind: "all-friends" },
    eventInDays: 22,
    name: "Christmas",
    owner: "chloe",
    wishes: [
      {
        imageUrl: photo("1516035069371-29a1b244cc32"),
        note: "Second hand is perfect, as long as the lens is clean",
        price: 45_000,
        title: "A proper camera",
        url: "https://example.com/camera",
      },
      {
        imageUrl: photo("1523275335684-37898b6baf30"),
        price: 15_900,
        reservedBy: "alice",
        title: "A simple white watch",
      },
      {
        imageUrl: photo("1587829741301-dc798b83add3"),
        note: "A quiet one",
        price: 6900,
        title: "Keyboard",
      },
      { price: 2000, title: "Hand cream" },
    ],
  },
];

export const WISHLISTS: readonly SeedWishlist[] = [
  ...userWishlists,
  ...friendWishlists,
  ...aliceWishlists,
  ...otherWishlists,
];
