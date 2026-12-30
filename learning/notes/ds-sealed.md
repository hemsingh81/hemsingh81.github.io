---
title: Ch 7 · Please don't tell Raju
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn how to lock data so that even the owner of the database can't read it. Raju has read half a sentence that wasn't for him, and now he wants a lock against himself. It comes with a padlock without a key, a wall that somebody looks at for eight seconds, and a jar for a goat. The SQL for PostgreSQL and the JavaScript on the page really ran.
---

So far, every lock in this track had one weak place: the person who builds the locks. Whoever owns the table can always look. After this page, you know how to change that. You can say against whom a lock helps, and you know where the key has to be. You also know what the new lock costs, because it doesn't forgive anybody who loses the key.

## Learning objectives

After reading this page, you'll be able to:

- Explain why rights and policies can't stop the owner of a database.
- Say which kind of encryption helps against which thief.
- Find out where a key is, and who can reach it.
- Seal a text in the browser with a public key, and open it with the private one.
- Name what a sealed letter still tells.
- Remove the old readable text completely, and not only from the table.
- Choose between Always Encrypted in Azure SQL and a lock in the browser.
- Plan for the day on which somebody loses the key.

## In short

**Encryption** turns a text into something that nobody can read without the key. The computer time for it is small. The hard question is always the same: **where is the key?**

1. If the key is where the data is, the lock only helps against people who steal the disk.
2. If only the app has the key, the people of the database can't read the data any more. The people of the app still can.
3. If only the reader has the key, nobody in between can read it. But then nobody in between can help, either.

## Words you need

| Word | Simple meaning |
|---|---|
| Encrypt | Turn a text into something that only a key can turn back |
| Public key | An open padlock. Everybody may have it, and everybody can shut it |
| Private key | The only key that opens this padlock. It belongs to one person |
| Envelope encryption | A small new key for each letter. The big key only locks up the small ones |
| End-to-end | Shut at the writer, opened at the reader, and closed everywhere in between |
| Fingerprint | A code with 64 characters that you calculate from a key. Another key has another code |
| Key rotation | You change to a new key before the old one becomes a problem |

## Friday evening: one line away

It's dark on the stairs. From the fifth room, you can hear the sewing machine, and Moti the goat is complaining about something in the yard. Raju has the computer on his knees. It's shut.

> **Raju:** "I built that box, and I wrote *Only she can read it*. I believed it myself."
>
> **Shweta:** "And how far away is the other half of the sentence?"

He opens the computer. He types one line, and he doesn't press the last key.

> **Raju:** "That far."

If you're typing along, you need such a letter, too. The number 3 in it is wrong. We won't tell you whose number belongs there.

```sql
INSERT INTO letters (resident_id, body)
VALUES (3, 'Please don''t tell Raju');

SELECT count(*) FROM letters;
```

As the owner of the table, Raju may count the letters. In the line on his screen, there's `body` instead of `count(*)`, and that's the line he doesn't send. Then he'd see all the texts, and beside each one, the number of the person who wrote it.

But hadn't they closed all this? In chapter 3, `letters` got a policy. Kavya and Pankaj get a red message if they try it. The owner doesn't. Policies aren't for owners, and they never are for a superuser.

There's a switch for the owner, too:

```sql
ALTER TABLE letters FORCE ROW LEVEL SECURITY;
```

Now the policy is for the owner as well, and if no policy names them, they see nothing. (If you try it as a superuser, nothing changes. A superuser walks past every policy, even with this switch.) It's a good protection against mistakes. But who may turn it off again? The owner. One line, and everything is open:

```sql
ALTER TABLE letters NO FORCE ROW LEVEL SECURITY;
```

> **Raju:** "Then take the rights away from me. All of them."
>
> **Shweta:** "Who gives out the rights in this house?"
>
> **Raju:** "I do." He's quiet for a moment. "And at three in the morning, I'd give them back to myself."

That's the limit of everything that we've built so far. A right is a rule that the database follows. Whoever runs the database can change the rule. So the letters need something that doesn't depend on rules.

He presses a key, but not the one that sends the line. He holds down the delete key until the line is gone.

> **Shweta:** "No lock stopped you just now," she says. "You stopped yourself."

## Saturday, 24 October: which half?

On Saturday morning, Raju is standing in front of Sunita's desk. He has practised three sentences, and he has forgotten all of them.

> **Raju:** "I've read one of your letters. Half a sentence. On Monday."
>
> **Sunita:** "On Monday." She puts down her pen. "That was five days ago."
>
> **Raju:** "Yes."
>
> **Sunita:** "And which half?"
>
> **Raju:** "The one with my name in it."

It's so quiet that you can hear the clock. Then something happens around Sunita's mouth. It could be a smile, but it's gone at once.

> **Raju:** "Is somebody angry with me? Is it the page? Does somebody want to move out?"

There's a piece of paper on the wall, a copy of the one beside Pankaj's telephone. Sunita reads the first four words from it.

