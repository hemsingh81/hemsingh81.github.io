---
title: Rang Manch · Case 6 · The ticket anybody could print
track: The Security Case Files
date: 2026-12-23
summary: The play starts in eighteen minutes, the gates have shown green for everybody, and 212 people have no chair. Six of them are the team of Tala Chabi.
guess: A
decide: B
---

An open-air theatre sells tickets with a secret-looking code. The code is encrypted, and everybody finds that very safe. Then too many people come, and each of them has a ticket that the gate has accepted. This chapter teaches the tools of cryptography by their promises: what each one gives you, and what it never said. You'll need them for tickets, tokens, passwords and backups.

## Learning objectives

After reading this page, you'll be able to:

- Say what encoding, hashing, encryption, a MAC and a signature each promise, and what they don't.
- Choose between one shared key and a key pair, by asking who checks and who may create.
- Stop a real ticket from being used twice, also when a gate is offline.
- Change keys without a bad evening, and avoid the usual traps of signed tokens.
- Store passwords properly, and write a first plan for post-quantum cryptography.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

At Rang Manch, 212 people stand in the hall with accepted tickets, and their seats are taken. 171 are too many, because exact copies of real tickets came too. The other 41 have a ticket whose code was changed: for another seat, and never sold.

The code on the ticket was *encrypted*. That made it unreadable. But nothing in it proved that the theatre had made it, or that nobody had changed it. And no gate wrote down which tickets had been used.

**Unreadable isn't genuine, and genuine isn't unused.** Those are three promises, and they need three tools.

The repair: the ticket office *signs* each ticket with a private key, and the gates check it with a public key. Each ticket number opens a gate once, because there's one list of used tickets. An old ticket punch in the form of a crocodile had always known this.

This card sums up the case.

| Card | The paper that looks right |
|---|---|
| The trick | Somebody copies a real ticket, coupon or token, or changes one, and the checker accepts it |
| What was trusted | That a code which looks secret must be genuine and new |
| Who should have checked | The gate: is it from us, unchanged, for tonight, and not used yet? |
| First sign in the logs | The same number more than once, or a valid-looking number that was never sold |
| Guard that stops it | A signature or a MAC for "genuine", and a list of used numbers for "once" |
| Guard that notices it | An alarm on repeated numbers and on tickets without a sale |
| Guard that limits the damage | Short validity, one event and one gate for each ticket, keys that can be changed quickly |
| Cheapest first step | Show the same test ticket at two gates, and see what happens |
| What the guards can't do | They can't tell which of two people with the same ticket is the honest one |

