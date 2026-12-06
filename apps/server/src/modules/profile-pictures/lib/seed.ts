import { Effect } from "effect";

import { ProfilePictures } from "#/modules/profile-pictures/lib/service.ts";

/** Two 256×256 lossy WebPs, gradients, made with ffmpeg and cwebp. */
const SEED_PICTURES = [
  "UklGRsACAABXRUJQVlA4ILQCAADQGwCdASoAAQABPp1Oo04lpCMiICgAsBOJZ27g1X+C//i/R/YP858bvAOED9/n+7vyAKaU/eeoqfvPUAb/CFJ//4QpJf9Z//JyX99//////B//3f//mLf///k////8iOLP/bb1P/2LP//WX/xf//V7n///xf/+D///////h7//2f///g///+X/Wc8f/////g/6X//KX//5O///9RP////2f/+t/Hrf8tbf2WTf/+9fN////+5///vark7g/zv/+Q/QPwIoi/3dqs5EIREUGus3+REREQ5xEQREREQyIoEiIiIiGREREAAA/pkFf/5cl/b9/NTYx7ecH7LvzniAv10VzBu/2T9f/KO1vCphzbVW0Ni0iZdyxx3ZXdrY/5Rbhs72dAo6M2WxKAGTOOJMcimYVXpMv3Wbz0Wh9aX3HXJiIKvIo7y/OgyZKSzj/xrzad6rDwH7XXNLRI54T9LVUOcx7iIlDeQhOd9ZeaWl2YqyFcksxvpnExc1SPUfrxOaUJ4QDJ30ZsLCe6Ha6NDrrcD58VNP5JNjzSVT+07tnFs4RYQ4v+TTlMkuZx5lpjpr7whNcAjiyMLJs1h7K2HoZX/QaPfmoZw7YHDXrtbbiaVQsd1NyBnbq96u+5S3UgHL9sIB6boy34hbUZJQaV+BgLw/i/BxhV87VeKGJphitR+7xqniDp1FDuRYzMSqzOrpioGbQQ2uVU+vpsW4cfRqSzsbxi2gJvTZ8ujZ7Ljrj+4WQar8B6fxHzXIVWuVW3Z3G44a01z6rhKiS2fXrLBYVu2NjabDBX25abXzQcRTJiM/6+azi3W2OjCDZZgAtEWMzEqunORnS14mp5g/YXsvqo/46AAMqgzLeM0iyoMHrg/fJCwYAAAKUZNf/vljAZOpGXwAAAAWcgd0gAAAAMg0AAAAAAAAAA==",
  "UklGRsoBAABXRUJQVlA4IL4BAADwFACdASoAAQABPp1Oo04lpCMiICgAsBOJaW7hcnXuR5uWdfz/d35AHf5D9m/T2yc6iwOjrOfXaVBHdjlVaBqpRBQWd67QIvgxtG8XphkzUl3TS3wBDu5Y2CdpZbMins5PO9u0+fLMAR9ozCm/3imxYzOfc3lMeZ1ybp5b1G3pgjzrNj1DVZ6i/olEeVwiUe67cMolxgBc1ytD54Q8BGWiBdNZ8iec2O82yiZozB4bAADl8lNyh2P/5uN/0O/32+wW2e62HBc87M3znu0v8y4LnqytCPUVCbkQfjugnA+0f6uo33R9A4Dn4WLCmQzcDDA1KVWLyDbB0afYuyF0wHIJw4SugTL7KUJr91mjMUkXf2n+XWzlHVuJraLZt5xf7Rzql/Ab8I/g4/fvw1XSze0lq9pEvdXTOuv4Orbu/PnSauLeneHbm7NIc6ciGwKRsK5HAtlxoi8hAoyLtdSsHagAHyg0YKYl/t7cIGxDL6fg/tZGnNxYACeZjbdOsHlJXKBheGywfH6IGMd9CbfvSVWFCLitfEmSCuWy96g88YsAvrCQwAZTTcGkYz/GzCVp3c5IAOWaO6yQtg1fqnkQAA==",
].map((base64) => Uint8Array.from(Buffer.from(base64, "base64")));

export const seedProfilePictures = (userIds: readonly string[]) =>
  Effect.gen(function* seedPictures() {
    const pictures = yield* ProfilePictures;

    for (const [index, userId] of userIds.entries()) {
      const bytes = SEED_PICTURES[index % SEED_PICTURES.length];

      if (bytes !== undefined) {
        yield* pictures.set(userId, bytes).pipe(Effect.orDie);
      }
    }
  }).pipe(Effect.provide(ProfilePictures.layer));