> **Sunita:** "*I can't say who* …" She stops there, and she picks up her pen again. "Thank you for telling me. I'll tell the person. And you'll make sure that it can't happen again."

That's the right order, by the way, and not only in Chaabi Ghar. First, you tell the person whose secret it was. Then you say what you've really seen, no more and no less. And then you repair the hole, and not only your own behaviour. Only the five days were too long. In a company, there's somebody for data protection, and you tell them on the same day.

On the way out, Raju sees an empty pickle jar on the kitchen shelf. There's a label on it, in Sunita's handwriting: *For the goat*. At the window, Babu is ironing something, and it's very small.

> **Raju:** "What are you ironing?"
>
> **Babu:** "Paper," he says, and he turns off the iron.

## Three thieves and three locks

> **Raju:** "But the page is encrypted! There's a padlock in front of the address. And the disk is encrypted, too. I read it when I rented the computer."
>
> **Shweta:** "Both are true. Did it stop you?"

"It's encrypted" is half an answer. You have to ask what comes next: against whom? Each kind of encryption is opened again somewhere, and everybody who stands behind this place sees the text.

| What is encrypted | Where it's opened again | Stops | Doesn't stop |
|---|---|---|---|
| The way (HTTPS) | On the server | Somebody who listens on the way | Everybody on the server |
| The disk or the files | When the database reads them | Somebody who steals the disk or a copy of the files | Everybody who may ask the database |
| A column, with the key in the app | In the app | The people of the database | The people of the app |
| A text, with the key at the reader | On the reader's telephone | Everybody in between | Somebody who holds this telephone |

In Azure SQL, the second one is called **transparent data encryption**, TDE. It's on by default for new databases, and it also covers the log files and the backups. It doesn't cover an export: whoever exports the data gets a readable file. *Transparent* means that nobody notices it. That's nice for the programs, and it's exactly the reason why it can't help here: Raju wouldn't notice it, either.

Imagine the bank in the city. The van with the money is made of steel, and the door of the bank is made of steel. But at the counter, somebody counts the money, and there's no steel around it. If you're afraid of the man at the counter, a thicker van doesn't help.

> **Raju:** "And I'm the man at the counter."

So the first two locks stay, because each of them stops a real thief. But for Raju's promise, we have to go further down in the table.

## Sunday: the key under the doormat

On Sunday, Raju has an idea, and in the evening it's finished. PostgreSQL has an extension that can encrypt. It's called `pgcrypto`:

```sql
CREATE EXTENSION pgcrypto;

SELECT pgp_sym_encrypt('Good morning', 'moti-eats-lanterns');

SELECT pgp_sym_decrypt(
  pgp_sym_encrypt('Good morning', 'moti-eats-lanterns'),
  'moti-eats-lanterns');
```

The first query gives back something that nobody can read. The second one shuts the text and opens it again with the same password. With another password, there's an error: `Wrong key or corrupt data`.

> **Raju:** "Now the letters are only nonsense. If I look into the table, I can't read anything!"
>
> **Shweta:** "Lovely. And where's the password?"
>
> **Raju:** "In the settings file. The page needs it."
>
> **Shweta:** "And who can open the settings file?"

Raju looks at his doormat. It says *Welcome*.

> **Raju:** "It's under there," he says. "Isn't it?"

If you lock the door and put the key under the doormat, you've only stopped the wind. A thief looks there first. The documentation of PostgreSQL says it openly: all these functions run **inside** the server. The password and the readable text both arrive there. And if the database writes its queries into a log, the password is in the log, too. So you must trust the people who look after the system and the database. And that's exactly what Raju didn't want: that Sunita has to trust him.

This lock isn't useless. Nobody can read a copy of the table without the settings file. So it's better than nothing if a copy gets lost. It just doesn't help against Raju.

> **What decides it?** Don't ask how strong the lock is. Ask where the key is, and who can walk to this place. If the same person reaches both, there's no lock for this person.

So the key mustn't be on the server. But the page has to shut the letters, and doesn't it need the key for that?

## Monday, 26 October: who has the key?

In the evening, they're all in the kitchen. Sonu puts his small padlock on the table. He's been carrying it for seventeen days.

> **Shweta:** "Open it, please."

Sonu pulls. He turns it over. He looks into the small hole at the bottom.

> **Sonu:** "I can't. I only shut it."
>
> **Geeta:** "You've had it for more than two weeks, and you've never looked for the key?"
>
> **Sonu:** "Nobody told me that there is one!"

Everybody looks at Shweta. She puts her hand into her bag, deep down, under the papers, and she takes out a very small key.

> **Shweta:** "It has always been here. You've all had this padlock in your hands. Kavya has shut it, Sonu has shut it. Did anybody need me for that?"

Nobody says anything. Then Raju gets up so quickly that his chair falls over.

> **Raju:** "You don't need a key to **shut** it!"

That's the whole trick, and it's called **public-key encryption**. There are always two parts that belong together:

- The **public key** is the open padlock. You can give it to everybody, as many as you like. It can only shut things.
- The **private key** opens them. It belongs to one person, and it never goes to the server.

So Sunita needs a padlock like this. Her open padlocks lie on the page, for everybody who wants to write to her. The key stays with her. Raju can look after the padlocks, but he can't do anything with a shut one.

> **Shweta:** "But who makes the pair? If you make it on your computer, Raju, you've had the key in your hand."

So Sunita makes it herself, on her own telephone. Every modern browser can do that, on each page with HTTPS. It's called the Web Crypto API:

```js
const pair = await crypto.subtle.generateKey(
  { name: "RSA-OAEP", modulusLength: 3072,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,                       // she may make a copy of the key
  ["wrapKey", "unwrapKey"]);

const padlock = await crypto.subtle.exportKey("spki", pair.publicKey);
```

- `generateKey` makes the two parts. Both are on Sunita's telephone, and only there.
- `padlock` is the open padlock as a row of bytes. This is the only thing that goes to the server.
- `pair.privateKey` is the key. The page saves it in the storage of her browser, in IndexedDB. That code isn't shown here.

> **Shweta:** "And now make a copy of the key. Today. If it's gone, nobody can help you. Not me, and not Raju."
>
> **Sunita:** "Tomorrow," she says. She has thirty keys on her belt, and in forty years, she hasn't lost a single one.

Sonu gets the very small key as a present. He opens the padlock and shuts it again, eleven times, until Lata asks him to stop.

## A letter with its own small key

Now the letter. Sunita's padlock has one weakness: with RSA, it can only shut very small things, about three hundred bytes. So you do it in two steps, like a post office with parcels. This is called **envelope encryption**:

1. The browser of the writer makes a small new key, only for this one letter, and it shuts the letter with it.
2. Then it puts the small key into a tiny box, and Sunita's padlock goes onto the box.

Both go into the database: the sealed letter and the small box. And the browser forgets the small key.

Here's the way of a letter, from the left to the right:

```mermaid
flowchart LR
  A[Letter] --> B[Sealed letter]
  K[Small key] --> B
  K --> C[Key box with the padlock]
  B --> D[(Database)]
  C --> D
  D --> E[Private key at Sunita]
  E --> F[Letter again]
```

The table gets new places for it. Each letter also remembers which padlock was used, because one day, there'll be a new one:

```sql
CREATE TABLE padlocks (
  id      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner   text        NOT NULL,
  padlock bytea       NOT NULL,
  since   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE letters
  ALTER COLUMN body DROP NOT NULL,
  ADD COLUMN sealed     bytea,
  ADD COLUMN iv         bytea,
  ADD COLUMN key_box    bytea,
  ADD COLUMN padlock_id int REFERENCES padlocks;

REVOKE SELECT, INSERT ON letters FROM house_page;
GRANT SELECT (code, sent_at) ON letters TO house_page;
GRANT INSERT (sealed, iv, key_box, padlock_id) ON letters TO house_page;
GRANT SELECT ON padlocks TO house_page, letter_reader;
```

Raju puts Sunita's padlock into the table `padlocks`, by hand. Remember that. We'll need it later.

The browser of a writer fetches this row of bytes and makes a padlock out of it again:

```js
const openPadlock = await crypto.subtle.importKey(
  "spki", padlock, { name: "RSA-OAEP", hash: "SHA-256" },
  false, ["wrapKey"]);
```

And this function shuts a letter with it:

```js
async function seal(text, openPadlock) {
  const page = new Uint8Array(2000);            // always the same size
  const { read } = new TextEncoder().encodeInto(text, page);
  if (read < text.length) throw new Error("This letter is too long");

  const smallKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, smallKey, page);
  const keyBox = await crypto.subtle.wrapKey(
    "raw", smallKey, openPadlock, { name: "RSA-OAEP" });

  return { sealed, iv, keyBox };
}
```

- `page` is a sheet with 2,000 bytes. An English letter needs one byte, and a Hindi letter needs three. The text stands at the beginning, and the rest stays empty. You'll see in a moment why.
- `iv` is a random number that makes each letter look different, even if the text is the same. It isn't secret. But you must never use the same one twice with the same key.
- `encrypt` shuts the letter with the small key. `wrapKey` puts the small key into the box and shuts it with the padlock.

> **Watch out!** This is for understanding the idea. In a real project, use a tested library for sealed messages, and let somebody look at it who knows this field. The documentation of the browsers warns about it, too: it's very easy to make a mistake here that nobody sees.

## Tuesday: Raju can't read it

On Tuesday evening, Lata writes the first sealed letter. Raju sits down in front of the table, as its owner, with all his rights:

```sql
SELECT id, octet_length(sealed) AS size,
       encode(substring(sealed, 1, 8), 'hex') AS beginning
FROM letters
WHERE sealed IS NOT NULL;
```