> **Related tracks:** [Signed tokens in depth](#sec-tokens/h-signing-algorithms-who-can-check-and-who-can-mint) · [Hashing, encryption and encoding in .NET](#sec-owasp-web-api/h-9-cryptographic-failures-md5-and-the-difference-between-hashing-encryption-and-encoding) · [Keys in a vault](#sec-managed-identity) · [Repeats and the inbox](#messaging-outbox)

## Words you need

Many of these words are used as if they meant the same. They don't.

| Word | Simple meaning |
|---|---|
| Encoding | Writing the same thing in other characters. Anybody can turn it back; there's no key |
| Hash | A short fingerprint of a text. No key, and no way to calculate back |
| Encryption | Hiding the content from everybody without the key |
| Authenticated encryption | Hiding, and noticing each change |
| MAC, HMAC | A check value made with a **shared** secret key. HMAC is the most common kind, built from a hash |
| Signature | A check value made with a **private** key. Everybody with the public key can check it |
| Replay | Using a real, unchanged message a second time |
| Nonce | A number that's used only once with a key |
| JWT | A common form for signed tokens, in three parts with dots |
| Key id (kid) | A label that says which key was used |
| Salt | A random value for each password, stored beside the hash |
| Post-quantum | Methods that should also resist a large quantum computer |

## 1 · The call

**Saturday 13 June 2026, 19:27. The entrance hall of Rang Manch, an open-air theatre near Lucknow.**

For once, nobody calls. The team is already there. Gopinath of Pothi Bazaar has sent them six tickets, to say thank you. He was so proud that he put a photo on the page of his shop: a novel, a glass of tea and the six tickets, neatly side by side.

Ratnakar arrives first. The gate looks at his ticket and turns green. He finds seat K12. In it sits a lady with an umbrella and a large bag of peanuts.

"That's my seat," says Ratnakar politely.

"No," says the lady, just as politely, and shows him her ticket. K12. The gate was green for her too.

Five minutes later, all six stand in the entrance hall again. More and more people come back from the rows, with a ticket in one hand and a blanket in the other. At 19:40, a colleague counts them. **212.**

In the middle stands Urvashi Kapoor, head of ticketing. She has a radio in each hand. "All green!" she says into one of them. "I *know* they're all green!"

"Good evening," says Damayanti. "We're a security practice. We've also lost our seats."

Urvashi looks at her for a second. "The tickets are safe," she says. "They're *encrypted*. Nobody can read them. We paid extra for that."

"I believe you," says Damayanti. "And what did we trust them to *say*?"

At the wall stands the old doorkeeper, in his good uniform. He worked at the gate for 31 years, until the scanners came. From his belt hangs a ticket punch in the form of a green crocodile. He says nothing. But he looks at the scanners as a cook looks at a microwave.

These are the numbers of the evening. Urvashi knows them by heart.

| Metric | Value |
|---|---|
| Seats | 6,400 |
| Tickets sold | 6,180, so 220 seats are free |
| Gates | 8, with 24 rented phones as scanners |
| Green lights until 19:40 | 6,114 |
| People without a seat | 212 |
| So people who sit in a seat | 6,114 − 212 = 5,902 |
| Start of the play | 20:00 |

**Your guess.** The gate showed green for all of them. How can 212 people have a good ticket and no seat?

- **A.** The code on the ticket couldn't be read, but nothing proved who made it, and no gate remembered a used one.
- **B.** The shop sold some seats twice, because two buyers paid for the same seat in the same second on the last day.
- **C.** Somebody took the secret key from one of the rented phones, and used it to make new tickets for free.

## 2 · How it should work

A ticket makes four promises to the gate. *It comes from us. Nobody has changed it. It's for tonight. It hasn't been used.*

The first two are about the *paper*, and cryptography can prove them. The third is a comparison. The fourth is about the *past*, and no code can carry it. For that, somebody must remember.

```mermaid
flowchart TD
  buyer["Buyer"]
  office["Ticket office<br/>private key"]
  ticket["Ticket<br/>content and signature"]
  gate["Gate<br/>public key"]
  used["List of used tickets<br/>one for all gates"]
  green["Green"]
  red["Red, go to the help desk"]
  buyer -- "pays" --> office
  office -- "signs" --> ticket
  ticket --> gate
  gate -- "genuine and for tonight" --> used
  gate -- "not genuine" --> red
  used -- "first time" --> green
  used -- "seen before" --> red
```

- **The ticket office** is the only place that can create a ticket. It has the private key.
- **The gate** can check, but can't create. A lost phone is a pity, and no disaster.
- **The list of used tickets** answers the only question that the paper can't.

Now the tools. Many crypto mistakes are a wrong line in this table.

| Tool | Key | Hides the content? | Shows a change? | Shows who made it? |
|---|---|---|---|---|
| **Encoding** (Base64, the square code) | None | No | No | No |
| **Hash** (SHA-256) | None | Not for things that can be guessed | Only if the right hash comes to you by a safe way | No |
| **Encryption alone** (AES in counter mode) | Shared | Yes | **No** | **No** |
| **Authenticated encryption** (AES-GCM) | Shared | Yes | Yes | Somebody with the shared key |
| **MAC** (HMAC-SHA-256) | Shared | No | Yes | Somebody with the shared key |
| **Signature** (Ed25519, ECDSA, RSA) | Pair | No | Yes | The holder of the private key |

Encryption usually doesn't hide *how long* the content is. And look for a column "used only once". There isn't one. **None of these tools promises that.**

### One request, step by step

This is a ticket at a gate, as it should be. The numbers are those of the four promises.

```mermaid
sequenceDiagram
  participant V as Visitor
  participant G as Gate phone
  participant L as Used list
  V->>G: Shows ticket 771204
  G->>G: 1 and 2. Is the signature right for this content?
  G->>G: 3. Is it for tonight?
  G->>L: 4. Mark 771204 as used, if it's new
  L-->>G: Done, it was new
  G-->>V: Green
  V->>G: A friend shows a copy of 771204
  G->>L: Mark 771204 as used, if it's new
  L-->>G: No, used at 19:02 at gate 3
  G-->>V: Red, please go to the help desk
```

"Mark it if it's new" is one step, not two. If a gate first asks and then writes, two copies at two gates can both get a yes.

### Who trusts whom

Here are the beliefs of that evening.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Gate | A code that can be decrypted was made by us | **No** | Nobody; everybody just believed it |
| Gate | Each ticket comes once | **No** | Nobody since 2023 |
| Buyers | A photo of a ticket is only a photo | No | They're happy and want to share it |

### Its family

Copies and changes are old tricks. These are their relatives in software.

| Relative | In one line |
|---|---|
| Changed content | A coupon, cookie or price in a link is changed, and the server believes it |
| Replay | A real "please pay" message is sent again |
| Forged token | A JWT is accepted without a proper check of the signature |
| Wrong evening | A real token for system A is accepted by system B |

## 3 · The day it went wrong

In the logs, it was one evening. In truth, it was two sensible decisions, some months apart, three years ago.

### Why it looked right

When the theatre changed to codes, somebody asked a good question: "Can strangers read the names and seats?" So the content was encrypted. On the ticket stood proudly: *Safe, encrypted ticket.*

And in the first months, there really *was* a list of used tickets. Each phone asked a server on the internet. Then came the festival of 2023. 6,000 people stood in the field with their phones, the network broke down, and the queue reached the main road. A colleague switched the question off, and everybody cheered.

His comment in the code says: "for now".

### What happened

These are the times of the evening.

| Time | Event |
|---|---|
| Friday evening | Happy buyers share photos of their tickets |
| Saturday, 18:00 | The gates open. The scanners work well: 0.8 seconds for each visitor |
| 18:50 | The first two people argue politely about a seat |
| 19:15 | About 40 people stand in the hall |
| 19:32 | The team of Tala Chabi has lost all six seats |
| 19:40 | 212 people stand in the hall. 278 buyers are still on their way |
| 20:00 | The play should start |

### The war room

There's no table, so they stand around a popcorn machine. The chat is on Urvashi's phone.

```plaintext
#gate-help                                Saturday 13 June, evening

urvashi     19:35  about 200 people, all green. is the scanner broken?
padmaja     19:36  what does "green" mean? what does the phone ask?
urvashi     19:36  if it can open the code
trivikram   19:37  and who made the code?
urvashi     19:37  we did! nobody else can open it
trivikram   19:38  I asked who made it. not who can open it
somnath     19:38  someone has stolen the key! from a rented phone!
ratnakar    19:39  19:43 minus four. how often was K12 scanned?
urvashi     19:40  we don't count that
ratnakar    19:40  please count
urvashi     19:41  ... ten times
kalindi     19:41  may I ask who looks at used tickets, please?
urvashi     19:42  well. the crocodile did
```

### You decide

It's 19:42. The play starts in 18 minutes, and it's getting dark. What do you do first?

- **A.** Stop the entry at all gates, and compare the identity card of each visitor with the list of buyers.
- **B.** Give all gates one shared list of sold and used tickets, and find free seats for the people in the hall.
- **C.** Change the secret key at once, and send it to all scanners, so that false tickets can't be opened any more.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It might find the right buyers. But 6,114 people are inside already, and 278 more are coming. It takes hours, and most tickets were bought for friends. You'd punish everybody for a problem of 212 people.

**B.** This is the best choice. The list of sold seats exists, and so does the list of scans. Padmaja puts both on one laptop, and the gates ask it over a small local network. It takes nine minutes. From now on, each ticket opens a gate once, and only if its order bought exactly this seat. And 220 seats are free: enough for 212 people.

**C.** It feels like changing the lock. But every *real* ticket was made with the old key, so the 278 buyers on their way would all see red. And the copies are real codes, so no key tells them from the originals.

</details>

## 4 · Following the tracks

The play starts at 20:09. All 212 people sit, and eight chairs stay empty. Urvashi has decided that nobody pays tonight and nobody is asked where the ticket came from. Many of them have paid somebody, only not the theatre.

On Monday 15 June, she climbs the stairs to Tala Chabi. In her bag, she has the logs and the crocodile.

### Step 1 · Count each code

First Ratnakar asks how often each code was scanned.

```sql
SELECT times_shown, count(*) AS codes, times_shown * count(*) AS scans
FROM  (SELECT code, count(*) AS times_shown
       FROM   scans
       WHERE  scanned_at >= TIMESTAMP '2026-06-13 18:00'
         AND  scanned_at <  TIMESTAMP '2026-06-13 19:40'
       GROUP  BY code) AS per_code
GROUP  BY times_shown
ORDER  BY times_shown;
```

| times_shown | codes | scans |
|---|---|---|
| 1 | 5,924 | 5,924 |
| 10 | 19 | 190 |

5,924 + 190 = 6,114. That's all of them. So 19 codes were shown ten times each: one real visitor and nine more. That's 19 × 9 = **171** people too many.

212 − 171 = 41. Who are they?

The table of orders gives an answer to guess B too. There are 6,180 orders for 6,180 different seats. The shop has sold no seat twice.

### Step 2 · Look at the 41

Among the 5,924 codes that came once, 41 don't match any sold ticket. Here are three of them.

```plaintext
code opened  order in it  seat in it  seat of this order  green?
yes          40112        C14         C13                 yes
yes          40112        C15         C13                 yes
yes          40377        F02         F20                 yes
```

- Order 40112 is real, but it was for C13. Seat C14 was sold to somebody else.
- All 41 codes carry one of only **3** real order numbers.
- The phone opened each one without a complaint. It looked at the first characters, found "Rang Manch, 13 June", and turned green.

"So somebody had three real tickets," says Trivikram, "and made neighbours for them."

### Step 3 · Read what the gate asks

This is the heart of the scanner program. It's the weak version.

```python
def scan(code, key):
    text = decrypt(code, key)              # AES in counter mode: it hides, no more
    if text.startswith("RM;2026-06-13;"):
        return "green"
    # ask the server if this ticket was used: off for now, network too slow (2023)
    return "red"
```

Now the important point, and it surprises many good engineers. **This kind of encryption doesn't notice changes.** If somebody changes one character of the hidden text, the phone still opens it. The result is just a slightly different text. There's no error, because no part of the code says "this is how it must be".

Think of a letter in invisible ink. You can't read it. But you can still put a stain on it, and nobody will know that the stain wasn't there before.

### Step 4 · Ask the crocodile

Urvashi puts the old punch on the table. It's painted green, with one eye missing. When you press the tail, the teeth cut a small moon into the paper.

Somnath bites a moon into his notebook. Then another one. "What was it for?" he asks.

"For the holes," says Urvashi. "So that a ticket couldn't..." She stops.

Digambar takes the empty glasses from the table. "My uncle once went in with a ticket that had a moon already," he says. "He got as far as the crocodile."

"It wasn't a decoration," says Damayanti. "It was your *list of used tickets*. When the scanners came, someone made a table: what must the new system do? Print. Read. Show green. Did anybody write down what the crocodile did?"

Urvashi shakes her head slowly. "We thought it was only his habit."

### Red herring: "Somebody has stolen the key"

Somnath's theory isn't silly. The key was in 24 rented phones, which travel from one event to the next. With the key, anybody could create perfect tickets. So the team tests it.

- **What would a thief of the key do?** Make fresh tickets for the best seats. But all 41 use one of three real orders. And the front part of each code, a random start value, is exactly that of the three real tickets.
- **And the other 171?** They're copies, character by character. A copy needs no key at all.
- **Where did the 19 originals come from?** 11 of them can be found in public photos. Six are in *one* photo, between a novel and a glass of tea.

**Ruled out** for this evening. But Trivikram takes a red label and writes on it: *One key in 24 pockets.* The theory was wrong, and the weak point is real.

### The root cause

**The theatre asked "can I open this code?" and thought that the answer meant "it's genuine, and it's new".**

- Encryption promised to *hide* the content, and it kept its promise. Nobody had asked it for more.
- Nothing proved who had made the code. A changed code opened as easily as a real one.
- The list of used tickets was switched off on a bad evening in 2023, "for now". Nobody had a date for "now".
- The old punch had done this job for 31 years. It wasn't in any document, so the new system didn't get it.

Nobody was stupid. The word "encrypted" sounds like "safe", and it was printed on every ticket.

**What did we trust? That something unreadable must be real. Who checked it? A crocodile, until it was retired.**

## 5 · The repair

"So we need stronger encryption?" asks Urvashi.

"We need *none*," says Trivikram. "The seat number isn't a secret. It's printed next to the code."

### Phase A · Stop the harm

The next play is on Friday 19 June. These steps are done before.

| Action | Side effect |
|---|---|
| All gates ask one laptop on a local network: was this ticket sold, and is it unused? | One scan takes 1.3 seconds instead of 0.8, and somebody must guard the laptop |
| A help desk with a list of buyers stands beside gate 1 | Two more colleagues each evening |
| The rented phones are cleaned, and the old key is removed | None. The new gate program doesn't need it |
| A friendly note with each ticket: "Please don't post a photo of the code" | Some people read it, and most don't |
| Report to the payment partner and the police, after a talk with the legal team | Half a day of paperwork |

If a gate can *always* ask a list, a long random ticket number is enough. Signatures are for the evening when the network is gone.

### Phase B · Close the door for good

This takes two weeks. The team starts with the promises, and only then looks for tools.

**1. Write down which promise you need.**

"From us and unchanged" needs a signature, because it must also work offline. "For tonight and this gate" needs two fields that the gate compares. "Not used" needs a list with memory. And "strangers can't read it" isn't needed at all, because the name is taken out of the code.

**2. One shared key, or a pair?**

With a **MAC**, the same key creates and checks. That's simple, and right when both sides are *you*. This is HMAC in Python.

```python
import base64, hashlib, hmac, json, secrets, string

KEYS = {"k1": secrets.token_bytes(32)}                 # in real life: from the vault

def pack(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")

def tag(kid, body):
    return pack(hmac.new(KEYS[kid], f"ticket.v1.{kid}.{body}".encode(), hashlib.sha256).digest())

def make(ticket, kid="k1"):
    body = pack(json.dumps(ticket).encode())
    return f"{kid}.{body}.{tag(kid, body)}"

def check(code):
    parts = code.split(".")
    if len(parts) != 3 or parts[0] not in KEYS:
        return None
    kid, body, got = parts
    if not hmac.compare_digest(got.encode(), tag(kid, body).encode()):
        return None                                    # first check, only then read
    return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))

good = make({"id": 771204, "show": "2026-06-19", "seat": "K12"})
assert check(good)["seat"] == "K12"

letters = string.ascii_letters + string.digits + "-_."
changed = [good[:i] + c + good[i + 1:] for i in range(len(good)) for c in letters if c != good[i]]
assert all(check(code) is None for code in changed)
print(len(changed), "tickets with one changed character, 0 accepted")
```

- The test tries *every* possible change of one character. The old program would have opened many of them.
- The program checks first and reads the content afterwards. Before that, it's only text from a stranger, as in [Case 5](#lock-c05).
- `compare_digest` takes the same time for a nearly right and a totally wrong value, so the time tells nothing.

But where would this key live? In 24 rented phones. And whoever can *check* with it can also *create*. That's why the theatre takes a **key pair** for the gates. This is JavaScript for Node, with Ed25519.

```javascript
import { generateKeyPairSync, sign, verify } from "node:crypto";

const office = generateKeyPairSync("ed25519");            // private key: ticket office only
const GATE_KEYS = new Map([["2026-06", office.publicKey]]); // this is all that a phone gets

const pack = (data) => Buffer.from(data).toString("base64url");

function issue(kid, ticket) {
  const content = `v1.${kid}.${pack(JSON.stringify(ticket))}`;
  return `${content}.${pack(sign(null, Buffer.from(content), office.privateKey))}`;
}

function check(code, show, gate) {
  const [version, kid, body, sig, ...more] = code.split(".");
  if (version !== "v1" || !sig || more.length) return "red: not our form";
  const key = GATE_KEYS.get(kid);
  if (!key) return "red: unknown key";
  const content = Buffer.from(`${version}.${kid}.${body}`);
  if (!verify(null, content, key, Buffer.from(sig, "base64url"))) return "red: not genuine";
  const ticket = JSON.parse(Buffer.from(body, "base64url"));
  if (ticket.show !== show) return "red: another evening";
  if (ticket.gate !== gate) return "red: another gate";
  return `genuine, now ask the list for ${ticket.id}`;
}

const real = issue("2026-06", { id: 771204, show: "2026-06-19", seat: "K12", gate: 3 });
const [v, k, , s] = real.split(".");
const other = pack(JSON.stringify({ id: 771204, show: "2026-06-19", seat: "A01", gate: 3 }));
console.log(check(real, "2026-06-19", 3));
console.log(check(real, "2026-06-20", 3));
console.log(check([v, k, other, s].join("."), "2026-06-19", 3));
console.log(check(real.replace("2026-06", "2020-01"), "2026-06-19", 3));
```

It prints "genuine" for the real ticket, and "another evening", "not genuine" and "unknown key" for the other three.

- The *gate* decides which method is used: one key id, one method. The ticket can't choose. Part 4 shows why.
- A signature hides nothing. Everybody can read the seat, so the name isn't in it.
- A signature says "made with this private key". It doesn't say "true", "fresh" or "unused".

**3. Make it work once, also offline.**

One table remembers. Its primary key lets the first one win, even if two gates ask in the same moment.

```sql
CREATE TABLE used_tickets (
  ticket_id  bigint PRIMARY KEY,
  gate       integer NOT NULL,
  used_at    timestamptz NOT NULL DEFAULT now()
);

INSERT INTO used_tickets (ticket_id, gate)
VALUES (771204, 3)
ON CONFLICT (ticket_id) DO NOTHING
RETURNING ticket_id;
-- one row back: green. No row back: this ticket was used before.
```

The list stores the ticket *number*, and not the picture of the code. The same ticket could be written in a slightly different way.

And when the network fails, as in 2023? Two gates that can't talk can't know about each other. No cryptography changes that. So the team makes the problem smaller. Each ticket is valid at **one** gate only, and each gate has a small box with a cable and its own list. The internet isn't needed at all.

Before the gates open, the box also loads the cancelled numbers. After that, no ticket can be passed on.

This diagram shows the life of one ticket.

```mermaid
stateDiagram-v2
  [*] --> Sold: payment, signature
  Sold --> Used: first scan
  Sold --> Cancelled: given back or resold
  Cancelled --> [*]: a new ticket with a new number
  Used --> Outside: goes out in the break
  Outside --> Used: comes back with the re-entry card
  Used --> [*]: the play is over
```

A copy is still a problem for the *honest* buyer: if the copy comes first, the buyer sees red. So the app shows the code only from two hours before the play. For paper tickets, the help desk looks at the order and decides.

**4. Know the traps of ready-made tokens.**

For web systems, don't invent your own form. Take a JWT and a good library. RFC 8725, the official list of advice, exists because of mistakes like these.

| Trap | The guard |
|---|---|
| The token says which method checks it, even "none" | The checker has a fixed list of methods |
| A public key is accepted as if it were a shared secret | One key, one method |
| The program *decodes* the token and never *verifies* it | One function for both, and a test with a changed token |
| A real token for another system, or from last year | Check the issuer, the audience and the expiry time |
| A short, human password as the HMAC key | 32 random bytes from a machine |

[Tokens in depth](#sec-tokens/h-when-the-token-chooses-the-lock-alg-none-and-key-confusion) shows them slowly.

**5. Plan how keys change.**

Each code carries a key id. A change has four steps, and nobody at the gate notices.

1. Create the new pair in the vault. The private key never leaves it; the office sends the content and gets a signature back.
2. Give the new *public* key to all gates. They now know two.
3. Sign new tickets with the new key.
4. Remove the old public key when the last play with old tickets is over.

If a private key is ever stolen, step 4 comes at once, and all open tickets are made again. So the office practises this twice a year. Not every vault offers Ed25519. ECDSA with P-256 is a common choice too.

**6. Encrypt what's really secret, and use the authenticated kind.**

Some visitors tell the theatre about their health, so that it can reserve a place for a wheelchair. *That* must be hidden. It isn't on the ticket. It's in the database, encrypted with AES-GCM. This is C#.

```csharp
using System.Security.Cryptography;

static byte[] Seal(byte[] key, byte[] text, byte[] belongsTo)
{
    var nonce = RandomNumberGenerator.GetBytes(12);        // new for every message
    var hidden = new byte[text.Length];
    var tag = new byte[16];
    using var aes = new AesGcm(key, tag.Length);
    aes.Encrypt(nonce, text, hidden, tag, belongsTo);
    return [.. nonce, .. hidden, .. tag];
}

static byte[] Open(byte[] key, byte[] data, byte[] belongsTo)
{
    var text = new byte[data.Length - 28];
    using var aes = new AesGcm(key, 16);
    aes.Decrypt(data.AsSpan(0, 12), data.AsSpan(12, text.Length), data.AsSpan(data.Length - 16),
                text, belongsTo);                          // throws if anything was changed
    return text;
}
```

- `belongsTo` is the order number. It isn't hidden, but it's protected. So nobody can move the note of one visitor to another one.
- The nonce must never repeat with the same key. With GCM, a repeat breaks the protection badly.
- Often, the encryption of your database service and of HTTPS is enough. Add your own only if you can say against whom.

**7. Passwords: a slow hash, never encryption.**

Trivikram also finds the table of the gate staff. The passwords are stored as SHA-256. That's a good hash, and wrong for this job: it's *fast*. Whoever copies the table can try guesses at enormous speed.

A password needs a slow hash with a salt for each person. OWASP recommends Argon2id first, with at least 19 MiB of memory, 2 rounds and 1 thread. In Python, that needs the package `argon2-cffi`. So this example uses PBKDF2 from the standard library, with the 600,000 rounds that OWASP gives for it.

```python
import hashlib, hmac, os, time

def store(password, rounds=600_000):
    salt = os.urandom(16)
    value = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, rounds)
    return f"pbkdf2-sha256${rounds}${salt.hex()}${value.hex()}"

def correct(password, saved):
    _, rounds, salt, value = saved.split("$")
    again = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
    return hmac.compare_digest(again.hex(), value)

saved = store("a green crocodile bites the moon")
begin = time.perf_counter()
print(correct("a green crocodile bites the moon", saved), correct("crocodile", saved))
print("slow on purpose:", time.perf_counter() - begin > 0.02)
print("same password, other value:", store("x", 1000) != store("x", 1000))
```

The rounds are saved with the value. So you can raise them later, one person at a time, at the next sign-in.

> **Wait, why this?** Somnath asks: *"Why not simply encrypt AND sign everything? Then we have all promises at once!"*
>
> **Reasons and costs** (Trivikram, with 40 keys in his hand):
> - Each key needs a home, an owner and a plan for its change. An extra key is extra work for years.
> - It hides the real question: which promise do we need? They'd still have forgotten "only once".
> - *When both are right:* for content that travels through strangers' hands and is really private, such as a medical letter. Then use a ready format, and don't combine the parts yourself.

**8. A first plan for post-quantum.**

A large quantum computer could break today's *key pairs*: RSA, ECDSA, Ed25519 and the usual key exchange. Hashes, HMAC and AES with long keys are much less affected. In October 2026, NIST published its final report on the change. All of today's key-pair signatures are "deprecated" after 2030 (still allowed, but at your own risk) and disallowed in its standards after 2035.

What does a theatre do with this? It writes one page.

- **What must stay secret for ten years?** The health notes. Somebody could record the traffic today and open it later. So the *key exchange* of HTTPS comes first. The new standard for it is ML-KEM, often used together with a classic method. Update your platforms, and check if it's on.
- **Tickets live for weeks.** A false ticket of 2026 is worth nothing in 2040. So signatures can wait a little.
- **There's a size problem.** An Ed25519 signature has 64 bytes. ML-DSA-44, the smallest version of the new ML-DSA standard, has 2,420. The largest QR code holds 2,953 bytes. Written in Base64, like our tickets, the new signature alone needs 3,227. It doesn't fit.
- **Stay ready to change.** The code begins with `v1` and a key id, so a `v2` is possible.

### The design after

This is the new way from the office to the gate. The gate has no secret any more.

```mermaid
flowchart TD
  vault["Key vault<br/>private key"]
  office["Ticket office"]
  ticket["Ticket<br/>number, show, seat, gate"]
  phone["Gate phone<br/>public keys only"]
  box["Gate box by cable<br/>used and cancelled"]
  desk["Help desk<br/>orders, re-entry card"]
  alarm["Alarm<br/>repeats, bad signatures"]
  office -- "please sign" --> vault
  vault -- "signature" --> office
  office --> ticket
  ticket --> phone
  phone -- "genuine" --> box
  phone -- "red" --> desk
  box -- "used before" --> desk
  box --> alarm
  phone --> alarm
```

### Did it work?

These are the numbers on 5 July, after nine more evenings.

| Measure | 13 June | After |
|---|---|---|
| People with a green light and no seat | 212 | 0 in nine evenings |
| Changed codes that got a green light | 41 | 0 of 58 attempts |
| Copies that got a green light | 171 | 0 of 96 attempts |
| Time for one scan | 0.8 s | 1.1 s |
| Secrets in rented phones | 1, the one for everything | 0 |

And what got worse?

- **Queues are a little longer.** 0.3 seconds more for each of 6,000 visitors is 30 minutes, shared by 24 phones.
- **People couldn't come back.** On the first evening, 140 visitors went out for tea in the break and saw red. The theatre had forgotten that "used" isn't "finished".
- **Friends can't just send a photo any more.** They must pass the ticket on in the app, which cancels the old number and makes a new one.

## 6 · Same trick, five other places

Whenever something is accepted because it looks right, ask for the promises. In one of these places, all this cryptography would be too much.

### Scenario 1 · Open source: the fingerprint beside the file

A project offers a program for download. Beside it stands a SHA-256 hash: "Compare this, and you're safe." 30,000 people download it each month.

The hash shows whether the file was damaged on the way. But it stands on the *same* server. Whoever can change the file can also change the hash. A hash has no key, so it says nothing about who made it.

The guard is a signature. The private key isn't on the web server, and users get the public key by another way, for example from the package system.

Watch how users get the public key the first time. If it lies beside the file too, you're back at the beginning.

### Scenario 2 · Bank: the message that says "paid"

A payment partner tells a shop by webhook: "Order 5512 is paid." There are 8,000 such messages a day. Each one carries an HMAC, made with a key that only the two know.

A shared key is right here, because there are only two sides. But a real message can come twice, by accident or on purpose. Then the shop sends the shoes twice.

So the time and a message id are part of the protected content. The shop refuses messages older than five minutes, and it saves each id for longer than that. An [inbox table](#messaging-outbox) does this job well.

Watch the raw text. Calculate the HMAC over the bytes that arrived. If your framework writes the content again, a space may move, and good messages fail.

### Scenario 3 · Mobile game: the high score from the bus

A puzzle game with a million players works offline. The app calculates the score, puts an HMAC on it, and sends it later. Soon, someone has 99,999,999 points.

The key was inside the app, so it was on a million phones. What's in the app isn't a secret, however well it's hidden.

The better guard isn't cryptography. The app sends the *moves*, and the server plays them again and counts.

Watch the effort. For a list among friends, a simple limit is enough.

### Scenario 4 · Garage door: the radio message in the driveway

A maker of garage doors builds 50,000 remote controls a year. The first model sends the same encrypted message each time: "open". Nobody can read it. But nobody has to. It's enough to record it, and to send it again in the evening.

The repair is a counter. Each press counts one up, and the counter is protected with a MAC. The door accepts only numbers that are higher than the last one. A recorded message is old, and the door stays closed.

Watch the device's life. A door hangs for 20 years. So each control has its own key, and an owner can delete a lost one without a visit from the maker.

### Scenario 5 · School kitchen: 120 lunch coupons

A small school wants lunch coupons for 120 pupils. A keen parent proposes signed codes, a key vault and a change of keys each term.

Here, the usual guard is **too much**. The kitchen has one door, one cook and a network that works. A signature is for a checker who can't ask anybody. This one can.

The better choice is a list. Each coupon has a long random number from a secure generator. The cook's tablet looks it up: does it exist, and is it new today? That proves both, genuine and unused, with one table and no key.

Watch the numbers. They mustn't be 1 to 120, or somebody will guess tomorrow's lunch. And if the tablet breaks, the cook knows all 120 pupils anyway.

## 7 · A new key on the board

**Tuesday 7 July 2026, 11:30. Tala Chabi.**

Urvashi has brought a new thing: a small green card. *Re-entry*, it says. In one corner there's a hole in the form of a moon.

"One hundred and forty people wanted their tea in the break," she says. "The system said: used. And it was right. So I had to give them something when they go out." She smiles. "Something that's difficult to copy in ten minutes, in the dark. And quick."

"No," says Padmaja. "Really?"

"He started again last Friday. In his good uniform."

"And the crocodile?" asks Somnath.

"Bites better than ever."

Somnath still has the page with the two moons in his red notebook. Under them, he has written: *I said that the key was stolen. But nobody needed a key. You can copy what you can't read.* And below: *When you replace something old, first ask what it does. Also if it's green.*

"May I?" asks Trivikram. He takes the old key that Damayanti gives him, a small one with fine teeth, and ties a label to it:

> *"We couldn't read it, so we thought it was real."*

Ratnakar hangs it up. He was in the theatre again last Friday, in K12. The play began at 20:04, he says. "Minus four. So they were on time."

The telephone rings. "Gaadi Seva, car repairs," says a voice. "We did a normal update this morning. Now our deploy key is deploying, and none of us is."

"What was in the update?" asks Kalindi.

"Thirty-one packages," says the man. "They all had such friendly names."

**→ Next: [Case 7 · The package with the friendly name](#lock-c07)**

## Which guard, when

Start with the promise that you need, and not with the tool that you know.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| One system creates and checks | HMAC, key in a vault | A random number and a lookup | Encryption without a check value |
| Many check, and only one may create | A signature with a key pair | HMAC, if all checkers are your own servers | One shared key on many devices |
| Something may work only once | A list with a unique number, marked in one step | Very short validity | A signature |
| Checkers are offline | Signature, plus one fixed checker for each item | Signature and a later comparison | A list on the internet |
| Content must stay secret | Authenticated encryption (AES-GCM), or HTTPS and the encryption of the platform | Leave the secret out | Base64 |
| Passwords of people | Argon2id with a salt, or no own passwords at all | PBKDF2 with many rounds | SHA-256, or encryption |

The three layers, in one line each:

- **Stop:** a signature for "from us and unchanged", and a list for "only once".
- **Notice:** repeated numbers, bad signatures and tickets without a sale set off an alarm.
- **Limit:** one event and one gate for each ticket, short validity, and no secret at the gate.

## Use it in your own project

This is a list for Monday.

- [ ] Search your documents for "encrypted" and "safe". For each one: which promise is meant?
- [ ] Take one signed token on your test system. Change one character. Is it refused?
- [ ] Use the same coupon, link or message twice. What happens the second time?
- [ ] List all keys: where do they live, who can create with them, and when were they last changed?
- [ ] Find the comments "for now" and "temporary" around your checks. How old are they?
- [ ] Ask the colleague with the longest memory: what did people do by hand in the old system?

Here's the decision record, ready to copy.

```markdown
# Decision 006: Tickets are signed, and used once

## Context
- Ticket codes were encrypted without a check value. Changed codes opened.
- The check for used tickets had been off since 2023.
- One secret key was in 24 rented phones.

## Decision
- The office signs tickets with a private key that stays in the vault.
- Gates have public keys only. The key id decides the method, never the ticket.
- Each ticket number works once, at one gate. The gate box has the list.
- No names and no private data in the code.
- Private notes use AES-GCM. Passwords use Argon2id.

## Consequences
- Good: a lost phone can't create tickets. A second copy opens nothing.
- Bad: 0.3 seconds more for each scan, and a box at each gate.
- Bad: re-entry needs its own card.

## When we look again
- A gate is offline for more than one evening.
- Our vault and scanners support a post-quantum signature that fits a ticket.
```

The automatic check is the test with changed characters from part 2 of the repair. Run it in the pipeline, together with this query. Each morning, it looks for tickets that were used but never sold.

```sql
SELECT u.ticket_id, u.gate, u.used_at
FROM   used_tickets u
LEFT JOIN orders o ON o.ticket_id = u.ticket_id
WHERE  o.ticket_id IS NULL;
-- any row means: somebody else can create tickets. Wake a person up.
```

With good signatures, the answer is empty. If it isn't, somebody else can use the private key, or the office itself has a hole.

These tools can help. Check the current docs, because products change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| A home for keys | Key Vault, Managed HSM | OpenBao, HashiCorp Vault (check its licence) | A secret store of your platform |
| Sign and check | Key Vault sign and verify | libsodium, or your language's standard library | HMAC between your own two servers |
| Tokens for the web | Microsoft Entra ID | Keycloak | A random session number and a table |
| Hidden data | Encryption of the storage | Google Tink, age for files | Don't collect it |

## In plain English

Think of a grandmother who sends sweets with a neighbour's boy.

She closes the box with thick paper, so that nobody sees what's inside. That's encryption. But the boy could bring another box in the same paper. The family would say, "It's closed, so it must be from her."

So she writes "12 pieces, for Sunday" on the paper and signs it, in her own strange handwriting. Everybody in the family knows it. That's a signature. It hides nothing. But now a missing piece is noticed.

With a copy of that paper, the boy could come every Sunday and say, "Please pay me for the delivery." So the mother makes a cross on the calendar: *this Sunday, done.* That's the list of used tickets.

**Where this example does not fit.** Handwriting can be imitated with practice. A good digital signature can't, as long as the private key stays private. But a computer signs *anything* that it's given. The key doesn't look at the sweets.

## How to use this in an interview

These sentences show that you think in promises.

- "Encryption hides. It doesn't say who made something, unless it's authenticated encryption."
- "I ask who must check and who may create. If those are different groups, I need a key pair."
- "No signature protects against a copy. For 'only once', somebody must remember."
- "The checker decides the method. The token never does."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "It's Base64, so nobody can read it" | "That's encoding. Everybody can turn it back" |
| "It's encrypted, so nobody can change it" | "Only if the encryption is authenticated. Otherwise changes aren't noticed" |
| "We hash the phone numbers, so they're anonymous" | "There are few phone numbers, so all can be tried. A key or a random number in a table is better" |
| "The JWT is signed, so it's valid" | "I also check the method, issuer, audience and time. And it can still be a copy" |

**Follow-up question:** *"Two gates are cut off from each other, and the same ticket comes to both. What do you do?"*

A good answer: without a connection, I can't know it at both gates. So I avoid the situation: each ticket is valid at one gate, and that gate has its own list. If tickets must work everywhere, I accept a small risk, and make it visible: the gates compare their lists as soon as they can, and I count the repeats. For a concert, that's fine. For a bank safe, I'd refuse while offline.

## Check your understanding

Eight questions. The crocodile knows them all.

1. A colleague says, "The code is encrypted, so it must come from us." What's wrong with that?

<details><summary>Answer</summary>

Encryption alone only hides the content. A changed code can still be opened, without an error. To know that it comes from you, you need a MAC, a signature or authenticated encryption, and the checker must refuse everything that fails.

</details>

2. When is an HMAC the better choice, and when a signature?

<details><summary>Answer</summary>

HMAC, when the same party (or two that trust each other) creates and checks: it's simple and quick. A signature, when many must check but only one may create, or when you must prove to a third party who made it. With HMAC, everybody who can check can also create.

</details>

3. It's 19:42. The same ticket was shown ten times, and people are waiting. What would you do first, and why?

<details><summary>Answer</summary>

Make all gates use one list of sold and used tickets. That stops both copies and invented tickets, and it doesn't hurt real buyers. Don't change the key: real tickets would fail, and copies are real codes anyway.

</details>

4. Your team signs links for downloads. A customer shares one, and 500 people download the file. Was the signature broken?

<details><summary>Answer</summary>

No. The signature promised "we made this link, and nobody changed it", and that's still true. It never promised "only for one person" or "only once". Add a short expiry time, ask for a sign-in, or count the uses in a list.

</details>

5. You find a table with passwords that are stored as SHA-256 without a salt. What would you do first, and why?

<details><summary>Answer</summary>

Limit who can read the table and its backups, and check whether it has leaked. Then wrap the old values at once in a slow hash with a salt, so that no weak value remains. At the next sign-in, replace each by a direct Argon2id value. If there are signs of a leak, people must choose new passwords.

</details>

6. Why does the gate look for the key by its id, and why must it not let the ticket choose the method?

<details><summary>Answer</summary>

The id lets old and new keys work side by side during a change. The method is fixed for each key on the side of the gate. If the ticket could choose, a stranger could choose a weak method or none at all.

</details>

7. A vault alarm says that the private key for tickets may have been used by a stranger. The next play is tomorrow. What would you do first, and why?

<details><summary>Answer</summary>

Stop the use of that key in the vault, and save its log. Then create a new pair, make tomorrow's tickets again, and remove the old public key from the gates. Until that's done, the gates must check each ticket against the orders, because a right signature no longer proves anything.

</details>

8. Which part of a system needs post-quantum methods first: tickets that live for three weeks, or health data that travels over HTTPS? Why?

<details><summary>Answer</summary>

The health data. Somebody can record the traffic now and open it in many years, so its key exchange should change first. A false ticket is only useful before the play.

</details>

## Key takeaways

- **Each tool has its own promise.** Encoding: none. Encryption: hidden. MAC and signature: genuine and unchanged.
- **Unreadable doesn't mean genuine.** Encryption without a check value doesn't notice changes.
- **Genuine doesn't mean unused.** Only a memory can stop a copy: one list, marked in one step.
- **Whoever can check with a shared key can also create.** For many checkers, use a key pair.
- **The checker chooses the key and the method,** and reads the content only after the check.
- **Passwords need a slow hash with a salt.** Never encryption, and never a fast hash.
- **When you replace something old, ask what it did.** The crocodile was a security control.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The package with the friendly name](#lock-c07)
- [Signed tokens, checked in the right order](#sec-tokens/h-the-validation-order-step-by-step)
- [How public keys are published and changed](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate)
- [From an old password hash to a new one](#sec-owasp-web-api/h-migrating-31-000-md5-hashes-without-a-mass-reset)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Where do we say "encrypted", and really mean "genuine"?
2. Which check of ours has been switched off "for now", and since when?

## Sources

- OWASP, Password Storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP, Cryptographic Storage: https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html
- RFC 2104, HMAC: https://www.rfc-editor.org/rfc/rfc2104.html
- RFC 8032, Ed25519: https://www.rfc-editor.org/rfc/rfc8032.html
- RFC 8725, best practices for JWT: https://www.rfc-editor.org/rfc/rfc8725.html
- NIST SP 800-38D, GCM: https://csrc.nist.gov/pubs/sp/800/38/d/final
- NIST FIPS 203, ML-KEM: https://csrc.nist.gov/pubs/fips/203/final
- NIST FIPS 204, ML-DSA: https://csrc.nist.gov/pubs/fips/204/final
- NIST IR 8547, the change to post-quantum standards: https://csrc.nist.gov/pubs/ir/8547/final
- QR code, sizes and what they can hold: https://en.wikipedia.org/wiki/QR_code