On his screen, one line comes back. The size is `2016`, and then there are sixteen characters that don't mean anything. The next letter begins with different ones.

> **Raju:** "I can't read it," he says. He says it again, a bit louder. "I can't read it! I've never been so happy that something doesn't work."

On Sunita's telephone, it looks different. There, the private key opens the box, and the small key opens the letter:

```js
async function openLetter(letter, privateKey) {
  const smallKey = await crypto.subtle.unwrapKey(
    "raw", letter.keyBox, privateKey, { name: "RSA-OAEP" },
    "AES-GCM", false, ["decrypt"]);

  const page = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: letter.iv }, smallKey, letter.sealed);

  return new TextDecoder().decode(page).replace(/\0+$/, "");
}
```

I tried three things with it:

| What I tried | What happened |
|---|---|
| Open the letter with the right key | The text is back, even with a small goat in it 🐐 |
| Open it with the private key of another pair | An error, and not a single character |
| Change one bit in the sealed letter, then open it | An error. AES-GCM notices each change |

The third line is important. The lock doesn't only hide. It also shows if somebody has changed the text.

But one thing it doesn't prove: who wrote it. Everybody has Sunita's padlock, so everybody can shut a letter with it, and Raju could, too. The number of the writer is only a number beside the letter, and the owner can change it. If you have to prove who a letter is from, you need a second thing, a **signature**. Raju's promise was only about reading, so they leave it out here.

There's also something that everybody notices at once. Lata wants to read her own letter again, and the page only says: *Sent on Tuesday, 19:40.*

> **Lata:** "I wrote it myself!"
>
> **Raju:** "It's like the red letter box at the post office. When it's in, it's in."

## What the lock doesn't hide

It's still Tuesday, a little after eight. Raju is sitting on the stairs again. This time, he's in a good mood, until Sonu sits down beside him.

> **Sonu:** "Can you still see **who** writes?"

Raju types the line, so that Sonu can see it. But he doesn't send it:

```sql
SELECT resident_id, count(*), max(sent_at)::date AS last_one
FROM letters
GROUP BY resident_id
ORDER BY resident_id;
```

The text is sealed, but beside it, there's still a label that Raju can read. It says who wrote, how many times, and when. That's called **metadata**, data about the data. If somebody writes to Sunita three times in one night, you know something, and you haven't read a word.

| What Raju still sees | What they do about it |
|---|---|
| Who wrote | It stays. The policies need it. They say it openly |
| When, and how many times | It stays, too |
| How long the letter is | Closed: each letter fills the whole sheet, so each one has the same size |
| If two letters are the same | Closed: the random number makes them look different |

The size isn't a small thing. *Yes* has three characters and *No* has two. If you know the question, you don't need to open the letter any more. That's why each sheet has 2,000 bytes, even for a *Yes*.

And there's one last hole. It's the biggest one, and it's sitting on the stairs.

> **Sonu:** "The padlock on the page. Who puts it there?"
>
> **Raju:** "I do." Then he understands. "I could put **my** padlock there. They'd shut their letters with it, and they'd think that it's Sunita's."

So the padlock gets a **fingerprint**. That's a code that you can calculate from it. In practice, no other padlock has the same one:

```js
const hash = await crypto.subtle.digest("SHA-256", padlock);
const fingerprint = [...new Uint8Array(hash)]
  .map(byte => byte.toString(16).padStart(2, "0")).join("");
```

Sunita writes it down by hand and hangs it up in the kitchen, beside the washing plan. The page shows the fingerprint of the padlock that it's using. If the two are different, something is wrong. Compare all 64 characters, and not only the beginning.

Does that solve everything? No. Raju also writes the page itself, and a page could send away the text before it shuts it. Against that, no padlock helps. On Sunita's telephone, it's even more serious, because the page there works with her key. One bad page could take the key with it, and then all the letters are open. So a second person looks at each change. Here it's Shweta. The honest sentence is: you still have to trust the page. But you don't have to trust everybody who can open the database.

And so they also change the sentence above the box. It used to say: *Only she can read it.* Now it says: *Only Sunita can read what you write. Raju can see that you've written, and when.*

> **Raju:** "It sounds less nice."
>
> **Sonu:** "But it's true."

## The old letters

At nine o'clock, the new letters are sealed. But what about the old ones? They're still lying there, readable, and one of them is about Raju.

Somebody has to seal them, and whoever does it sees them. So Raju can't do it. Sunita can, because she may read them anyway. Her telephone fetches each old letter, seals it, and sends it back. For this, her role gets one more right, only for these four columns:

```sql
GRANT UPDATE (sealed, iv, key_box, padlock_id) ON letters TO letter_reader;

CREATE POLICY sunita_seals ON letters
  FOR UPDATE TO letter_reader
  USING (true);
```

It takes eight seconds. Raju stands with his face to the wall for all eight of them, although nobody asked him to.

Are you typing along, without the JavaScript? Then this puts random bytes into the empty places, so that the next commands work for you, too:

```sql
INSERT INTO padlocks (owner, padlock)
VALUES ('Sunita', gen_random_bytes(422));

UPDATE letters
SET sealed     = gen_random_bytes(1000) || gen_random_bytes(1016),
    iv         = gen_random_bytes(12),
    key_box    = gen_random_bytes(384),
    padlock_id = (SELECT max(id) FROM padlocks)
WHERE sealed IS NULL;
```

Next, the readable column has to go. But first, they check: does each letter have its sealed copy, and can Sunita open every one? So Raju counts:

```sql
SELECT count(*) AS not_sealed FROM letters WHERE sealed IS NULL;
```

It's `0`, and Sunita has opened each one.

```sql
ALTER TABLE letters DROP COLUMN body;
ALTER TABLE letters
  ALTER COLUMN sealed     SET NOT NULL,
  ALTER COLUMN iv         SET NOT NULL,
  ALTER COLUMN key_box    SET NOT NULL,
  ALTER COLUMN padlock_id SET NOT NULL,
  ADD CONSTRAINT always_the_same_size CHECK (octet_length(sealed) = 2016);
```

> **Raju:** "Gone!"
>
> **Asha:** "Cut out, or a black line?" She has only come in to fetch her tea.

It's a very good question. The documentation says that `DROP COLUMN` doesn't really remove the column. It only makes it invisible. I looked into the file of a small test table, and the old text was still there, word for word. It was there after a normal `VACUUM`, too. Only this line was the scissors, because it writes the whole table again:

```sql
VACUUM FULL letters;
```

While it runs, nobody can use the table, and it needs space for a second copy. With nine residents, nobody notices. With a big table, you plan it for the night. The old file is deleted, but on the disk itself, pieces can stay for a while. That's one more reason to encrypt the disk.

And the text is in more places than the table: in the log of the database, in copies, and in the backups. Each night, a backup of the whole database is made, and it's kept for fourteen days. Those from before today contain all the old letters, for everybody who can open them.

> **Raju:** "So I can still read it," he says quietly. "For two more weeks."
>
> **Shweta:** "Write down the date."

He writes it on his hand, and from now on, he does that every morning: *9 November*. By then, the last readable backup will be gone. In the kitchen, there are already some coins in the jar for the goat. Raju puts in ten rupees, too.

> **Raju:** "What does a goat need so much money for?"
>
> **Sunita:** "Goats are expensive," she says, and she goes out very quickly.

## The same in Azure SQL, and one big difference

Azure SQL and SQL Server have a ready lock for columns. It's called **Always Encrypted**. The idea is the same as with the parcels, but the names are different. And one key isn't for one letter, but for a whole column:

| Here | Always Encrypted |
|---|---|
| The small key | Column encryption key. It encrypts the data of a column |
| The key that shuts the small key | Column master key. It stays outside the database, for example in Azure Key Vault |
| The browser that shuts and opens | The driver in the app |

The database only gets the encrypted column key and the address of the master key. In the table, it looks like this:

```sql
CREATE TABLE dbo.letters (
  id          int IDENTITY PRIMARY KEY,
  resident_id int NOT NULL,
  body        nvarchar(2000) COLLATE Latin1_General_BIN2
    ENCRYPTED WITH (
      COLUMN_ENCRYPTION_KEY = letters_key,
      ENCRYPTION_TYPE = RANDOMIZED,
      ALGORITHM = 'AEAD_AES_256_CBC_HMAC_SHA_256') NOT NULL
);
```

The app needs two things. In the connection string, there's `Column Encryption Setting=enabled`. And it sends each value as a parameter, never as a part of the SQL text. Then the driver shuts it before it leaves the app, and it opens what comes back. Of course, the app also needs the right to use the master key. Simple queries hardly change, and that's the big advantage. Queries that sort, search or add up have to be written again.

You choose between two types:

| | Randomized | Deterministic |
|---|---|---|
| The same text twice | Looks different each time | Looks the same each time |
| What the database can do with it | Store it and give it back | Also compare: `=`, `IN`, joins, `GROUP BY` |
| The danger | Small. The size can still tell something | With few possible values, people can guess |

Think of the rent. There are only two amounts in Chaabi Ghar. If the column is deterministic, two people have the same value, and seven have another one. You don't need a key to guess who pays half. So for few values, take randomized.

For more, such as `LIKE` or a range, there are **secure enclaves**. That's a protected area in the memory of the server where the engine may work with the open values.

Now the big difference. Who has the key here? The app. In a big company, that's often right: one team runs the database, another one runs the app, and the first one mustn't read the salaries. Microsoft recommends exactly this separation. The people with the keys have no access to the database, and the people of the database have no access to the keys.

But in Chaabi Ghar, Raju is both teams.

> **What decides it?** Who mustn't read it? If it's the people of the database, take Always Encrypted. If it's also the people of the app, shut the text before it reaches them: in the writer's browser.

I checked the lines for Azure SQL with Microsoft's documentation in December 2026, but I haven't run them. I ran the PostgreSQL commands and the JavaScript.

## Thursday, 5 November: a clean telephone

It's three days until Diwali, and all three houses are being cleaned. Mattresses are lying in the sun. Kavya is standing on a ladder. Raju has found his old computer behind the cupboard, and Gopal takes it for his tea stall, for thirty glasses of tea. Even Moti has been washed, and she's telling everybody what she thinks about it.

At eleven, Sunita sits down on a chair in the yard for a moment. Her telephone shows a message: *Your storage is almost full. Clean up now?* She has been cleaning since five in the morning, and she's in the right mood for it. She presses *Yes*. Then *Yes, everything.*

At noon, she wants to read a letter.

> **Sunita:** "Raju? The page wants to make a new key."

Raju puts down the bucket.

> **Raju:** "What did you clean?"
>
> **Sunita:** "The telephone." She's still a bit proud. "It's much faster now."

The private key was in the storage of the browser, and the storage is clean now. It was there and nowhere else. Raju runs up the stairs to his computer, although he knows it already:

```sql
SELECT padlock_id, count(*) AS letters
FROM letters
GROUP BY padlock_id;
```

All the letters are there. Not one is missing. And nobody in the world can read a single one of them.

> **Sunita:** "But you've built it!"
>
> **Raju:** "Yes," he says. "I've built it right."

By the way, it doesn't have to be your own mistake. A browser may throw away stored data by itself if the storage gets full. And Safari can do it if you use it for seven days, but not this page. A page can ask the browser to keep its data. But if you press *Yes, everything*, that doesn't help, either. The storage of a browser is a good place to work with a key. It's a bad place to keep the only one.

They're sitting on the wall in the yard, and nobody says anything. Sunita has both hands around her ring of keys.

> **Raju:** "The old letters …" He stops. He looks at his hand. There's still half a date on it, and a lot of soap. "The backup! From Monday, the 26th. It still has the old letters. All of them. **Readable.**"

What was a hole on Tuesday last week is now a rescue. It's the same file. And Raju has it on his computer, he knows the password, and it's one line away again.

He copies it onto a memory stick. He doesn't open it. He puts it into Sunita's hand.

> **Raju:** "I'll be outside with the goat," he says. "Shweta can show you how it works."

## Two keys, two places

The old letters come back, every single one. But since that Tuesday, three more have been written. They were sealed from the beginning, and no backup knows them in a readable form. They're gone.

In the evening, Sunita stands up in the kitchen. She doesn't like this.

> **Sunita:** "Three of you wrote to me last week. I've lost the key, and I can't read it any more. Please tell me again, or write it again. It was my mistake."

It's quiet. Then Lata laughs.

> **Lata:** "Mine only said that my window closes now."

This time, they don't finish before it's done. Sunita makes a new pair, and nobody goes to bed until these five points are finished:

1. **A copy, right away.** The private key goes onto a small memory stick, protected with a long password. It hangs on Sunita's belt now. So she has 31 keys again.
2. **A second place.** A second stick lies in a drawer at Shweta's office. She has the stick, but not the password. The password lies in a sealed envelope at the bank, for the day on which Sunita can't come herself.
3. **A test.** They write a test letter, and they open it with each of the two copies, on another telephone. A copy that nobody has tried is only a hope.
4. **A new fingerprint.** The padlock is new, so the paper in the kitchen has to be new, too.
5. **The old letters again.** Sunita's telephone seals them with the new padlock. After that, they destroy the stick with the readable letters, and they delete everything on the computer on which they opened it.

## When you change the key

You also change keys without an accident, and that's called **key rotation**. Then it's much easier, because the old key still works. Sunita opens only the small boxes, and she shuts them again with the new padlock. The letters stay as they are. Only if somebody has stolen the old key, you seal the letters again, too. The column `padlock_id` shows which ones are still waiting.

There's one more reason for a change: the methods get old. RSA is good today. But OWASP already recommends planning the change to something newer, because one day, quantum computers could open it. That matters for texts that must stay secret for many years. Somebody can copy them today and open them later.

In December, Pankaj will help Sunita with the letters. Does he get her key? No. He gets his own padlock. Then each letter has two small boxes, one with Sunita's padlock and one with Pankaj's, and there's the same small key in both. The letter itself is only stored once. The boxes move into a table of their own, with one row for each letter and each reader. For the old letters, Sunita has to make his boxes, because only she can open them. And if he stops, his boxes are thrown away. What he has read, he has read, of course.

In a company, a service such as Azure Key Vault does a lot of this for you. A deleted key can be brought back there for 7 to 90 days, and new vaults have that switched on. A second switch, *purge protection*, stops anybody from deleting it for good before that time is over. It's **not** on by default. Microsoft recommends it if you encrypt data with these keys.

Before they go to bed, there's a scream from the kitchen.

> **Sonu:** "The padlock! It's a different one! The fingerprint isn't right!"

He's standing in front of the paper, with his telephone in his hand, and he has compared all 64 characters. Sunita had forgotten point 4.

> **Shweta:** "Good," she says, and she's very happy about it. "It works."

## When is it worth it?

Sonu asks why they don't simply do that with everything. Raju has asked himself the same question. So they write down what the lock costs:

- **The database can't search any more.** No `WHERE` for a word, no sorting, no sum. Only the reader can do that, on their own telephone, after opening everything.
- **It can't check any more, either.** Is it a telephone number? Is the field empty? The database only sees 2,016 bytes.
- **Nobody can help.** "I've forgotten my password" isn't a small problem any more. It's the end.
- **Somebody has to look after the keys**, for years.

So they go through all the tables, and they ask for each one: who mustn't read this, and what does the database have to do with it?

| Data | Lock | Why |
|---|---|---|
| Letters to Sunita | Sealed in the browser | One reader, and nobody has to search |
| Lunches | Rights and policies | Gopal has to count them every day |
| Rent | Rights and policies. In a company perhaps Always Encrypted | The rent program has to add it up |
| Telephone numbers | Fewer places, fewer columns | They have to be called |
| Messages from the telephone in the office | Rights, and deleted after a month | Pankaj types them in himself, so he has heard them anyway |
| The disk and the backups | Encrypted, always | It costs nearly nothing, and disks get lost |
| Things that nobody needs | None. Don't store them | What isn't there needs no key |

In the end, there's exactly one sealed table in Chaabi Ghar. That's enough.

> **What decides it?** Encrypt a value in this way if the person who keeps it mustn't read it. If the same person has to work with it, you need rights, a log, and somebody you can trust.

## Sunday, 8 November: the jar for the goat

It's Diwali. There's a small lamp on each step of the stairs, on each window, and on the wall around the yard. The jar for the goat is standing in the middle of the big table. It's full.

> **Raju:** "Now I want to know," he says. "What is she getting?"

Sunita pushes the jar across the table. She pushes it past the goat, and past the sweets, until it's standing in front of Raju. There's a piece of paper on the lid. It was wet once, and somebody has ironed it flat, very carefully. You can still read it: *Computer for the house page. September. October. Paid by: Raju.*

> **Sunita:** "Somebody found it in the washing machine," she says. She looks at her telephone. "And wrote to me. *Please don't tell Raju that I know. He pays for the page all by himself, and he doesn't say anything. Can't we do something?*" She puts the telephone down. "The person says that I may read this out today. Only this."

It gets very quiet. Geeta looks at Sonu. Sonu looks at Usha. Usha looks at Shyam. They had all paid for a goat.

Raju opens his mouth, and nothing comes out. For three weeks, he'd thought about what was in the other half of this sentence. He'd thought of eleven things. This wasn't one of them.

> **Raju:** "Who was it?"
>
> **Sunita:** "I can't say."

Pankaj nods, very seriously, like somebody who knows his job.

At the end of the table, somebody gets up and rinses his cup.

> **Babu:** "Well. Good night, then."

Raju looks at the wet piece of paper. Then he looks at the cup, and at the iron on the shelf. In the table, the number of the writer still stands beside each letter. One line, and he'd know it for sure.

He doesn't open the computer that evening. He takes his own ten rupees out of the jar and buys the goat a carrot.

---

On Monday morning, at ten past seven, his telephone rings. It's Gopal.

> **Gopal:** "Your old computer is lovely, thank you. I've only got one question. When I turn it on, a page opens, and it says: *Good evening, Geeta!* At ten past seven in the morning." You can hear him drinking tea. "And then there's a list. With all of you in it."

Raju sits down on the edge of his bed. In September, he had tested the page on this computer, with a copy of the database. The letters in it were invented. He'd been very careful about that.

Only the letters.

## Production checklist

Before you say "it's encrypted", go through this list:

- [ ] For each lock, there's an answer to the question: against whom?
- [ ] We know where each key is, and who can reach this place. Nobody who mustn't read the data is on this list.
- [ ] The keys aren't stored beside the data, not in the code, and not in the same backup.
- [ ] We use a tested library. Nobody has invented their own method.
- [ ] Each text has a new random number, and the method notices changes, such as AES-GCM.
- [ ] We've written down what stays visible: who, when, how often, how long. The users know it, too.
- [ ] The public key can be compared in a second way, and somebody really does it.
- [ ] A second person looks at each change to the program that shuts and opens.
- [ ] The old readable text is gone from the table, the files, the copies and the backups. There's a date for it.
- [ ] There are two copies of the private key in two places, and we've opened something with each of them.
- [ ] Each row says which key was used, and we've practised the change to a new one.
- [ ] Columns with few possible values aren't encrypted in the deterministic way.
- [ ] We've asked if the data has to be there at all.

## Interview corner

**"Our database is encrypted with TDE. So our administrators can't read the salaries, right?"**

A weak answer: "Right, everything on the disk is encrypted."

A strong answer: "They can. TDE protects the files and the backups. The engine opens the data when it reads it, so everybody with the right to query sees the salaries. If the administrators mustn't read them, the key has to be outside the database. In Azure SQL, that's Always Encrypted, with the master key in a Key Vault that the administrators can't reach. I'd also ask what the app does with the column, because after that, the database can't sort or sum it any more."

**"When would you use deterministic encryption, and when randomized?"**

"Randomized is my default, because the same value looks different each time. I use deterministic only if the database has to compare, for example to find a customer by an ID number. And only if there are very many possible values. With *yes* and *no*, or with ten salary levels, you can count the groups and guess who's who."

**"Our users should be able to write to a doctor, and we as the operator mustn't read it. What do you build, and what do you tell the boss?"**

"The text is shut in the writer's browser with the doctor's public key, and only the doctor has the private one. I use a tested library for it. Then I tell the boss three things. We still see who writes and when. We can't search in the texts, and we can't help if the key is lost, so there has to be a plan for copies. And users have to trust the page that we deliver, so changes to it need a second pair of eyes."

## Check your understanding

Think about your own answer first. Then open the box.

1. A program encrypts the notes in a table. The password is in a settings file on the same server. Against whom does this help?

<details><summary>Answer</summary>

Against somebody who only gets a copy of the table or of the database. It doesn't help against anybody who can open the server, because the notes and the key are both there. That's the key under the doormat.

</details>

2. Why may Sunita's padlock hang on a page that everybody can open?

<details><summary>Answer</summary>

It's the public key. It can only shut, and never open. The danger is a different one: somebody could put a different padlock there. That's why the fingerprint hangs in the kitchen, so that you can compare it.

</details>

3. Sunita has sealed the old letters, and Raju has dropped the column `body`. Name two places where the readable text can still be.

<details><summary>Answer</summary>

In the file of the table, until it's written again, for example with `VACUUM FULL`. And in each backup from before that. It can also be in the log of the database, and in every copy that somebody has made for testing.

</details>

4. In a table, a column *HasDebts* is encrypted in the deterministic way. An administrator sees two different values, one 950 times and the other 50 times. What do they know now?

<details><summary>Answer</summary>

Probably everything. Most people have no debts, so the rare value means *yes*. And the administrator sees the names beside it. With so few possible values, only randomized helps.

</details>

## Key takeaways

- A right is a rule, and the owner can change rules. But without the key, even the owner can't open a lock.
- "It's encrypted" is only half an answer. Always ask: against whom?
- The lock is as good as the place of the key. Beside the data, it's under the doormat.
- To shut something, you only need the open padlock. That's why everybody may have it.
- A sealed letter still tells who wrote it, and when. Say so openly.
- A dropped column is a black line. The text is only gone when the files and the backups are gone, too.
- Without a tested copy of the key, a good lock is a good way to lose data.
- If you've seen something that wasn't for you, tell the person. That also belongs to security.
- Goats are expensive.

## Next steps

- **Practise it:** in the lab [The songs in the tin box](#labs/lab-ds-sealed), you shut messages for one person, and you find out what still leaks.
- **Before this page:** [Ch 6 · How many times may I ask?](#ds-masks) shows why stars aren't a lock.
- **The same question for a whole company:** [Zero trust](#sec-zero-trust) compares encryption on the disk, on the way and in the app.
- **Next chapter:** [Ch 8 · Good evening, Geeta!](#ds-test-copy) Raju's old computer is at the tea stall, and it knows everybody. How do you make a copy for testing in which nobody is real?

## Sources

- PostgreSQL: Row security policies, owners and superusers: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL: Encryption options: https://www.postgresql.org/docs/current/encryption-options.html
- PostgreSQL: pgcrypto, with its limits: https://www.postgresql.org/docs/current/pgcrypto.html
- PostgreSQL: ALTER TABLE, notes about DROP COLUMN: https://www.postgresql.org/docs/current/sql-altertable.html
- Microsoft Learn: Transparent data encryption: https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-tde-overview
- Microsoft Learn: Always Encrypted: https://learn.microsoft.com/en-us/sql/relational-databases/security/encryption/always-encrypted-database-engine
- Microsoft Learn: Always Encrypted with secure enclaves: https://learn.microsoft.com/en-us/sql/relational-databases/security/encryption/always-encrypted-enclaves
- Microsoft Learn: Key management for Always Encrypted: https://learn.microsoft.com/en-us/sql/relational-databases/security/encryption/overview-of-key-management-for-always-encrypted
- Microsoft Learn: Always Encrypted in the .NET driver: https://learn.microsoft.com/en-us/sql/connect/ado-net/sql/sqlclient-support-always-encrypted
- Microsoft Learn: Azure Key Vault soft-delete: https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview
- MDN: SubtleCrypto, the Web Crypto API: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto
- MDN: AES-GCM, the random number: https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams
- MDN: When browsers delete stored data: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- OWASP: Cryptographic Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html
